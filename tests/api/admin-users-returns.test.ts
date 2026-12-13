import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireRole, mockPrisma } = vi.hoisted(() => ({
  mockRequireRole: vi.fn(),
  mockPrisma: {
    user: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    order: { findUnique: vi.fn(), update: vi.fn(), findMany: vi.fn() },
    inquiry: { update: vi.fn(), findMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => ({
  requireRole: mockRequireRole,
  hashPassword: async (p: string) => `hash:${p}`,
}));
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/events", () => ({ publishChange: vi.fn() }));
vi.mock("@/lib/adapters/notifications", () => ({ notifyAsync: vi.fn() }));

import { GET as listUsers, POST as createUser } from "@/app/api/admin/users/route";
import { PATCH as patchUser, DELETE as deleteUser } from "@/app/api/admin/users/[id]/route";
import { POST as decideReturn } from "@/app/api/admin/returns/[id]/route";
import { GET as exportCsv } from "@/app/api/admin/export/[type]/route";

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = (body: unknown) =>
  new Request("http://localhost/x", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

describe("admin users API", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockRequireRole.mockResolvedValue({ user: { userId: "me", role: "ADMIN" } });
  });

  it("restricts to ADMIN", async () => {
    mockRequireRole.mockResolvedValue({ error: "no", status: 403 });
    const res = await listUsers();
    expect(res.status).toBe(403);
    expect(mockRequireRole).toHaveBeenCalledWith(["ADMIN"]);
  });

  it("creates a user and returns a temp password once", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockImplementation(async ({ data }) => ({ id: "u1", ...data }));
    const res = await createUser(json({ fullName: "Ayşe Y", email: "AYSE@x.com", role: "OPERATOR" }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.tempPassword).toHaveLength(12);
    expect(mockPrisma.user.create.mock.calls[0][0].data.email).toBe("ayse@x.com");
    expect(mockPrisma.user.create.mock.calls[0][0].data.passwordHash).toBe(`hash:${body.tempPassword}`);
  });

  it("rejects non-staff roles on create", async () => {
    const res = await createUser(json({ fullName: "Ayşe Y", email: "a@x.com", role: "SUPPLIER" }));
    expect(res.status).toBe(400);
  });

  it("blocks demoting the last active admin", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "a1", role: "ADMIN", isActive: true });
    mockPrisma.user.count.mockResolvedValue(0);
    const res = await patchUser(json({ role: "OPERATOR" }), ctx("a1"));
    expect(res.status).toBe(409);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("allows demotion when another active admin exists", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "a1", role: "ADMIN", isActive: true });
    mockPrisma.user.count.mockResolvedValue(1);
    mockPrisma.user.update.mockResolvedValue({ id: "a1", role: "OPERATOR" });
    const res = await patchUser(json({ role: "OPERATOR" }), ctx("a1"));
    expect(res.status).toBe(200);
  });

  it("resets password with a temp password", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "o1", role: "OPERATOR", isActive: true });
    mockPrisma.user.update.mockResolvedValue({ id: "o1" });
    const res = await patchUser(json({ resetPassword: true }), ctx("o1"));
    const body = await res.json();
    expect(body.tempPassword).toHaveLength(12);
  });

  it("blocks self-deactivation and deleting the last admin", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "me", role: "ADMIN", isActive: true });
    expect((await patchUser(json({ isActive: false }), ctx("me"))).status).toBe(409);
    mockPrisma.user.findUnique.mockResolvedValue({ id: "a2", role: "ADMIN", isActive: true });
    mockPrisma.user.count.mockResolvedValue(0);
    expect((await deleteUser(new Request("http://localhost/x"), ctx("a2"))).status).toBe(409);
    expect(mockPrisma.user.delete).not.toHaveBeenCalled();
  });
});

describe("admin returns API", () => {
  const baseOrder = {
    id: "o1",
    orderNo: "S-1",
    inquiryId: "i1",
    status: "RETURN_REQUESTED",
    paymentStatus: "ESCROW_HELD",
    returnStatus: "REQUESTED",
    returnAdminNote: null,
    inquiry: { customerPhone: "0532" },
  };
  beforeEach(() => {
    vi.resetAllMocks();
    mockRequireRole.mockResolvedValue({ user: { userId: "me", role: "ADMIN" } });
  });

  it("approves a requested return without refunding", async () => {
    mockPrisma.order.findUnique.mockResolvedValue(baseOrder);
    const res = await decideReturn(json({ action: "approve" }), ctx("o1"));
    expect(res.status).toBe(200);
    expect(mockPrisma.order.update.mock.calls[0][0].data.returnStatus).toBe("APPROVED");
  });

  it("requires a note to reject", async () => {
    mockPrisma.order.findUnique.mockResolvedValue(baseOrder);
    const res = await decideReturn(json({ action: "reject" }), ctx("o1"));
    expect(res.status).toBe(400);
  });

  it("rejects and restores DELIVERED status", async () => {
    mockPrisma.order.findUnique.mockResolvedValue(baseOrder);
    mockPrisma.$transaction.mockResolvedValue([]);
    const res = await decideReturn(json({ action: "reject", note: "Ürün kullanılmış" }), ctx("o1"));
    expect(res.status).toBe(200);
    expect(mockPrisma.order.update.mock.calls[0][0].data).toMatchObject({
      returnStatus: "REJECTED",
      status: "DELIVERED",
    });
  });

  it("refuses when already refunded or no return exists", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({ ...baseOrder, paymentStatus: "REFUNDED" });
    expect((await decideReturn(json({ action: "approve" }), ctx("o1"))).status).toBe(409);
    mockPrisma.order.findUnique.mockResolvedValue({ ...baseOrder, status: "DELIVERED", returnStatus: null });
    expect((await decideReturn(json({ action: "approve" }), ctx("o1"))).status).toBe(409);
  });
});

describe("admin export API", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockRequireRole.mockResolvedValue({ user: { userId: "me", role: "ADMIN" } });
  });
  it("404s on unknown type", async () => {
    const res = await exportCsv(new Request("http://localhost/x"), { params: Promise.resolve({ type: "nope" }) } as never);
    expect(res.status).toBe(404);
  });
  it("401/403 passes through", async () => {
    mockRequireRole.mockResolvedValue({ error: "x", status: 401 });
    const res = await exportCsv(new Request("http://localhost/x"), { params: Promise.resolve({ type: "orders" }) } as never);
    expect(res.status).toBe(401);
  });
});
