import crypto from "node:crypto";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const { mockPrisma, mockRequireRole } = vi.hoisted(() => {
  const mockPrisma = {
    payment: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      updateMany: vi.fn(),
      update: vi.fn(),
    },
    inquiry: {
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    order: {
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    paymentRefund: {
      create: vi.fn(),
      update: vi.fn(),
    },
    supplierLedgerEntry: { findFirst: vi.fn(), create: vi.fn() },
    supplierProfile: { update: vi.fn() },
    product: { findFirst: vi.fn(), updateMany: vi.fn() },
    systemSetting: { findUnique: vi.fn() },
    $transaction: vi.fn(),
  };
  return { mockPrisma, mockRequireRole: vi.fn() };
});

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/auth", () => ({ requireRole: mockRequireRole }));
vi.mock("@/lib/events", () => ({ publishChange: vi.fn() }));
vi.mock("@/lib/adapters/notifications", () => ({
  sendNotification: vi.fn().mockResolvedValue(undefined),
  notifyAsync: vi.fn(),
}));

import { iyziSignature } from "@/lib/adapters/payment";
import { POST as webhook } from "@/app/api/payments/webhook/route";
import { GET as cron } from "@/app/api/cron/expire-payments/route";
import { GET as getOffer } from "@/app/api/offers/[token]/route";
import { POST as payOffer } from "@/app/api/offers/[token]/pay/route";
import { POST as refund } from "@/app/api/admin/orders/[id]/refund/route";

const SECRET = "test-secret-key";
const hmacHex = (msg: string) => crypto.createHmac("sha256", SECRET).update(msg).digest("hex");

const details = {
  supplierId: "sup-1",
  purchasePrice: 500,
  deliveryAddress: "Atatürk Cad. No:1 Kadıköy İstanbul",
  invoiceType: "INDIVIDUAL",
  coreExchangeRequested: false,
  coreDepositAmount: 0,
  vinProgrammingRequested: false,
  vinProgrammingFee: 0,
};

const pendingPayment = (over: Record<string, unknown> = {}) => ({
  id: "PAY-1",
  token: "tok-1",
  inquiryId: "inq-1",
  amount: 1000,
  provider: "iyzico",
  providerRef: null,
  providerTxnId: null,
  status: "PENDING",
  detailsJson: details,
  expiresAt: null,
  createdAt: new Date(Date.now() - 60 * 60 * 1000),
  updatedAt: new Date(),
  ...over,
});

function iyziDetailResponse(paymentId: string, amount: number, token: string) {
  const data = {
    status: "success",
    paymentStatus: "SUCCESS",
    paymentId: "778899",
    currency: "TRY",
    basketId: paymentId,
    conversationId: paymentId,
    paidPrice: amount,
    price: amount,
    token,
    fraudStatus: 1,
    itemTransactions: [{ paymentTransactionId: "555" }],
  };
  return {
    ...data,
    signature: iyziSignature(SECRET, [
      data.paymentStatus,
      data.paymentId,
      data.currency,
      data.basketId,
      data.conversationId,
      data.paidPrice,
      data.price,
      data.token,
    ]),
  };
}

const fetchMock = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  process.env.IYZICO_API_KEY = "api-key";
  process.env.IYZICO_SECRET_KEY = SECRET;
  process.env.CRON_SECRET = "cron-secret";
  vi.stubGlobal("fetch", fetchMock);
  mockPrisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
    fn(mockPrisma)
  );
  mockPrisma.systemSetting.findUnique.mockResolvedValue(null);
  mockRequireRole.mockResolvedValue({ user: { userId: "admin-1", role: "ADMIN" } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.IYZICO_API_KEY;
  delete process.env.IYZICO_SECRET_KEY;
  delete process.env.CRON_SECRET;
});

function webhookReq(payload: Record<string, unknown>, signature?: string) {
  return new Request("http://localhost/api/payments/webhook", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(signature ? { "X-IYZ-SIGNATURE-V3": signature } : {}),
    },
    body: JSON.stringify(payload),
  });
}

