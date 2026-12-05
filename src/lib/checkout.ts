import crypto from "node:crypto";
import type { Payment, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { publishChange } from "@/lib/events";
import { generateCargoLabel } from "@/lib/adapters/cargo";
import { sendNotification } from "@/lib/adapters/notifications";

/** Ödeme başlatılırken sabitlenen sipariş bilgileri. */
export interface CheckoutDetails {
  supplierId: string | null; // null = kendi stoğumuzdan satış
  purchasePrice: number;
  deliveryAddress: string;
  invoiceType: "INDIVIDUAL" | "CORPORATE";
  taxInfo?: Record<string, unknown>;
  coreExchangeRequested: boolean;
  coreDepositAmount: number;
  vinProgrammingRequested: boolean;
  vinProgrammingFee: number;
}

/**
 * Doğrulanmış ödemeyi siparişe çevirir; stok satışında adedi bir düşer.
 * Aynı ödeme iki kez gelirse ikinci çağrı hiçbir şey yapmaz.
 */
export async function completePayment(payment: Payment, paymentRef: string) {
  const details = payment.detailsJson as unknown as CheckoutDetails;
  const isStockSale = details.supplierId === null;
  const orderNo = `SIP-${crypto.randomInt(100000, 999999)}`;
  const shippingCost = 350;

  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.payment.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: { status: "SUCCESS", providerRef: paymentRef },
    });
    if (claimed.count === 0) return null;

    const inquiry = await tx.inquiry.findUniqueOrThrow({
      where: { id: payment.inquiryId },
      include: { order: true },
    });
    if (inquiry.order) {
      // Aynı talep için ikinci tahsilat: elle iade gerekir.
      console.error("Duplicate payment, refund needed", { paymentRef });
      await tx.payment.update({ where: { id: payment.id }, data: { status: "DUPLICATE" } });
      return null;
    }

    const inbound = isStockSale ? null : generateCargoLabel("INBOUND_TO_HUB", orderNo);
    const order = await tx.order.create({
      data: {
        orderNo,
        inquiryId: inquiry.id,
        supplierId: details.supplierId,
        customerPrice: payment.amount,
        purchasePrice: details.purchasePrice,
        shippingCost,
        netProfit: payment.amount - details.purchasePrice - shippingCost,
        paymentStatus: "ESCROW_HELD",
        paymentRef,
        inboundCargoCode: inbound?.cargoCode,
        inboundTrackingNo: inbound?.trackingNo,
        deliveryAddress: details.deliveryAddress,
        invoiceType: details.invoiceType,
        taxInfoJson: details.taxInfo as Prisma.InputJsonValue | undefined,
        coreExchangeRequested: details.coreExchangeRequested,
        coreDepositAmount: details.coreDepositAmount,
        vinProgrammingRequested: details.vinProgrammingRequested,
        vinProgrammingFee: details.vinProgrammingFee,
        status: "PAID",
      },
    });
    await tx.inquiry.update({ where: { id: inquiry.id }, data: { status: "PAID" } });

    if (isStockSale) {
      const item = await tx.stockItem.findFirst({
        where: { normalizedCode: inquiry.normalizedPartCode ?? "", quantity: { gt: 0 } },
        orderBy: { createdAt: "asc" },
      });
      const taken = item
        ? await tx.stockItem.updateMany({
            where: { id: item.id, quantity: { gt: 0 } },
            data: { quantity: { decrement: 1 } },
          })
        : null;
      if (!taken?.count) {
        console.error("Paid stock sale without remaining stock", { orderNo });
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
