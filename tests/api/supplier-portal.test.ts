import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireRole, mockPrisma } = vi.hoisted(() => ({
  mockRequireRole: vi.fn(),
  mockPrisma: {
    inquiry: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    supplierOffer: {
      upsert: vi.fn(),
      findUnique: vi.fn(),
      deleteMany: vi.fn(),
      count: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    order: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    supplierProfile: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    supplierLedgerEntry: {
      findMany: vi.fn(),
      groupBy: vi.fn(),
    },
    notificationLog: {
      create: vi.fn(),
    },
  },
}));

vi.mock("@/lib/auth", () => ({
  requireRole: mockRequireRole,
  verifyPassword: vi.fn(async (plain: string) => plain === "dogru-sifre"),
}));

vi.mock("@/lib/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/audit")>()),
  recordAudit: vi.fn(async () => undefined),
}));

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
}));

import { GET as getRfqs } from "@/app/api/supplier/rfqs/route";
import { POST as postOffer, DELETE as deleteOffer } from "@/app/api/supplier/offers/route";
import { PATCH as patchProfile } from "@/app/api/supplier/profile/route";
import { isValidTrIban, maskContactInfo } from "@/lib/supplier-utils";
import { GET as getOrders } from "@/app/api/supplier/orders/route";
import { POST as shipOrder } from "@/app/api/supplier/orders/[id]/ship/route";
import { GET as getLedger } from "@/app/api/supplier/ledger/route";

const SUPPLIER_SESSION = {
  user: {
    userId: "user-sup-1",
    email: "tedarikci@example.com",
    fullName: "Yıldız Oto Beyin",
    role: "SUPPLIER" as const,
    supplierId: "sup-1",
  },
};