const hppPayload = {
  iyziEventType: "CHECKOUT_FORM_AUTH",
  iyziEventTime: 1700000000000,
  iyziReferenceCode: "ref-1",
  iyziPaymentId: 778899,
  token: "tok-1",
  paymentConversationId: "PAY-1",
  status: "SUCCESS",
  merchantId: 1,
};
const hppSig = hmacHex("CHECKOUT_FORM_AUTH778899tok-1PAY-1SUCCESS");

describe("iyzico webhook", () => {
  it("rejects missing or wrong signature with 401", async () => {
    expect((await webhook(webhookReq(hppPayload))).status).toBe(401);
    expect((await webhook(webhookReq(hppPayload, "a".repeat(64)))).status).toBe(401);
    expect(mockPrisma.payment.findUnique).not.toHaveBeenCalled();
  });

  it("returns 503 when iyzico is not configured", async () => {
    delete process.env.IYZICO_API_KEY;
    expect((await webhook(webhookReq(hppPayload, hppSig))).status).toBe(503);
  });

  it("is a no-op for an already settled payment", async () => {
    mockPrisma.payment.findUnique.mockResolvedValue(pendingPayment({ status: "SUCCESS" }));
    const res = await webhook(webhookReq(hppPayload, hppSig));
    expect(res.status).toBe(200);
    expect((await res.json()).noop).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
  });

  it("verifies server-side via retrieve and completes the order", async () => {
    mockPrisma.payment.findUnique.mockResolvedValue(pendingPayment());
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(iyziDetailResponse("PAY-1", 1000, "tok-1")))
    );
    mockPrisma.payment.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.inquiry.findUniqueOrThrow.mockResolvedValue({
      id: "inq-1",
      code: "OBP-1",
      customerPhone: "05550000000",
      order: null,
    });
    mockPrisma.order.create.mockResolvedValue({ orderNo: "SIP-1" });

    const res = await webhook(webhookReq(hppPayload, hppSig));
    expect(res.status).toBe(200);
    expect((await res.json()).outcome).toBe("SUCCESS");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mockPrisma.payment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "PAY-1", status: "PENDING" },
        data: expect.objectContaining({
          status: "SUCCESS",
          providerRef: "IYZ-778899",
          providerTxnId: "555",
        }),
      })
    );
    expect(mockPrisma.order.create).toHaveBeenCalledTimes(1);
  });

  it("ignores body status and marks FAILED only if retrieve says so", async () => {
    mockPrisma.payment.findUnique.mockResolvedValue(pendingPayment());
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ status: "success", paymentStatus: "FAILURE" }))
    );
    mockPrisma.payment.updateMany.mockResolvedValue({ count: 1 });
    const res = await webhook(webhookReq(hppPayload, hppSig));
    expect((await res.json()).outcome).toBe("FAILED");
    expect(mockPrisma.payment.updateMany).toHaveBeenCalledWith({
      where: { id: "PAY-1", status: "PENDING" },
      data: { status: "FAILED" },
    });
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
  });

  it("returns 500 on transient provider errors so iyzico retries", async () => {
    mockPrisma.payment.findUnique.mockResolvedValue(pendingPayment());
    fetchMock.mockRejectedValue(new Error("timeout"));
    expect((await webhook(webhookReq(hppPayload, hppSig))).status).toBe(500);
  });
});

describe("cron expire-payments", () => {
  it("requires CRON_SECRET", async () => {
    const res = await cron(new Request("http://localhost/api/cron/expire-payments"));
    expect(res.status).toBe(401);
    const bad = await cron(
      new Request("http://localhost/api/cron/expire-payments", {
        headers: { Authorization: "Bearer nope" },
      })
    );
    expect(bad.status).toBe(401);
    delete process.env.CRON_SECRET;
    expect((await cron(new Request("http://localhost/x"))).status).toBe(503);
  });

  it("recovers paid sessions and expires stale unpaid ones", async () => {
    const paid = pendingPayment({ id: "PAY-1", token: "tok-1" });
    const stale = pendingPayment({
      id: "PAY-2",
      token: "tok-2",
      expiresAt: new Date(Date.now() - 1000),
    });
    const fresh = pendingPayment({
      id: "PAY-3",
      token: "tok-3",
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });
    mockPrisma.payment.findMany.mockResolvedValue([paid, stale, fresh]);
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      if (body.token === "tok-1") {
        return new Response(JSON.stringify(iyziDetailResponse("PAY-1", 1000, "tok-1")));
      }
      return new Response(JSON.stringify({ status: "failure", errorMessage: "not paid" }));
    });
    mockPrisma.payment.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.inquiry.findUniqueOrThrow.mockResolvedValue({
      id: "inq-1",
      code: "OBP-1",
      customerPhone: "05550000000",
      order: null,
    });
    mockPrisma.order.create.mockResolvedValue({ orderNo: "SIP-1" });

    const res = await cron(
      new Request("http://localhost/api/cron/expire-payments", {
        headers: { Authorization: "Bearer cron-secret" },
      })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ checked: 3, completed: 1, expired: 1, kept: 1, errors: 0 });
    expect(mockPrisma.payment.updateMany).toHaveBeenCalledWith({
      where: { id: "PAY-2", status: "PENDING" },
      data: { status: "EXPIRED" },
    });
    expect(mockPrisma.payment.updateMany).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "PAY-3", status: "PENDING" } })
    );
  });
});

