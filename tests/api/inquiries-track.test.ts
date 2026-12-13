import { beforeEach, describe, expect, it, vi } from "vitest";

// GET /api/inquiries?code=...&phone4=... takip uç noktası.
// Prisma, oturum ve rate limit katmanı mock'lanır; veritabanı gerekmez.
const { mockPrisma, mockAuth, mockRateLimit } = vi.hoisted(() => ({
  mockPrisma: {
    inquiry: { findUnique: vi.fn() },
    user: { findUnique: vi.fn() },
  },
  mockAuth: {
    getSessionUser: vi.fn(),
    requireRole: vi.fn(),
  },
  mockRateLimit: {
    isRateLimited: vi.fn(),
    registerRateLimitHit: vi.fn(),
    resetRateLimit: vi.fn(),
  },
}));

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/auth", () => ({
  SESSION_COOKIE_NAME: "obp_session",
  getSessionUser: mockAuth.getSessionUser,
  requireRole: mockAuth.requireRole,
}));
vi.mock("@/lib/rate-limit", () => mockRateLimit);

import { GET } from "@/app/api/inquiries/route";

const CODE = "OBP-123456";

function fakeInquiry(overrides: Record<string, unknown> = {}) {
  return {
    code: CODE,
    status: "PRICE_SENT",
    partCode: "A6461500000",
    vin: "WDB9066331S123456",
    brand: "Mercedes-Benz",
    category: "ECU",
    customerOfferPrice: 9900,
    paymentToken: "pay-token-secret",
    customerPhone: "0532 111 22 33",
    createdAt: new Date("2026-12-01T10:00:00Z"),
    updatedAt: new Date("2026-12-02T10:00:00Z"),
    selectedOffer: { photoUrl: "/uploads/tek.jpg", photoUrls: [] },
    order: {
      orderNo: "SIP-1001",
      status: "SHIPPED",
      paymentStatus: "PAID",
      outboundCargoCode: "YURTICI",
      outboundTrackingNo: "TR123",
      invoiceNo: "OBP2026000000001",
      returnDeadlineAt: new Date("2026-12-20T10:00:00Z"),
      testLabRecord: {
        certificateCode: "CERT-1",
        result: "PASSED",
        testedAt: new Date("2026-12-03T10:00:00Z"),
      },
    },
    ...overrides,
  };
}

function track(query: string, headers: Record<string, string> = {}) {
  return GET(new Request(`http://localhost:3000/api/inquiries${query}`, { headers }));
}

