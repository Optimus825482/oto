import crypto from "node:crypto";
import { PaymentTxnStatus, type Payment, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { publishChange } from "@/lib/events";
import { generateCargoLabel } from "@/lib/adapters/cargo";
import { sendNotification } from "@/lib/adapters/notifications";
import { checkoutDetailsSchema } from "@/lib/checkout-details";
import { roundMoney } from "@/lib/money";

export type { CheckoutDetails } from "@/lib/checkout-details";

/**
 * Doğrulanmış ödemeyi siparişe çevirir; stok satışında adedi bir düşer.
 * Aynı ödeme iki kez gelirse ikinci çağrı hiçbir şey yapmaz.
 * Geçersiz veride sipariş oluşmaz: hata fırlatılır, transaction geri alınır.
 */
export async function completePayment(payment: Payment, paymentRef: string) {
  const parsedDetails = checkoutDetailsSchema.safeParse(payment.detailsJson);
  if (!parsedDetails.success) {
    console.error("Invalid checkout details", {
      paymentId: payment.id,
      issues: parsedDetails.error.issues,
    });
    throw new Error("Sipariş bilgileri geçersiz: ödeme siparişe çevrilemedi.");
  }
  const details = parsedDetails.data;
  const isStockSale = details.supplierId === null;
  const orderNo = `SIP-${crypto.randomInt(100000, 999999)}`;

  const customerPrice = roundMoney(payment.amount);
  const purchasePrice = roundMoney(details.purchasePrice);
  const shippingCost = roundMoney(350);
  const serviceFee = roundMoney(details.vinProgrammingFee);
  const discount = roundMoney(details.coreDepositAmount);
  const netProfit = roundMoney(customerPrice - purchasePrice - shippingCost);
  if (netProfit < 0) throw new Error("Kâr negatif: sipariş durduruldu");

  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.payment.updateMany({
      where: { id: payment.id, status: PaymentTxnStatus.PENDING },
      data: { status: PaymentTxnStatus.SUCCESS, providerRef: paymentRef },
    });
    if (claimed.count === 0) return null;

    const inquiry = await tx.inquiry.findUniqueOrThrow({
      where: { id: payment.inquiryId },
      include: { order: true },
    });
    if (inquiry.order) {
      // Aynı talep için ikinci tahsilat: elle iade gerekir.
      console.error("Duplicate payment, refund needed", { paymentRef });
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: PaymentTxnStatus.DUPLICATE },
      });
      return null;
    }

    const inbound = isStockSale ? null : generateCargoLabel("INBOUND_TO_HUB", orderNo);
    const order = await tx.order.create({
      data: {
        orderNo,
        inquiryId: inquiry.id,
        supplierId: details.supplierId,
        customerPrice,
        purchasePrice,
        shippingCost,
        netProfit,
        serviceFee,
        discount,
        paymentStatus: "ESCROW_HELD",
        paymentRef,
        inboundCargoCode: inbound?.cargoCode,
        inboundTrackingNo: inbound?.trackingNo,
        deliveryAddress: details.deliveryAddress,
        invoiceType: details.invoiceType,
        taxInfoJson: details.taxInfo as Prisma.InputJsonValue | undefined,
        coreExchangeRequested: details.coreExchangeRequested,
        coreDepositAmount: roundMoney(details.coreDepositAmount),
        vinProgrammingRequested: details.vinProgrammingRequested,
        vinProgrammingFee: roundMoney(details.vinProgrammingFee),
        status: "PAID",
      },
    });
    await tx.inquiry.update({
      where: { id: inquiry.id },
      data: { status: "PAID" },
    });

    if (isStockSale) {
      const normalizedPartCode = inquiry.normalizedPartCode?.trim();
      if (!normalizedPartCode) {
        throw new Error("Stok satışında parça kodu zorunlu");
      }
      const item = await tx.stockItem.findFirst({
        where: { normalizedCode: normalizedPartCode, quantity: { gt: 0 } },
        orderBy: { createdAt: "asc" },
      });
      if (!item) throw new Error("Stokta parça bulunamadı: sipariş durduruldu");
      const taken = await tx.stockItem.updateMany({
        where: { id: item.id, quantity: { gt: 0 } },
        data: { quantity: { decrement: 1 } },
      });
      if (taken.count === 0) {
        throw new Error("Stok eşzamanlı tükendi: sipariş durduruldu");
      }
    }

    return { order, inquiry };
  });

  if (!result) return;
  publishChange();
  try {
    await sendNotification({
      channel: "SMS",
      recipient: result.inquiry.customerPhone,
      template: "PAYMENT_CONFIRMED",
      message: `Sayın Müşterimiz, ${result.order.orderNo} numaralı siparişiniz için ödemeniz alınmıştır. Durumu ${result.inquiry.code} takip numarasıyla izleyebilirsiniz.`,
      relatedInquiryId: result.inquiry.id,
    });
  } catch (err) {
    console.error("Payment notification log failed:", err);
  }
}