describe("payment link expiry", () => {
  const ctx = { params: Promise.resolve({ token: "link-1" }) };
  const expiredInquiry = {
    id: "inq-1",
    code: "OBP-1",
    partCode: "X",
    vin: null,
    brand: null,
    category: "ECU",
    status: "OFFER_SENT",
    customerOfferPrice: 1000,
    paymentExpiresAt: new Date(Date.now() - 1000),
    createdAt: new Date(),
    selectedOffer: null,
    order: null,
  };

  it("GET /api/offers/[token] returns 410 when expired", async () => {
    mockPrisma.inquiry.findUnique.mockResolvedValue(expiredInquiry);
    const res = await getOffer(new Request("http://localhost/api/offers/link-1"), ctx);
    expect(res.status).toBe(410);
  });

  it("GET still shows a paid offer after expiry", async () => {
    mockPrisma.inquiry.findUnique.mockResolvedValue({
      ...expiredInquiry,
      order: { orderNo: "SIP-1", paymentStatus: "ESCROW_HELD", customerPrice: 1000 },
    });
    const res = await getOffer(new Request("http://localhost/api/offers/link-1"), ctx);
    expect(res.status).toBe(200);
  });

  it("stamps a default expiry on legacy links without one", async () => {
    mockPrisma.inquiry.findUnique.mockResolvedValue({ ...expiredInquiry, paymentExpiresAt: null });
    mockPrisma.inquiry.updateMany.mockResolvedValue({ count: 1 });
    const res = await getOffer(new Request("http://localhost/api/offers/link-1"), ctx);
    expect(res.status).toBe(200);
    expect(mockPrisma.inquiry.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "inq-1", paymentExpiresAt: null } })
    );
  });

  it("pay route returns 410 when expired", async () => {
    mockPrisma.inquiry.findUnique.mockResolvedValue(expiredInquiry);
    const res = await payOffer(
      new Request("http://localhost/api/offers/link-1/pay", {
        method: "POST",
        body: JSON.stringify({
          fullName: "Ali Veli",
          email: "ali@example.com",
          city: "İstanbul",
          deliveryAddress: "Atatürk Cad. No:1 Kadıköy",
          invoiceType: "INDIVIDUAL",
        }),
      }),
      ctx
    );
    expect(res.status).toBe(410);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("admin refund", () => {
  const ctx = { params: Promise.resolve({ id: "ord-1" }) };
  const order = {
    id: "ord-1",
    orderNo: "SIP-1",
    inquiryId: "inq-1",
    supplierId: "sup-1",
    customerPrice: 1000,
    purchasePrice: 500,
    refundedAmount: 0,
    paymentStatus: "ESCROW_HELD",
    paymentRef: "IYZ-778899",
    status: "PAID",
    inquiry: { customerPhone: "05550000000" },
  };
  const refundReq = (body?: unknown) =>
    new Request("http://localhost/api/admin/orders/ord-1/refund", {
      method: "POST",
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  beforeEach(() => {
    mockPrisma.order.findUnique.mockResolvedValue(order);
    mockPrisma.order.findUniqueOrThrow.mockResolvedValue(order);
    mockPrisma.payment.findFirst.mockResolvedValue(
      pendingPayment({ status: "SUCCESS", providerRef: "IYZ-778899", providerTxnId: "555" })
    );
    mockPrisma.paymentRefund.create.mockResolvedValue({ id: "rf-1" });
    mockPrisma.paymentRefund.update.mockResolvedValue({});
    mockPrisma.supplierLedgerEntry.findFirst
      .mockResolvedValueOnce({ id: "led-1", amount: 500 })
      .mockResolvedValueOnce(null);
  });

  it("calls iyzico refund API and closes the order on full refund", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ status: "success", conversationId: "rf-1", paymentTransactionId: "555" })
      )
    );
    mockPrisma.order.update.mockResolvedValue({ ...order, refundedAmount: 1000 });

    const res = await refund(refundReq(), ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, refundAmount: 1000, fullyRefunded: true, supplierDeduction: 500 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/payment/refund");
    expect(JSON.parse(String(init.body))).toMatchObject({
      paymentTransactionId: "555",
      price: 1000,
      conversationId: "rf-1",
    });
    expect(mockPrisma.order.update).toHaveBeenCalledWith({
      where: { id: "ord-1" },
      data: { paymentStatus: "REFUNDED", status: "CANCELLED" },
    });
    expect(mockPrisma.paymentRefund.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "SUCCESS", activeKey: null }),
      })
    );
  });

  it("supports partial refunds without closing the order", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ status: "success" })));
    mockPrisma.order.update.mockResolvedValue({ ...order, refundedAmount: 250 });
    const res = await refund(refundReq({ amount: 250 }), ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ refundAmount: 250, fullyRefunded: false, refundedTotal: 250 });
    expect(mockPrisma.order.update).toHaveBeenCalledTimes(1);
    expect(mockPrisma.order.update).toHaveBeenCalledWith({
      where: { id: "ord-1" },
      data: { refundedAmount: { increment: 250 } },
    });
    expect(mockPrisma.supplierLedgerEntry.create).not.toHaveBeenCalled();
  });

  it("rejects amounts above the refundable remainder", async () => {
    mockPrisma.order.findUniqueOrThrow.mockResolvedValue({ ...order, refundedAmount: 900 });
    const res = await refund(refundReq({ amount: 200 }), ctx);
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("blocks a concurrent second refund (unique activeKey)", async () => {
    mockPrisma.paymentRefund.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "test",
      })
    );
    const res = await refund(refundReq(), ctx);
    expect(res.status).toBe(409);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects an already refunded order", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({ ...order, paymentStatus: "REFUNDED" });
    expect((await refund(refundReq(), ctx)).status).toBe(409);
  });

  it("leaves the order untouched when iyzico rejects the refund", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ status: "failure", errorMessage: "Yetersiz bakiye" }))
    );
    const res = await refund(refundReq(), ctx);
    expect(res.status).toBe(502);
    expect(mockPrisma.order.update).not.toHaveBeenCalled();
    expect(mockPrisma.paymentRefund.update).toHaveBeenLastCalledWith({
      where: { id: "rf-1" },
      data: { status: "FAILED", activeKey: null, error: "Yetersiz bakiye" },
    });
  });

  it("keeps the lock when the refund outcome is unknown (timeout)", async () => {
    fetchMock.mockRejectedValue(new Error("timeout"));
    const res = await refund(refundReq(), ctx);
    expect(res.status).toBe(502);
    expect(mockPrisma.order.update).not.toHaveBeenCalled();
    const calls = mockPrisma.paymentRefund.update.mock.calls.map((c) => c[0].data);
    expect(calls.some((d) => d.activeKey === null)).toBe(false);
  });

  it("records mock-mode refunds without calling a provider", async () => {
    delete process.env.IYZICO_API_KEY;
    mockPrisma.payment.findFirst.mockResolvedValue(
      pendingPayment({ status: "SUCCESS", provider: "mock", providerRef: "MOCK-1" })
    );
    mockPrisma.order.findUnique.mockResolvedValue({ ...order, paymentRef: "MOCK-1" });
    mockPrisma.order.update.mockResolvedValue({ ...order, refundedAmount: 1000 });
    const res = await refund(refundReq(), ctx);
    expect(res.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
