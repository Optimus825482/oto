import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: { auditLog: { create: vi.fn() } },
}));
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

import { auditDiff, getClientIp, recordAudit, sanitizeAuditRecord, REDACTED } from "@/lib/audit";

describe("audit helpers", () => {
  beforeEach(() => vi.clearAllMocks());

  it("auditDiff yalnızca değişen alanları döndürür ve sırları gizler", () => {
    const diff = auditDiff(
      { a: 1, b: "x", netgsmPassword: "old", c: true },
      { a: 2, b: "x", netgsmPassword: "new", c: undefined }
    );
    expect(diff.before).toEqual({ a: 1, netgsmPassword: REDACTED });
    expect(diff.after).toEqual({ a: 2, netgsmPassword: REDACTED });
  });

  it("sanitizeAuditRecord uzun metni kısaltır, tarihleri ISO yapar", () => {
    const d = new Date("2026-01-01T00:00:00Z");
    const out = sanitizeAuditRecord({ long: "x".repeat(1000), d, apiKey: "k" });
    expect((out.long as string).length).toBeLessThan(400);
    expect(out.d).toBe("2026-01-01T00:00:00.000Z");
    expect(out.apiKey).toBe(REDACTED);
  });

  it("getClientIp güvenilir proxy IP'sini alır (x-real-ip öncelikli, yoksa son hop)", () => {
    const req = new Request("http://x", {
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
    });
    expect(getClientIp(req)).toBe("5.6.7.8");
    expect(getClientIp(new Request("http://x", { headers: { "x-real-ip": "9.9.9.9" } }))).toBe("9.9.9.9");
    expect(getClientIp(null)).toBeNull();
  });

  it("recordAudit kayıt yazar ve DB hatasında fırlatmaz", async () => {
    const req = new Request("http://x", {
      headers: { "x-forwarded-for": "10.0.0.1", "user-agent": "vitest" },
    });
    await recordAudit({
      actor: { userId: "u1", email: "a@b.c", role: "ADMIN" },
      action: "SETTINGS_UPDATE",
      entity: "SystemSetting",
      entityId: "default",
      before: { x: 1 },
      after: { x: 2, whatsappApiToken: "t" },
      request: req,
    });
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: "u1",
        actorEmail: "a@b.c",
        actorRole: "ADMIN",
        action: "SETTINGS_UPDATE",
        ip: "10.0.0.1",
        userAgent: "vitest",
        before: { x: 1 },
        after: { x: 2, whatsappApiToken: REDACTED },
      }),
    });

    mockPrisma.auditLog.create.mockRejectedValueOnce(new Error("db down"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(recordAudit({ action: "X", entity: "Y" })).resolves.toBeUndefined();
    spy.mockRestore();
  });
});