describe("GET /api/inquiries (takip)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.getSessionUser.mockResolvedValue(null);
    mockAuth.requireRole.mockResolvedValue({ error: "unauthorized" });
    mockRateLimit.isRateLimited.mockResolvedValue(false);
    mockRateLimit.registerRateLimitHit.mockResolvedValue(undefined);
    mockRateLimit.resetRateLimit.mockResolvedValue(undefined);
  });

  it("code parametresi yoksa 400 döner", async () => {
    for (const query of ["", "?phone4=2233", "?code=%20%20"]) {
      const res = await track(query);
      expect(res.status).toBe(400);
      expect((await res.json()).error).toMatch(/code/);
    }
    expect(mockPrisma.inquiry.findUnique).not.toHaveBeenCalled();
  });

  it("bilinmeyen kod için 404 döner", async () => {
    mockPrisma.inquiry.findUnique.mockResolvedValue(null);

    const res = await track("?code=OBP-000000&phone4=2233");

    expect(res.status).toBe(404);
    const json = await res.json();
    expect(json.inquiry).toBeUndefined();
    // Var olmayan kod için deneme sayacı tutulmaz.
    expect(mockRateLimit.registerRateLimitHit).not.toHaveBeenCalled();
  });

  it("geçerli code + doğru phone4 ile talep durumunu döner", async () => {
    mockPrisma.inquiry.findUnique.mockResolvedValue(fakeInquiry());

    const res = await track(`?code=${CODE}&phone4=2233`);

    expect(res.status).toBe(200);
    const { inquiry } = await res.json();
    expect(inquiry).toMatchObject({
      verified: true,
      code: CODE,
      status: "PRICE_SENT",
      partCode: "A6461500000",
      customerOfferPrice: 9900,
      paymentToken: "pay-token-secret",
      photos: ["/uploads/tek.jpg"],
      order: {
        orderNo: "SIP-1001",
        outboundTrackingNo: "TR123",
        certificateCode: "CERT-1",
        testResult: "PASSED",
      },
    });
    // Doğrulanmış yanıtta bile telefon numarası geri dönmez.
    expect(inquiry.customerPhone).toBeUndefined();
    expect(JSON.stringify(inquiry)).not.toContain("0532");
    // Başarılı doğrulama kod bazlı deneme sayacını sıfırlar.
    expect(mockRateLimit.resetRateLimit).toHaveBeenCalledWith(`track-phone4:${CODE}`);
    expect(mockRateLimit.registerRateLimitHit).not.toHaveBeenCalled();
  });

  it("yanlış phone4 ile talep bilgisi sızdırmaz", async () => {
    mockPrisma.inquiry.findUnique.mockResolvedValue(fakeInquiry());

    for (const phone4 of ["0000", "233", "22334", "abcd"]) {
      const res = await track(`?code=${CODE}&phone4=${phone4}`);
      expect(res.status).toBe(403);
      const body = await res.text();
      expect(JSON.parse(body).inquiry).toBeUndefined();
      for (const secret of ["pay-token-secret", "A6461500000", "WDB9066331S123456", "0532", "SIP-1001"]) {
        expect(body).not.toContain(secret);
      }
    }

    // Her hatalı deneme hem kod hem IP sayacına yazılır.
    expect(mockRateLimit.registerRateLimitHit).toHaveBeenCalledTimes(8);
    expect(mockRateLimit.registerRateLimitHit).toHaveBeenCalledWith(
      `track-phone4:${CODE}`,
      expect.objectContaining({ max: 5 })
    );
    expect(mockRateLimit.resetRateLimit).not.toHaveBeenCalled();
  });

  it("kod büyük harfe normalize edilir", async () => {
    mockPrisma.inquiry.findUnique.mockResolvedValue(fakeInquiry());

    const res = await track("?code=%20obp-123456%20&phone4=2233");

    expect(res.status).toBe(200);
    expect(mockPrisma.inquiry.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { code: CODE } })
    );
  });

  it("phone4 verilmezse yalnızca durum özeti döner (kişisel veri ve ödeme linki yok)", async () => {
    mockPrisma.inquiry.findUnique.mockResolvedValue(fakeInquiry());

    const res = await track(`?code=${CODE}`);

    expect(res.status).toBe(200);
    const { inquiry } = await res.json();
    expect(inquiry.verified).toBe(false);
    expect(Object.keys(inquiry).sort()).toEqual(
      ["category", "code", "createdAt", "status", "updatedAt", "verified"].sort()
    );
    expect(mockRateLimit.isRateLimited).not.toHaveBeenCalled();
  });

  it("deneme limiti dolmuşsa doğru phone4 ile bile 429 döner", async () => {
    mockPrisma.inquiry.findUnique.mockResolvedValue(fakeInquiry());
    mockRateLimit.isRateLimited.mockResolvedValue(true);

    const res = await track(`?code=${CODE}&phone4=2233`);

    expect(res.status).toBe(429);
    const body = await res.text();
    expect(body).not.toContain("pay-token-secret");
    expect(JSON.parse(body).inquiry).toBeUndefined();
  });

  it("telefonu doğrulanmış giriş yapmış sahip phone4 girmeden detay görür", async () => {
    mockPrisma.inquiry.findUnique.mockResolvedValue(fakeInquiry());
    mockAuth.getSessionUser.mockResolvedValue({ userId: "cust-1", role: "CUSTOMER" });
    mockAuth.requireRole.mockResolvedValue({ user: { userId: "cust-1", role: "CUSTOMER" } });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "cust-1",
      email: "musteri@example.com",
      fullName: "Müşteri",
      phone: "+90 532 111 22 33",
      phoneVerifiedAt: new Date("2026-11-01T00:00:00Z"),
    });

    const res = await track(`?code=${CODE}`);

    expect(res.status).toBe(200);
    const { inquiry } = await res.json();
    expect(inquiry.verified).toBe(true);
    expect(inquiry.paymentToken).toBe("pay-token-secret");
    expect(mockRateLimit.isRateLimited).not.toHaveBeenCalled();
  });

  it("başka telefona sahip giriş yapmış müşteri sahip sayılmaz", async () => {
    mockPrisma.inquiry.findUnique.mockResolvedValue(fakeInquiry());
    mockAuth.getSessionUser.mockResolvedValue({ userId: "cust-2", role: "CUSTOMER" });
    mockAuth.requireRole.mockResolvedValue({ user: { userId: "cust-2", role: "CUSTOMER" } });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "cust-2",
      email: "baska@example.com",
      fullName: "Başka",
      phone: "0555 999 88 77",
      phoneVerifiedAt: new Date("2026-11-01T00:00:00Z"),
    });

    const res = await track(`?code=${CODE}`);

    expect(res.status).toBe(200);
    const { inquiry } = await res.json();
    expect(inquiry.verified).toBe(false);
    expect(inquiry.paymentToken).toBeUndefined();
  });
});
