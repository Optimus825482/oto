import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma, mockRequireRole, mockPublishChange, mockNotifyAsync, mockGetPaymentProviderFor, mockGetCargoProvider, mockIsRateLimited, mockRegisterRateLimitHit } =
  vi.hoisted(() => ({
    mockPrisma: {
      order: {
        findUnique: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      inquiry: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      payment: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      testLabRecord: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
      },
      supplierLedgerEntry: {
        findFirst: vi.fn(),
        create: vi.fn(),
        delete: vi.fn(),
      },
      supplierProfile: {
        update: vi.fn(),
      },
      $transaction: vi.fn(),
    },
    mockRequireRole: vi.fn(),
    mockPublishChange: vi.fn(),
    mockNotifyAsync: vi.fn(),
    mockGetPaymentProviderFor: vi.fn(),
    mockGetCargoProvider: vi.fn(),
    mockIsRateLimited: vi.fn(),
    mockRegisterRateLimitHit: vi.fn(),
  }));

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/auth", () => ({ requireRole: mockRequireRole }));
vi.mock("@/lib/events", () => ({ publishChange: mockPublishChange }));
vi.mock("@/lib/adapters/notifications", () => ({ notifyAsync: mockNotifyAsync }));
vi.mock("@/lib/adapters/payment", () => ({ getPaymentProviderFor: mockGetPaymentProviderFor }));
vi.mock("@/lib/adapters/cargo", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/adapters/cargo")>();
  return { ...actual, getCargoProvider: mockGetCargoProvider };
});
vi.mock("@/lib/company", () => ({
  getCompanyInfo: vi.fn().mockResolvedValue({
    companyName: "OtoBeyin",
    companyPhone: "0850",
    companyAddress: "İstanbul",
  }),
}));
vi.mock("@/lib/rate-limit", () => ({
  isRateLimited: mockIsRateLimited,
  registerRateLimitHit: mockRegisterRateLimitHit,
}));
vi.mock("@/lib/customer-account", () => ({
  sessionOwnsInquiry: vi.fn().mockResolvedValue(true),
}));

import { POST as deliverOrder } from "@/app/api/admin/orders/[id]/deliver/route";
import { POST as requestReturn } from "@/app/api/inquiries/[code]/return/route";
import { POST as refundStandalonePayment } from "@/app/api/admin/payments/[id]/refund/route";
import { POST as submitTestLab } from "@/app/api/admin/orders/[id]/test-lab/route";
import { POST as shipCustomer } from "@/app/api/admin/orders/[id]/ship-customer/route";
import { GET as getCertificate } from "@/app/api/certificates/[code]/route";

