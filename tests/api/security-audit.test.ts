import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";

const { mockPrisma, mockRequireRole } = vi.hoisted(() => ({
  mockRequireRole: vi.fn(),
  mockPrisma: {
    user: { findUnique: vi.fn() },
    rateLimitBucket: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
    auditLog: { create: vi.fn(), count: vi.fn(), findMany: vi.fn(), groupBy: vi.fn() },
    systemSetting: { findUnique: vi.fn(), upsert: vi.fn() },
    notificationLog: { findUnique: vi.fn(), update: vi.fn() },
  },
}));

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return { ...actual, requireRole: mockRequireRole };
});

import { POST as loginPOST } from "@/app/api/auth/login/route";
import { GET as integrationsGET, PATCH as integrationsPATCH } from "@/app/api/admin/integrations/route";
import { GET as auditGET } from "@/app/api/admin/audit/route";
import { POST as retryPOST } from "@/app/api/admin/notifications/[id]/retry/route";
import { encryptSecret, isEncryptedSecret, SECRET_MASK } from "@/lib/crypto-secrets";

const adminAuth = {
  user: { userId: "admin-1", email: "admin@test", fullName: "Admin", role: "ADMIN" as const },
};

function loginReq(email: string, password: string) {
  return new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.7" },
    body: JSON.stringify({ email, password }),
  });
}