describe("Supplier Portal APIs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(SUPPLIER_SESSION);
    // Onaylı tedarikçi profili varsayılanı (onay kontrolü için gerçek veri şekli).
    mockPrisma.supplierProfile.findUnique.mockResolvedValue({
      isApproved: true,
    });
  });

  describe("RBAC & Authentication", () => {
    it("returns 401 when unauthenticated across all supplier endpoints", async () => {
      mockRequireRole.mockResolvedValue({
        error: "Oturum açmanız gerekiyor.",
        status: 401,
      });

      const rfqRes = await getRfqs(new Request("http://localhost/api/supplier/rfqs"));
      expect(rfqRes.status).toBe(401);

      const offerRes = await postOffer(
        new Request("http://localhost/api/supplier/offers", {
          method: "POST",
          body: JSON.stringify({}),
        })
      );
      expect(offerRes.status).toBe(401);

      const ordersRes = await getOrders(new Request("http://localhost/api/supplier/orders"));
      expect(ordersRes.status).toBe(401);

      const shipRes = await shipOrder(
        new Request("http://localhost/api/supplier/orders/ord-1/ship", {
          method: "POST",
        }),
        { params: Promise.resolve({ id: "ord-1" }) }
      );
      expect(shipRes.status).toBe(401);

      const ledgerRes = await getLedger(new Request("http://localhost/api/supplier/ledger"));
      expect(ledgerRes.status).toBe(401);
    });

    it("returns 403 for non-SUPPLIER role or missing supplierId", async () => {
      mockRequireRole.mockResolvedValue({
        error: "Bu işlem için yetkiniz bulunmuyor.",
        status: 403,
      });

      const rfqRes = await getRfqs(new Request("http://localhost/api/supplier/rfqs"));
      expect(rfqRes.status).toBe(403);
      expect(mockRequireRole).toHaveBeenCalledWith(["SUPPLIER"]);

      mockRequireRole.mockResolvedValue({
        user: {
          ...SUPPLIER_SESSION.user,
          supplierId: null,
        },
      });

      const ledgerRes = await getLedger(new Request("http://localhost/api/supplier/ledger"));
      expect(ledgerRes.status).toBe(403);
    });
  });

  describe("GET /api/supplier/rfqs", () => {
    it("returns sanitized RFQs and strips customer PII and margin fields", async () => {
      mockPrisma.inquiry.findMany.mockResolvedValue([
        {
          id: "inq-1",
          code: "TLP-2026-001",
          partCode: "A646 150 00 00",
          vin: "WDF63960313482910",
          decodedVehicleJson: { brand: "Mercedes-Benz", modelYear: 2012 },
          category: "ECU",
          brand: "Mercedes-Benz",
          note: "Acil motor beyni",
          status: "BROADCASTED",
          broadcastedAt: new Date("2026-11-20T10:00:00Z"),
          createdAt: new Date("2026-11-20T09:00:00Z"),
          // Simulate accidental PII leakage from underlying query/mock
          customerName: "Ahmet Yılmaz",
          customerPhone: "+905551234567",
          customerEmail: "ahmet@example.com",
          deliveryAddress: "İstanbul Kadıköy",
          customerOfferPrice: 9750,
          marginPercent: 22,
          netProfit: 1400,
          offers: [
            {
              id: "off-1",
              inquiryId: "inq-1",
              supplierId: "sup-1",
              purchasePrice: 8000,
              shippingDays: 1,
              conditionNote: "Test edilmiş temiz çıkma",
              photoUrl: null,
              status: "PENDING",
              createdAt: new Date("2026-11-20T11:00:00Z"),
              updatedAt: new Date("2026-11-20T11:00:00Z"),
            },
          ],
        },
      ]);

      const res = await getRfqs(new Request("http://localhost/api/supplier/rfqs"));
      expect(res.status).toBe(200);

      expect(mockPrisma.inquiry.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: { in: ["BROADCASTED", "QUOTES_RECEIVED"] } },
          orderBy: { createdAt: "desc" },
        })
      );

      const data = await res.json();
      expect(data.rfqs).toHaveLength(1);
      const rfq = data.rfqs[0];

      expect(rfq.id).toBe("inq-1");
      expect(rfq.code).toBe("TLP-2026-001");
      expect(rfq.partCode).toBe("A646 150 00 00");
      expect(rfq.myOffer).toMatchObject({
        id: "off-1",
        purchasePrice: 8000,
      });

      expect(rfq).not.toHaveProperty("customerName");
      expect(rfq).not.toHaveProperty("customerPhone");
      expect(rfq).not.toHaveProperty("customerEmail");
      expect(rfq).not.toHaveProperty("deliveryAddress");
      expect(rfq).not.toHaveProperty("customerOfferPrice");
      expect(rfq).not.toHaveProperty("marginPercent");
      expect(rfq).not.toHaveProperty("netProfit");
      expect(rfq).not.toHaveProperty("offers");
    });
  });

  describe("POST /api/supplier/offers", () => {
    it("validates purchasePrice > 0 and rejects invalid payloads with 400", async () => {
      const zeroPriceRes = await postOffer(
        new Request("http://localhost/api/supplier/offers", {
          method: "POST",
          body: JSON.stringify({
            inquiryId: "inq-1",
            purchasePrice: 0,
            shippingDays: 2,
            conditionNote: "Sağlam parça",
          }),
        })
      );
      expect(zeroPriceRes.status).toBe(400);

      const negativePriceRes = await postOffer(
        new Request("http://localhost/api/supplier/offers", {
          method: "POST",
          body: JSON.stringify({
            inquiryId: "inq-1",
            purchasePrice: -500,
            conditionNote: "Sağlam parça",
          }),
        })
      );
      expect(negativePriceRes.status).toBe(400);
      expect(mockPrisma.supplierOffer.upsert).not.toHaveBeenCalled();
    });

    it("upserts offer and transitions BROADCASTED inquiry to QUOTES_RECEIVED", async () => {
      mockPrisma.inquiry.findUnique.mockResolvedValue({
        id: "inq-1",
        status: "BROADCASTED",
      });
      mockPrisma.supplierOffer.upsert.mockResolvedValue({
        id: "off-1",
        inquiryId: "inq-1",
        supplierId: "sup-1",
        purchasePrice: 7500,
        shippingDays: 1,
        conditionNote: "Orijinal sökme garantili",
        photoUrl: null,
        status: "PENDING",
      });
      mockPrisma.inquiry.update.mockResolvedValue({
        id: "inq-1",
        status: "QUOTES_RECEIVED",
      });

      const res = await postOffer(
        new Request("http://localhost/api/supplier/offers", {
          method: "POST",
          body: JSON.stringify({
            inquiryId: "inq-1",
            purchasePrice: 7500,
            conditionNote: "Orijinal sökme garantili",
          }),
        })
      );

      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.offer.purchasePrice).toBe(7500);

      expect(mockPrisma.supplierOffer.upsert).toHaveBeenCalledWith({
        where: {
          inquiryId_supplierId: {
            inquiryId: "inq-1",
            supplierId: "sup-1",
          },
        },
        create: {
          inquiryId: "inq-1",
          supplierId: "sup-1",
          purchasePrice: 7500,
          shippingDays: 1,
          conditionNote: "Orijinal sökme garantili",
          photoUrl: null,
          photoUrls: [],
        },
        update: {
          purchasePrice: 7500,
          shippingDays: 1,
          conditionNote: "Orijinal sökme garantili",
          photoUrl: null,
        },
      });

      expect(mockPrisma.inquiry.update).toHaveBeenCalledWith({
        where: { id: "inq-1" },
        data: { status: "QUOTES_RECEIVED" },
      });
    });

    it("rejects offers on closed inquiries", async () => {
      mockPrisma.inquiry.findUnique.mockResolvedValue({
        id: "inq-1",
        status: "PAID",
      });

      const res = await postOffer(
        new Request("http://localhost/api/supplier/offers", {
          method: "POST",
          body: JSON.stringify({
            inquiryId: "inq-1",
            purchasePrice: 7500,
            conditionNote: "Orijinal sökme garantili",
          }),
        })
      );

      expect(res.status).toBe(400);
      expect(mockPrisma.supplierOffer.upsert).not.toHaveBeenCalled();
    });
  });

  describe("GET /api/supplier/orders", () => {
    it("returns supplier orders without customerPrice, netProfit, or deliveryAddress", async () => {
      mockPrisma.order.findMany.mockResolvedValue([
        {
          id: "ord-1",
          orderNo: "OBP-1001",
          purchasePrice: 8000,
          customerPrice: 9750,
          netProfit: 1400,
          deliveryAddress: "Gizli Adres",
          status: "PAID",
          inboundCargoCode: null,
          inboundTrackingNo: null,
          createdAt: new Date("2026-11-21T10:00:00Z"),
          inquiry: {
            code: "TLP-2026-001",
            partCode: "A646 150 00 00",
            brand: "Mercedes-Benz",
            category: "ECU",
            vin: "WDF63960313482910",
            customerPhone: "+905551234567",
          },
          testLabRecord: null,
        },
      ]);

      const res = await getOrders(new Request("http://localhost/api/supplier/orders"));
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.orders).toHaveLength(1);
      const order = data.orders[0];

      expect(order.orderNo).toBe("OBP-1001");
      expect(order.purchasePrice).toBe(8000);
      expect(order).not.toHaveProperty("customerPrice");
      expect(order).not.toHaveProperty("netProfit");
      expect(order).not.toHaveProperty("deliveryAddress");
      expect(order.inquiry).not.toHaveProperty("customerPhone");
    });
  });

  describe("POST /api/supplier/orders/[id]/ship", () => {
    it("enforces supplier ownership and returns 403 for another supplier's order", async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: "ord-99",
        orderNo: "OBP-9999",
        inquiryId: "inq-99",
        supplierId: "sup-other",
        status: "PAID",
        inboundCargoCode: null,
        inboundTrackingNo: null,
      });

      const res = await shipOrder(
        new Request("http://localhost/api/supplier/orders/ord-99/ship", {
          method: "POST",
        }),
        { params: Promise.resolve({ id: "ord-99" }) }
      );

      expect(res.status).toBe(403);
      expect(mockPrisma.order.update).not.toHaveBeenCalled();
    });

    it("generates OBP-MERKEZ cargo code, updates order & inquiry, and logs notification", async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: "ord-1",
        orderNo: "OBP-1001",
        inquiryId: "inq-1",
        supplierId: "sup-1",
        status: "PAID",
        inboundCargoCode: null,
        inboundTrackingNo: null,
      });

      mockPrisma.order.update.mockImplementation(async ({ data }) => ({
        id: "ord-1",
        orderNo: "OBP-1001",
        purchasePrice: 8000,
        status: data.status,
        inboundCargoCode: data.inboundCargoCode,
        inboundTrackingNo: data.inboundTrackingNo,
        createdAt: new Date("2026-11-21T10:00:00Z"),
      }));
      mockPrisma.inquiry.update.mockResolvedValue({
        id: "inq-1",
        status: "SUPPLIER_SHIPPED",
      });
      mockPrisma.notificationLog.create.mockResolvedValue({ id: "notif-1" });

      const res = await shipOrder(
        new Request("http://localhost/api/supplier/orders/ord-1/ship", {
          method: "POST",
        }),
        { params: Promise.resolve({ id: "ord-1" }) }
      );

      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.cargoLabel.direction).toBe("INBOUND_TO_HUB");
      expect(data.cargoLabel.cargoCode).toMatch(/^OBP-MERKEZ-[A-F0-9]{6}$/);
      expect(data.order.status).toBe("SUPPLIER_SHIPPED");
      expect(data.order.inboundCargoCode).toBe(data.cargoLabel.cargoCode);

      expect(mockPrisma.inquiry.update).toHaveBeenCalledWith({
        where: { id: "inq-1" },
        data: { status: "SUPPLIER_SHIPPED" },
      });

      expect(mockPrisma.notificationLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          channel: "PANEL",
          template: "SUPPLIER_SHIPPED",
          relatedInquiryId: "inq-1",
        }),
      });
    });
  });

  describe("GET /api/supplier/ledger", () => {
    it("returns supplier profile metrics and ledger entries", async () => {
      mockPrisma.supplierProfile.findUnique.mockResolvedValue({
        companyName: "Yıldız Oto Beyin",
        city: "İstanbul",
        district: "İkitelli",
        rating: 4.9,
        totalDelivered: 42,
        defectCount: 1,
        balance: 16500,
        specialtyBrands: ["Mercedes-Benz", "BMW"],
        isApproved: true,
      });

      mockPrisma.supplierLedgerEntry.findMany.mockResolvedValue([
        {
          id: "led-1",
          orderId: "ord-1",
          type: "CREDIT_EARNED",
          amount: 8000,
          description: "OBP-1001 Test Onaylı Hakediş",
          status: "SETTLED",
          createdAt: new Date("2026-11-22T12:00:00Z"),
        },
      ]);

      const res = await getLedger(new Request("http://localhost/api/supplier/ledger"));
      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.profile).toEqual({
        companyName: "Yıldız Oto Beyin",
        city: "İstanbul",
        district: "İkitelli",
        rating: 4.9,
        totalDelivered: 42,
        defectCount: 1,
        balance: 16500,
        specialtyBrands: ["Mercedes-Benz", "BMW"],
        isApproved: true,
      });
      expect(data.entries).toHaveLength(1);
      expect(data.entries[0]).toMatchObject({
        id: "led-1",
        type: "CREDIT_EARNED",
        amount: 8000,
        status: "SETTLED",
      });
    });
  });

  describe("DELETE /api/supplier/offers (teklif geri çekme)", () => {
    const pendingOffer = {
      id: "off-1",
      supplierId: "sup-1",
      status: "PENDING",
      inquiryId: "inq-1",
      inquiry: { status: "QUOTES_RECEIVED", selectedOfferId: null },
    };

    it("withdraws own PENDING offer and reverts inquiry when no offers remain", async () => {
      mockPrisma.supplierOffer.findUnique.mockResolvedValue(pendingOffer);
      mockPrisma.supplierOffer.deleteMany.mockResolvedValue({ count: 1 });
      mockPrisma.supplierOffer.count.mockResolvedValue(0);
      mockPrisma.inquiry.updateMany.mockResolvedValue({ count: 1 });

      const res = await deleteOffer(
        new Request("http://localhost/api/supplier/offers?id=off-1", { method: "DELETE" })
      );
      expect(res.status).toBe(200);
      expect(mockPrisma.supplierOffer.deleteMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: "off-1", supplierId: "sup-1", status: "PENDING" }),
        })
      );
      expect(mockPrisma.inquiry.updateMany).toHaveBeenCalledWith({
        where: { id: "inq-1", status: "QUOTES_RECEIVED" },
        data: { status: "BROADCASTED" },
      });
    });

    it("returns 404 for another supplier's offer", async () => {
      mockPrisma.supplierOffer.findUnique.mockResolvedValue({ ...pendingOffer, supplierId: "sup-2" });
      const res = await deleteOffer(
        new Request("http://localhost/api/supplier/offers?id=off-1", { method: "DELETE" })
      );
      expect(res.status).toBe(404);
      expect(mockPrisma.supplierOffer.deleteMany).not.toHaveBeenCalled();
    });

    it("returns 409 for accepted offers or closed inquiries", async () => {
      mockPrisma.supplierOffer.findUnique.mockResolvedValue({ ...pendingOffer, status: "ACCEPTED" });
      const accepted = await deleteOffer(
        new Request("http://localhost/api/supplier/offers?id=off-1", { method: "DELETE" })
      );
      expect(accepted.status).toBe(409);

      mockPrisma.supplierOffer.findUnique.mockResolvedValue({
        ...pendingOffer,
        inquiry: { status: "OFFER_SENT", selectedOfferId: null },
      });
      const closed = await deleteOffer(
        new Request("http://localhost/api/supplier/offers?id=off-1", { method: "DELETE" })
      );
      expect(closed.status).toBe(409);
      expect(mockPrisma.supplierOffer.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe("RFQ note masking", () => {
    it("masks phone numbers and e-mails in customer notes", () => {
      const masked = maskContactInfo(
        "Acil lazım, 0532 123 45 67 arayın veya ahmet@example.com yazın. Parça A646 150 00 00"
      );
      expect(masked).not.toContain("0532");
      expect(masked).not.toContain("ahmet@example.com");
      expect(masked).toContain("A646 150 00 00");
      expect(maskContactInfo("Tel:05321234567")).not.toContain("5321234567");
      expect(maskContactInfo("+90 (212) 555 44 33")).not.toContain("555 44 33");
      expect(maskContactInfo("HW 0281 015 053, VIN WDF63960313482910")).toBe(
        "HW 0281 015 053, VIN WDF63960313482910"
      );
    });

    it("applies masking in GET /api/supplier/rfqs", async () => {
      mockPrisma.inquiry.findMany.mockResolvedValue([
        {
          id: "inq-2",
          code: "TLP-2",
          category: "ECU",
          note: "Bana +90 555 111 22 33 numarasından ulaşın",
          status: "BROADCASTED",
          createdAt: new Date(),
          photoUrls: [],
          offers: [],
        },
      ]);
      const res = await getRfqs(new Request("http://localhost/api/supplier/rfqs"));
      const data = await res.json();
      expect(data.rfqs[0].note).not.toMatch(/555/);
    });
  });

  describe("PATCH /api/supplier/profile", () => {
    const current = {
      companyName: "Yıldız Oto Beyin",
      city: "İstanbul",
      district: null,
      taxNumber: null,
      iban: null,
      specialtyBrands: [],
      isApproved: true,
    };

    it("validates TR IBAN checksum", () => {
      expect(isValidTrIban("TR33 0006 1005 1978 6457 8413 26")).toBe(true);
      expect(isValidTrIban("TR33 0006 1005 1978 6457 8413 27")).toBe(false);
      expect(isValidTrIban("DE89370400440532013000")).toBe(false);
    });

    it("rejects invalid IBAN with 400", async () => {
      const res = await patchProfile(
        new Request("http://localhost/api/supplier/profile", {
          method: "PATCH",
          body: JSON.stringify({ iban: "TR00 1234" }),
        })
      );
      expect(res.status).toBe(400);
    });

    it("requires current password to change IBAN", async () => {
      mockPrisma.supplierProfile.findUnique.mockResolvedValue(current);
      mockPrisma.user.findUnique.mockResolvedValue({ passwordHash: "hash" });

      const noPw = await patchProfile(
        new Request("http://localhost/api/supplier/profile", {
          method: "PATCH",
          body: JSON.stringify({ iban: "TR330006100519786457841326" }),
        })
      );
      expect(noPw.status).toBe(403);
      expect(mockPrisma.supplierProfile.update).not.toHaveBeenCalled();

      mockPrisma.supplierProfile.update.mockResolvedValue({
        ...current,
        iban: "TR330006100519786457841326",
      });
      const ok = await patchProfile(
        new Request("http://localhost/api/supplier/profile", {
          method: "PATCH",
          body: JSON.stringify({
            iban: "TR33 0006 1005 1978 6457 8413 26",
            currentPassword: "dogru-sifre",
          }),
        })
      );
      expect(ok.status).toBe(200);
      expect(mockPrisma.supplierProfile.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "sup-1" },
          data: { iban: "TR330006100519786457841326" },
        })
      );
    });
  });
});