describe("Audit critical fixes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsRateLimited.mockResolvedValue(false);
    mockPrisma.$transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg === "function") return arg(mockPrisma);
      if (Array.isArray(arg)) return Promise.all(arg);
      return arg;
    });
  });

  it("deliver route transitions SHIPPED_TO_CUSTOMER -> DELIVERED and blocks PAID", async () => {
    mockRequireRole.mockResolvedValue({ user: { userId: "adm-1", role: "ADMIN" } });
    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: "ord-1",
      orderNo: "SIP-1",
      inquiryId: "inq-1",
      status: "PAID",
      inquiry: { id: "inq-1", customerPhone: "05551112233" },
    });
    const badRes = await deliverOrder(new Request("http://localhost", { method: "POST" }), {
      params: Promise.resolve({ id: "ord-1" }),
    });
    expect(badRes.status).toBe(400);

    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: "ord-1",
      orderNo: "SIP-1",
      inquiryId: "inq-1",
      status: "SHIPPED_TO_CUSTOMER",
      inquiry: { id: "inq-1", customerPhone: "05551112233" },
    });
    mockPrisma.order.update.mockResolvedValue({ id: "ord-1", status: "DELIVERED" });
    mockPrisma.inquiry.update.mockResolvedValue({ id: "inq-1", status: "DELIVERED" });

    const okRes = await deliverOrder(new Request("http://localhost", { method: "POST" }), {
      params: Promise.resolve({ id: "ord-1" }),
    });
    expect(okRes.status).toBe(200);
    expect(mockPrisma.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "DELIVERED", returnDeadlineAt: expect.any(Date) }),
      })
    );
  });

  it("customer return route allows SHIPPED_TO_CUSTOMER as well as DELIVERED", async () => {
    mockPrisma.inquiry.findUnique.mockResolvedValue({
      id: "inq-1",
      code: "OBP-1",
      customerPhone: "05551112233",
      order: {
        id: "ord-1",
        orderNo: "SIP-1",
        status: "SHIPPED_TO_CUSTOMER",
        createdAt: new Date(),
        returnDeadlineAt: new Date(Date.now() + 86_400_000),
      },
    });
    mockPrisma.order.update.mockResolvedValue({});
    mockPrisma.inquiry.update.mockResolvedValue({});

    const res = await requestReturn(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ reason: "Uyumsuz", phone4: "2233" }),
      }),
      { params: Promise.resolve({ code: "OBP-1" }) }
    );
    expect(res.status).toBe(200);
  });

  it("standalone payment refund refunds DUPLICATE payment and blocks order-linked payment", async () => {
    mockRequireRole.mockResolvedValue({ user: { userId: "adm-1", role: "ADMIN" } });
    mockPrisma.payment.findUnique.mockResolvedValueOnce({
      id: "PAY-1",
      status: "SUCCESS",
      amount: 5000,
      provider: "mock",
      providerRef: "MOCK-1",
      inquiryId: "inq-1",
      inquiry: { code: "OBP-1", order: { id: "ord-1" } },
    });
    const linkedRes = await refundStandalonePayment(
      new Request("http://localhost", { method: "POST" }),
      { params: Promise.resolve({ id: "PAY-1" }) }
    );
    expect(linkedRes.status).toBe(400);

    mockPrisma.payment.findUnique.mockResolvedValueOnce({
      id: "PAY-2",
      status: "DUPLICATE",
      amount: 5000,
      provider: "mock",
      providerRef: "MOCK-2",
      inquiryId: "inq-1",
      inquiry: { code: "OBP-1", order: { id: "ord-1" } },
    });
    mockGetPaymentProviderFor.mockReturnValue({
      refund: vi.fn().mockResolvedValue({ status: "SUCCESS", refundRef: "RF-2" }),
    });
    mockPrisma.payment.update.mockResolvedValue({});

    const okRes = await refundStandalonePayment(
      new Request("http://localhost", { method: "POST" }),
      { params: Promise.resolve({ id: "PAY-2" }) }
    );
    expect(okRes.status).toBe(200);
    expect(mockPrisma.payment.update).toHaveBeenCalledWith({
      where: { id: "PAY-2" },
      data: { status: "REFUNDED" },
    });
  });

  it("test-lab rejects CANCELLED orders and writes DEDUCTION_DEFECT instead of deleting on PASS->FAIL", async () => {
    mockRequireRole.mockResolvedValue({ user: { userId: "tech-1", role: "TECHNICIAN" } });
    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: "ord-1",
      status: "CANCELLED",
      paymentStatus: "REFUNDED",
    });
    const cancelledRes = await submitTestLab(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({
          serialNo: "S1",
          hologramSealCode: "H1",
          physicalCheckOk: true,
          pinCheckOk: true,
          canObdCheckOk: true,
          result: "PASS",
        }),
      }),
      { params: Promise.resolve({ id: "ord-1" }) }
    );
    expect(cancelledRes.status).toBe(409);

    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: "ord-2",
      orderNo: "SIP-2",
      inquiryId: "inq-2",
      supplierId: "sup-1",
      purchasePrice: 3000,
      customerPrice: 4500,
      status: "TEST_PASSED",
      paymentStatus: "ESCROW_HELD",
      inquiry: { id: "inq-2", code: "OBP-2", partCode: "P1", category: "ECU", brand: "BMW" },
      supplier: { id: "sup-1", rating: 5.0 },
    });
    mockPrisma.testLabRecord.findUnique.mockResolvedValue({ result: "PASS", certificateCode: "CERT-ABC" });
    mockPrisma.supplierLedgerEntry.findFirst
      .mockResolvedValueOnce({ id: "led-earn", amount: 3000 })
      .mockResolvedValueOnce(null);
    mockPrisma.testLabRecord.upsert.mockResolvedValue({ id: "t-2" });
    mockPrisma.order.update.mockResolvedValue({});
    mockPrisma.inquiry.update.mockResolvedValue({});
    mockPrisma.supplierLedgerEntry.create.mockResolvedValue({});
    mockPrisma.supplierProfile.update.mockResolvedValue({});

    const failRes = await submitTestLab(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({
          serialNo: "S1",
          hologramSealCode: "H1",
          physicalCheckOk: false,
          pinCheckOk: false,
          canObdCheckOk: false,
          result: "FAIL",
        }),
      }),
      { params: Promise.resolve({ id: "ord-2" }) }
    );
    expect(failRes.status).toBe(200);
    expect(mockPrisma.supplierLedgerEntry.delete).not.toHaveBeenCalled();
    expect(mockPrisma.supplierLedgerEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: "DEDUCTION_DEFECT",
        amount: -3000,
      }),
    });
  });

  it("ship-customer blocks concurrent double click when atomic updateMany returns 0", async () => {
    mockRequireRole.mockResolvedValue({ user: { userId: "adm-1", role: "ADMIN" } });
    mockPrisma.order.findUnique.mockResolvedValue({
      id: "ord-1",
      orderNo: "SIP-1",
      status: "TEST_PASSED",
      paymentStatus: "ESCROW_HELD",
      deliveryAddress: "İstanbul",
      testLabRecord: { result: "PASS" },
      inquiry: { customerPhone: "0555", customerName: "Ali" },
    });
    const createShipment = vi.fn();
    mockGetCargoProvider.mockResolvedValue({ isSandbox: true, createShipment });
    mockPrisma.order.updateMany.mockResolvedValue({ count: 0 });

    const res = await shipCustomer(new Request("http://localhost", { method: "POST" }), {
      params: Promise.resolve({ id: "ord-1" }),
    });
    expect(res.status).toBe(409);
    expect(createShipment).not.toHaveBeenCalled();
  });

  it("certificates endpoint omits hologramSealCode and masks VIN and invoiceNo", async () => {
    mockPrisma.testLabRecord.findUnique.mockResolvedValue({
      serialNo: "SER-1",
      physicalCheckOk: true,
      pinCheckOk: true,
      canObdCheckOk: true,
      result: "PASS",
      testedAt: new Date("2026-12-01T10:00:00Z"),
      notes: null,
      certificateCode: "CERT-123456",
      order: {
        orderNo: "SIP-1",
        invoiceNo: "OBP2026000000123",
        returnDeadlineAt: null,
        inquiry: {
          partCode: "0281011222",
          brand: "VW",
          vin: "WVWZZZ1KZAW123456",
        },
      },
    });

    const res = await getCertificate(new Request("http://localhost/api/certificates/CERT-123456"), {
      params: Promise.resolve({ code: "CERT-123456" }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.certificate.hologramSealCode).toBeUndefined();
    expect(data.certificate.vin).toBe("WVW**********3456");
    expect(data.certificate.invoiceNo).toBe("****0123");
  });
});
