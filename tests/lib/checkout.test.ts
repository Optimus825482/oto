import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => {
  const mockPrisma: Record<string, unknown> = {
    payment: { updateMany: vi.fn(), update: vi.fn() },
    inquiry: { findUniqueOrThrow: vi.fn(), update: vi.fn() },
    order: { create: vi.fn() },
    stockItem: { findFirst: vi.fn(), updateMany: vi.fn() },
    $transaction: vi.fn(),
  };
  return { mockPrisma };
});

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/events", () => ({ publishChange: vi.fn() }));
vi.mock("@/lib/adapters/notifications", () => ({
  sendNotification: vi.fn().mockResolvedValue(undefined),
  notifyAsync: vi.fn(),
}));

import { completePayment } from "@/lib/checkout";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = mockPrisma as any;

const details = {
  supplierId: "SUP-1",
  purchasePrice: 1000,
  deliveryAddress: "Test Mah. Test Sok. No:1 İstanbul",
  invoiceType: "INDIVIDUAL",
  coreExchangeRequested: false,
  coreDepositAmount: 0,
  vinProgrammingRequested: false,
  vinProgrammingFee: 0,
};

const makePayment = (over: Record<string, unknown> = {}) =>
  ({
    id: "PAY-1",
    inquiryId: "INQ-1",
    amount: 2000,
    status: "PENDING",
    detailsJson: details,
    ...over,
  }) as never;

const inquiry = { id: "INQ-1", code: "TK-1", customerPhone: "5551112233", normalizedPartCode: "ABC12345", order: null };

describe("completePayment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(db));
    db.payment.updateMany.mockResolvedValue({ count: 1 });
    db.inquiry.findUniqueOrThrow.mockResolvedValue(inquiry);
    db.order.create.mockResolvedValue({ orderNo: "SIP-123456" });
  });

  it("normal ödeme: sipariş oluşur, kâr hesaplanır", async () => {
    await completePayment(makePayment(), "IYZ-1");
    const data = db.order.create.mock.calls[0][0].data;
    expect(data.netProfit).toBe(650);
    expect(data.status).toBe("PAID");
    expect(db.inquiry.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: "PAID" } })
    );
    expect(db.stockItem.updateMany).not.toHaveBeenCalled();
  });

  it("aynı ödeme ikinci kez gelirse (claim 0) hiçbir şey yapmaz", async () => {
    db.payment.updateMany.mockResolvedValue({ count: 0 });
    await completePayment(makePayment(), "IYZ-1");
    expect(db.order.create).not.toHaveBeenCalled();
  });

  it("DUPLICATE: talebin siparişi varsa ödeme DUPLICATE işaretlenir", async () => {
    db.inquiry.findUniqueOrThrow.mockResolvedValue({ ...inquiry, order: { id: "O-1" } });
    vi.spyOn(console, "error").mockImplementation(() => {});
    await completePayment(makePayment(), "IYZ-2");
    expect(db.payment.update).toHaveBeenCalledWith({
      where: { id: "PAY-1" },
      data: { status: "DUPLICATE" },
    });
    expect(db.order.create).not.toHaveBeenCalled();
  });

  it("stok satışı: adet bir düşer", async () => {
    db.stockItem.findFirst.mockResolvedValue({ id: "S-1" });
    db.stockItem.updateMany.mockResolvedValue({ count: 1 });
    await completePayment(
      makePayment({ detailsJson: { ...details, supplierId: null } }),
      "IYZ-3"
    );
    expect(db.stockItem.updateMany).toHaveBeenCalledWith({
      where: { id: "S-1", quantity: { gt: 0 } },
      data: { quantity: { decrement: 1 } },
    });
  });

  it("stok tükendi: hata fırlatır", async () => {
    db.stockItem.findFirst.mockResolvedValue(null);
    await expect(
      completePayment(makePayment({ detailsJson: { ...details, supplierId: null } }), "IYZ-4")
    ).rejects.toThrow(/Stokta parça bulunamadı/);
  });

  it("stok eşzamanlı tükendi: hata fırlatır", async () => {
    db.stockItem.findFirst.mockResolvedValue({ id: "S-1" });
    db.stockItem.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      completePayment(makePayment({ detailsJson: { ...details, supplierId: null } }), "IYZ-5")
    ).rejects.toThrow(/eşzamanlı tükendi/);
  });

  it("kâr negatif: transaction açılmadan hata fırlatır", async () => {
    await expect(
      completePayment(makePayment({ amount: 1200 }), "IYZ-6")
    ).rejects.toThrow(/Kâr negatif/);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});