describe("Güvenlik & denetim", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("SETTINGS_ENCRYPTION_KEY", "api-test-key");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mockPrisma.rateLimitBucket.findUnique.mockResolvedValue(null);
    mockPrisma.rateLimitBucket.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.rateLimitBucket.upsert.mockResolvedValue({});
    mockPrisma.rateLimitBucket.deleteMany.mockResolvedValue({ count: 0 });
    mockPrisma.auditLog.create.mockResolvedValue({});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe("POST /api/auth/login", () => {
    it("DB sayacı dolu ise 429 döner (kalıcı rate limit)", async () => {
      mockPrisma.rateLimitBucket.findUnique.mockImplementation(async ({ where }) =>
        where.key === "login:203.0.113.7:a@b.co"
          ? { key: where.key, count: 5, windowStart: new Date() }
          : null
      );
      const res = await loginPOST(loginReq("A@b.co", "x"));
      expect(res.status).toBe(429);
      expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
    });

    it("hatalı şifre: sayaç artar ve LOGIN_FAILURE kaydı yazılır", async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: "u1",
        email: "a@b.co",
        isActive: true,
        passwordHash: await bcrypt.hash("dogru", 4),
        role: "ADMIN",
        supplierProfile: null,
      });
      const res = await loginPOST(loginReq("a@b.co", "yanlis"));
      expect(res.status).toBe(401);
      expect(mockPrisma.rateLimitBucket.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ where: { key: "login:203.0.113.7:a@b.co" } })
      );
      expect(mockPrisma.rateLimitBucket.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ where: { key: "login-ip:203.0.113.7" } })
      );
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action: "LOGIN_FAILURE",
          entityId: "u1",
          ip: "203.0.113.7",
          after: { email: "a@b.co", reason: "INVALID_PASSWORD" },
        }),
      });
    });

    it("başarılı giriş: sayaç sıfırlanır ve LOGIN_SUCCESS yazılır", async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: "u1",
        email: "a@b.co",
        fullName: "A",
        phone: null,
        isActive: true,
        passwordHash: await bcrypt.hash("dogru", 4),
        role: "ADMIN",
        supplierProfile: null,
      });
      const res = await loginPOST(loginReq("a@b.co", "dogru"));
      expect(res.status).toBe(200);
      expect(mockPrisma.rateLimitBucket.deleteMany).toHaveBeenCalledWith({
        where: { key: "login:203.0.113.7:a@b.co" },
      });
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ action: "LOGIN_SUCCESS", actorId: "u1", actorRole: "ADMIN" }),
      });
    });
  });

  describe("/api/admin/integrations", () => {
    const row = {
      smsProvider: "sandbox",
      netgsmUserCode: "",
      netgsmPassword: "",
      netgsmHeader: "",
      whatsappApiUrl: "",
      whatsappApiToken: "",
      cargoProvider: "sandbox",
      cargoApiKey: "",
      cargoApiSecret: "",
      vinApiUrl: "",
      vinApiKey: "",
    };

    it("GET sırları maskeli döndürür, sandbox bilgisini içerir", async () => {
      mockRequireRole.mockResolvedValue(adminAuth);
      mockPrisma.systemSetting.findUnique.mockResolvedValue({
        ...row,
        cargoApiKey: encryptSecret("kargo-anahtar"),
      });
      const res = await integrationsGET();
      const body = await res.json();
      expect(body.integrations.cargoApiKey).toBe(SECRET_MASK);
      expect(JSON.stringify(body)).not.toContain("kargo-anahtar");
      expect(body.sandbox).toEqual({ sms: true, whatsapp: true });
      expect(body.secretsConfigured.cargoApiKey).toBe(true);
    });

    it("PATCH şifreli yazar, maskeyi korur ve INTEGRATIONS_UPDATE kaydı düşer", async () => {
      mockRequireRole.mockResolvedValue(adminAuth);
      mockPrisma.systemSetting.findUnique.mockResolvedValue({
        ...row,
        cargoApiKey: encryptSecret("kargo-anahtar"),
      });
      mockPrisma.systemSetting.upsert.mockResolvedValue({});
      const res = await integrationsPATCH(
        new Request("http://localhost/api/admin/integrations", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cargoApiKey: SECRET_MASK, whatsappApiToken: "wa-token" }),
        })
      );
      expect(res.status).toBe(200);
      const update = mockPrisma.systemSetting.upsert.mock.calls[0][0].update;
      expect(update.cargoApiKey).toBeUndefined();
      expect(isEncryptedSecret(update.whatsappApiToken)).toBe(true);
      const auditCall = mockPrisma.auditLog.create.mock.calls[0][0].data;
      expect(auditCall.action).toBe("INTEGRATIONS_UPDATE");
      expect(JSON.stringify(auditCall)).not.toContain("wa-token");
    });

    it("PATCH yalnızca ADMIN", async () => {
      mockRequireRole.mockResolvedValue({ error: "yetki yok", status: 403 });
      const res = await integrationsPATCH(
        new Request("http://localhost/api/admin/integrations", { method: "PATCH", body: "{}" })
      );
      expect(res.status).toBe(403);
      expect(mockRequireRole).toHaveBeenCalledWith(["ADMIN"]);
    });
  });

  describe("GET /api/admin/audit", () => {
    it("ADMIN dışı rolleri reddeder", async () => {
      mockRequireRole.mockResolvedValue({ error: "yetki yok", status: 403 });
      const res = await auditGET(new Request("http://localhost/api/admin/audit"));
      expect(res.status).toBe(403);
      expect(mockRequireRole).toHaveBeenCalledWith(["ADMIN"]);
    });

    it("filtreli ve sayfalı liste döner", async () => {
      mockRequireRole.mockResolvedValue(adminAuth);
      mockPrisma.auditLog.count.mockResolvedValue(120);
      mockPrisma.auditLog.findMany.mockResolvedValue([{ id: "a1", action: "LOGIN_FAILURE" }]);
      mockPrisma.auditLog.groupBy.mockResolvedValue([{ action: "LOGIN_FAILURE", _count: { _all: 3 } }]);
      const res = await auditGET(
        new Request("http://localhost/api/admin/audit?page=2&pageSize=50&action=LOGIN_FAILURE")
      );
      const body = await res.json();
      expect(body.totalPages).toBe(3);
      expect(body.actions).toEqual([{ action: "LOGIN_FAILURE", count: 3 }]);
      expect(mockPrisma.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { action: "LOGIN_FAILURE" }, skip: 50, take: 50 })
      );
    });
  });

  describe("POST /api/admin/notifications/[id]/retry", () => {
    it("kayıt yoksa 404", async () => {
      mockRequireRole.mockResolvedValue(adminAuth);
      mockPrisma.notificationLog.findUnique.mockResolvedValue(null);
      const res = await retryPOST(new Request("http://localhost", { method: "POST" }), {
        params: Promise.resolve({ id: "x" }),
      });
      expect(res.status).toBe(404);
    });

    it("sandbox'taki SMS yeniden denenir, sonuç ve denetim kaydı döner", async () => {
      mockRequireRole.mockResolvedValue(adminAuth);
      mockPrisma.systemSetting.findUnique.mockResolvedValue(null);
      mockPrisma.notificationLog.findUnique.mockResolvedValue({
        id: "n1", channel: "SMS", recipient: "05321234567", template: "T", message: "m", status: "SANDBOX",
      });
      mockPrisma.notificationLog.update.mockImplementation(async ({ data }) => ({
        id: "n1", status: data.status, errorMessage: data.errorMessage, retryCount: 1,
      }));
      const res = await retryPOST(new Request("http://localhost", { method: "POST" }), {
        params: Promise.resolve({ id: "n1" }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.delivered).toBe(false);
      expect(body.notification.status).toBe("SANDBOX");
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ action: "NOTIFICATION_RETRY", entityId: "n1" }),
      });
    });
  });
});
