import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireRole, mockPrisma } = vi.hoisted(() => ({
  mockRequireRole: vi.fn(),
  mockPrisma: {
    user: { findUnique: vi.fn(), update: vi.fn(), count: vi.fn() },
    passwordResetToken: { findFirst: vi.fn(), updateMany: vi.fn() },
    rateLimitBucket: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => ({
  requireRole: mockRequireRole,
  hashPassword: vi.fn(async () => "hashed"),
  verifyPassword: vi.fn(async () => false),
}));
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

import { PATCH as patchUser } from "@/app/api/admin/users/[id]/route";
import { POST as resetPOST } from "@/app/api/auth/reset-password/route";
import { hashResetCode } from "@/lib/password-reset";
import { POST as loginPOST } from "@/app/api/auth/login/route";

const json = (body: unknown) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

describe("auth hardening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.rateLimitBucket.findUnique.mockResolvedValue(null);
    mockPrisma.rateLimitBucket.updateMany.mockResolvedValue({ count: 1 });
  });

  it("rejects even a correct code when no attempt can be claimed", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      role: "SUPPLIER",
      isActive: true,
    });
    mockPrisma.passwordResetToken.findFirst.mockResolvedValue({
      id: "t1",
      attempts: 0,
      tokenHash: hashResetCode("u1", "123456"),
    });
    // Eşzamanlı istekler son hakkı tüketmiş.
    mockPrisma.passwordResetToken.updateMany.mockResolvedValue({ count: 0 });

    const res = await resetPOST(
      json({ email: "a@b.com", code: "123456", newPassword: "yeni-sifre-123456" })
    );

    expect(res.status).toBe(400);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("ends existing sessions when an admin resets a password", async () => {
    mockRequireRole.mockResolvedValue({ user: { userId: "admin-1", role: "ADMIN" } });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u2",
      role: "OPERATOR",
      isActive: true,
    });
    mockPrisma.user.update.mockResolvedValue({ id: "u2" });

    const res = await patchUser(json({ resetPassword: true }), {
      params: Promise.resolve({ id: "u2" }),
    });

    expect(res.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { passwordHash: "hashed", tokenVersion: { increment: 1 } },
      })
    );
  });

  it.each([
    [99, 401],
    [100, 429],
  ])("limits login per e-mail at 100 failures (%i previous -> %i)", async (count, status) => {
    mockPrisma.rateLimitBucket.findUnique.mockImplementation(async ({ where }) =>
      where.key.startsWith("login-email:") ? { count, windowStart: new Date() } : null
    );
    mockPrisma.user.findUnique.mockResolvedValue(null);

    const res = await loginPOST(json({ email: "a@b.com", password: "yanlis" }));

    expect(res.status).toBe(status);
  });
});
