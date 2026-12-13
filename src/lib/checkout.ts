import crypto from "node:crypto";
import {
  PaymentTxnStatus,
  Prisma,
  RefundStatus,
  type Payment,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { publishChange } from "@/lib/events";
import { notifyAsync, sendNotification } from "@/lib/adapters/notifications";
import {
  getPaymentProviderFor,
  type PaymentProvider,
} from "@/lib/adapters/payment";
import { checkoutDetailsSchema } from "@/lib/checkout-details";
import { roundMoney, toCents } from "@/lib/money";

export type { CheckoutDetails } from "@/lib/checkout-details";

/** Sipariş başına sabit kargo maliyeti (kâr hesabında düşülür). */
export const SHIPPING_COST = 350;

/** Ödeme alındı ama sipariş oluşturulamadı (kâr negatif, stok yok vb.): elle inceleme/iade gerekir. */
export class OrderCreationBlockedError extends Error {}

/**
 * Para çekildi ancak sipariş açılamadı: ödeme SUCCESS (tahsil edildi) olarak
 * işaretlenir, detailsJson'a inceleme notu düşülür ve operatöre PANEL uyarısı
 * gider. Böylece callback/webhook/cron aynı ödemeyi tekrar tekrar denemez,
 * admin iyzico referansıyla iade yapabilir.
 */
async function flagPaymentForReview(
  payment: Payment,
  paymentRef: string,
  providerTxnId: string | undefined,
  reason: string
) {
  const base =
    payment.detailsJson && typeof payment.detailsJson === "object" && !Array.isArray(payment.detailsJson)
      ? (payment.detailsJson as Prisma.JsonObject)
      : {};
  const flagged = await prisma.payment.updateMany({
    where: { id: payment.id, status: PaymentTxnStatus.PENDING },
    data: {
      status: PaymentTxnStatus.SUCCESS,
      providerRef: paymentRef,
      ...(providerTxnId ? { providerTxnId } : {}),
      detailsJson: {
        ...base,
        review: { required: true, reason, at: new Date().toISOString() },
      },
    },
  });
  if (flagged.count === 0) return;
  publishChange();
  try {
    notifyAsync({
      channel: "PANEL",
      recipient: "OPERATOR_HUB",
      template: "PAYMENT_NEEDS_REVIEW",
      message: `ÖDEME İNCELEME GEREKİYOR: ${payment.id} (${roundMoney(payment.amount).toLocaleString(
        "tr-TR"
      )} ₺, ref ${paymentRef}${providerTxnId ? `, txn ${providerTxnId}` : ""}) tahsil edildi ancak sipariş oluşturulamadı: ${reason}. Müşteriye iade gerekebilir.`,
      relatedInquiryId: payment.inquiryId,
    });
  } catch (err) {
    console.error("Payment review notification failed:", err);
  }
}

/**
 * Doğrulanmış ödemeyi siparişe çevirir; stok satışında adedi bir düşer.
 * Aynı ödeme iki kez gelirse ikinci çağrı hiçbir şey yapmaz.
 * Geçersiz veride sipariş oluşmaz: hata fırlatılır, transaction geri alınır.
 */
export async function completePayment(
  payment: Payment,
  paymentRef: string,
  providerTxnId?: string
) {
  try {
    await createOrderFromPayment(payment, paymentRef, providerTxnId);
  } catch (err) {
    if (err instanceof OrderCreationBlockedError) {
      console.error("Order blocked after payment, flagged for review", {
        paymentId: payment.id,
        reason: err.message,
      });
      await flagPaymentForReview(payment, paymentRef, providerTxnId, err.message).catch(
        (flagErr: unknown) => console.error("Payment review flag failed:", flagErr)
      );
    }
    throw err;
  }
}

async function createOrderFromPayment(
  payment: Payment,
  paymentRef: string,
  providerTxnId?: string
) {
  const parsedDetails = checkoutDetailsSchema.safeParse(payment.detailsJson);
  if (!parsedDetails.success) {
    console.error("Invalid checkout details", {
      paymentId: payment.id,
      issues: parsedDetails.error.issues,
    });
    throw new OrderCreationBlockedError("Sipariş bilgileri geçersiz: ödeme siparişe çevrilemedi.");
  }
  const details = parsedDetails.data;
  const isStockSale = details.supplierId === null;
  const orderNo = `SIP-${crypto.randomInt(100000, 999999)}`;

  const customerPrice = roundMoney(payment.amount);
  const purchasePrice = roundMoney(details.purchasePrice);
  const shippingCost = roundMoney(SHIPPING_COST);
  const serviceFee = roundMoney(details.vinProgrammingFee);
  const discount = roundMoney(details.coreDepositAmount);
  const netProfit = roundMoney(customerPrice - purchasePrice - shippingCost);
  if (netProfit < 0) throw new OrderCreationBlockedError("Kâr negatif: sipariş durduruldu");

  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.payment.updateMany({
      where: { id: payment.id, status: PaymentTxnStatus.PENDING },
      data: {
        status: PaymentTxnStatus.SUCCESS,
        providerRef: paymentRef,
        ...(providerTxnId ? { providerTxnId } : {}),
      },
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
      return { duplicate: true as const, inquiry, paymentId: payment.id, amount: payment.amount };
    }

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
        throw new OrderCreationBlockedError("Stok satışında parça kodu zorunlu");
      }
      const item = await tx.product.findFirst({
        where: { normalizedCode: normalizedPartCode, stockQty: { gt: 0 } },
        orderBy: { createdAt: "asc" },
      });
      if (!item) throw new OrderCreationBlockedError("Stokta parça bulunamadı: sipariş durduruldu");
      const taken = await tx.product.updateMany({
        where: { id: item.id, stockQty: { gt: 0 } },
        data: { stockQty: { decrement: 1 } },
      });
      if (taken.count === 0) {
        throw new OrderCreationBlockedError("Stok eşzamanlı tükendi: sipariş durduruldu");
      }
    }

    return { order, inquiry };
  });

  if (!result) return;
  if ("duplicate" in result) {
    publishChange();
    notifyAsync({
      channel: "PANEL",
      recipient: "ADMIN",
      template: "DUPLICATE_PAYMENT_ALERT",
      message: `DİKKAT: ${result.inquiry.code} talebi için çift tahsilat tespit edildi (Ödeme: ${result.paymentId}, Tutar: ${result.amount} ₺). Ödeme bazlı iade gereklidir.`,
      relatedInquiryId: result.inquiry.id,
    });
    return;
  }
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

/* ------------------------------------------------------------------ */
/* Ödeme linki süresi                                                  */
/* ------------------------------------------------------------------ */

export const DEFAULT_PAYMENT_LINK_TTL_HOURS = 48;
/** iyzico Checkout Form oturumu ~30 dk geçerlidir; sonrasında PENDING ödeme kapanır. */
export const PAYMENT_SESSION_TTL_MS = 30 * 60 * 1000;
/** Callback ile yarışmamak için cron bu süreden yeni PENDING ödemelere dokunmaz. */
export const PAYMENT_RECONCILE_GRACE_MS = 5 * 60 * 1000;

/** Yeni oluşturulan ödeme linkinin son kullanma zamanı (ayarlardan, varsayılan 48 saat). */
export async function paymentLinkExpiresAt(now = new Date()): Promise<Date> {
  let hours = DEFAULT_PAYMENT_LINK_TTL_HOURS;
  try {
    const row = await prisma.systemSetting.findUnique({
      where: { id: "default" },
      select: { paymentLinkTtlHours: true },
    });
    if (row && Number.isFinite(row.paymentLinkTtlHours) && row.paymentLinkTtlHours > 0) {
      hours = row.paymentLinkTtlHours;
    }
  } catch {
    // ayar okunamazsa varsayılan
  }
  return new Date(now.getTime() + hours * 60 * 60 * 1000);
}

/** Sipariş oluşmuş teklifler "süresi doldu" sayılmaz (sipariş durumu gösterilmeye devam eder). */
export function isPaymentLinkExpired(
  inquiry: { paymentExpiresAt: Date | null; order?: unknown },
  now = new Date()
): boolean {
  if (inquiry.order) return false;
  return !!inquiry.paymentExpiresAt && inquiry.paymentExpiresAt.getTime() <= now.getTime();
}

/* ------------------------------------------------------------------ */
/* Ödeme doğrulama (callback, webhook ve cron ortak akışı)             */
/* ------------------------------------------------------------------ */

export type SettleOutcome = "SUCCESS" | "FAILED" | "EXPIRED" | "REVIEW" | "PENDING" | "NOOP";

/**
 * PENDING ödemeyi sağlayıcıdan sunucu tarafında sorgular (retrieve) ve sonuca göre
 * siparişe çevirir veya kapatır. Tüm durum geçişleri `status: PENDING` koşuluyla
 * yapıldığından aynı ödeme için callback + webhook + cron eşzamanlı gelse bile
 * yalnızca biri etkili olur (idempotent).
 *
 * onFailure: sağlayıcı "başarısız" derse ödemenin alacağı durum ("KEEP" = dokunma).
 */
export async function settlePendingPayment(
  payment: Payment,
  provider: PaymentProvider,
  opts: { onFailure: "FAILED" | "EXPIRED" | "KEEP"; mockResult?: string }
): Promise<SettleOutcome> {
  if (payment.status !== PaymentTxnStatus.PENDING) return "NOOP";

  const result = await provider.retrieve(
    payment.token,
    { paymentId: payment.id, amount: payment.amount },
    opts.mockResult
  );

  if (result.status === "SUCCESS") {
    await completePayment(payment, result.paymentRef, result.providerTxnId);
    return "SUCCESS";
  }
  if (result.status === "REVIEW") return "REVIEW";
  if (opts.onFailure === "KEEP") return "PENDING";

  await prisma.payment.updateMany({
    where: { id: payment.id, status: PaymentTxnStatus.PENDING },
    data: { status: PaymentTxnStatus[opts.onFailure] },
  });
  return opts.onFailure;
}

/**
 * Cron: tarayıcı callback'ten önce kapandıysa PENDING kalan ödemeleri iyzico'dan
 * sorgulayıp toparlar; süresi geçmiş ve ödenmemiş olanları EXPIRED yapar.
 */
export async function reconcilePendingPayments(opts: { now?: Date; limit?: number } = {}) {
  const now = opts.now ?? new Date();
  const limit = opts.limit ?? 100;
  const pending = await prisma.payment.findMany({
    where: {
      status: PaymentTxnStatus.PENDING,
      createdAt: { lt: new Date(now.getTime() - PAYMENT_RECONCILE_GRACE_MS) },
    },
    orderBy: { createdAt: "asc" },
    take: limit,
  });

  const summary = { checked: pending.length, completed: 0, expired: 0, review: 0, kept: 0, errors: 0 };
  for (const payment of pending) {
    const expiresAt =
      payment.expiresAt ?? new Date(payment.createdAt.getTime() + PAYMENT_SESSION_TTL_MS);
    const expired = expiresAt.getTime() <= now.getTime();
    try {
      let provider: PaymentProvider | null = null;
      try {
        provider = getPaymentProviderFor(payment.provider);
      } catch {
        provider = null;
      }
      let outcome: SettleOutcome;
      if (!provider) {
        // Sağlayıcı artık yapılandırılmamış: doğrulanamaz; süresi geçince kapatılır.
        if (expired) {
          await prisma.payment.updateMany({
            where: { id: payment.id, status: PaymentTxnStatus.PENDING },
            data: { status: PaymentTxnStatus.EXPIRED },
          });
          outcome = "EXPIRED";
        } else {
          outcome = "PENDING";
        }
      } else {
        outcome = await settlePendingPayment(payment, provider, {
          onFailure: expired ? "EXPIRED" : "KEEP",
        });
      }
      if (outcome === "SUCCESS") summary.completed++;
      else if (outcome === "EXPIRED") summary.expired++;
      else if (outcome === "REVIEW") summary.review++;
      else summary.kept++;
    } catch (err) {
      summary.errors++;
      console.error("Payment reconcile failed", { paymentId: payment.id, err });
    }
  }
  return summary;
}

/* ------------------------------------------------------------------ */
/* İade                                                                */
/* ------------------------------------------------------------------ */

export type RefundOrderResult =
  | {
      ok: true;
      refundId: string;
      refundAmount: number;
      refundedTotal: number;
      fullyRefunded: boolean;
      supplierDeduction: number;
    }
  | { ok: false; status: number; error: string };

class RefundRejected extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const refundFail = (status: number, error: string): RefundOrderResult => ({
  ok: false,
  status,
  error,
});

/**
 * Siparişin (kısmi veya tam) iadesi.
 * 1) PaymentRefund PENDING kaydı açılır; activeKey=orderId unique olduğu için aynı
 *    siparişte ikinci eşzamanlı iade açılamaz (çift iade koruması). Kalan tutar
 *    kilit alındıktan sonra güncel veriden hesaplanır.
 * 2) Sağlayıcı iadesi çağrılır (mock: yalnızca kayıt).
 * 3) Başarılıysa sipariş/ledger tek transaction'da güncellenir. Başarısızsa sipariş
 *    hiç değişmez; sonuç belirsizse (zaman aşımı) kilit bırakılmaz, elle kontrol gerekir.
 */
export async function refundOrder(
  orderId: string,
  opts: {
    amount?: number;
    reason?: string;
    refundReasonType?: "DEFECT" | "WITHDRAWAL";
    actorId?: string;
    ip?: string;
  } = {}
): Promise<RefundOrderResult> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { inquiry: true },
  });
  if (!order) return refundFail(404, "Sipariş bulunamadı.");
  if (order.paymentStatus === "REFUNDED") {
    return refundFail(409, "Bu siparişin ödemesi zaten iade edilmiş.");
  }
  if (order.status === "CANCELLED") return refundFail(409, "Bu sipariş zaten iptal/iade edilmiş.");
  if (order.paymentStatus === "PENDING") {
    return refundFail(409, "Ödemesi alınmamış sipariş iade edilemez.");
  }

  const payment = await prisma.payment.findFirst({
    where: {
      inquiryId: order.inquiryId,
      status: PaymentTxnStatus.SUCCESS,
      ...(order.paymentRef ? { providerRef: order.paymentRef } : {}),
    },
    orderBy: { createdAt: "desc" },
  });

  let provider: PaymentProvider;
  try {
    // Ödeme kaydı yoksa (eski/elle girilmiş sipariş) yalnızca test modunda kayıt-only iade.
    provider = getPaymentProviderFor(payment?.provider ?? (order.paymentRef?.startsWith("IYZ-") ? "iyzico" : "mock"));
  } catch {
    return refundFail(503, "Ödeme sağlayıcısı yapılandırılmamış: iade yapılamıyor.");
  }
  if (provider.name === "iyzico" && (!payment || !payment.providerRef)) {
    return refundFail(409, "Bu sipariş için iyzico ödeme kaydı bulunamadı; iade elle yapılmalı.");
  }

  // 1) Kilit + tutar doğrulaması
  let refundId: string;
  let amount: number;
  try {
    const created = await prisma.$transaction(async (tx) => {
      const refund = await tx.paymentRefund.create({
        data: {
          orderId: order.id,
          paymentId: payment?.id ?? null,
          amount: 0,
          reason: opts.reason,
          createdById: opts.actorId,
          activeKey: order.id,
        },
      });
      const fresh = await tx.order.findUniqueOrThrow({ where: { id: order.id } });
      if (fresh.paymentStatus === "REFUNDED" || fresh.status === "CANCELLED") {
        throw new RefundRejected(409, "Bu siparişin ödemesi zaten iade edilmiş.");
      }
      const remainingCents = toCents(fresh.customerPrice) - toCents(fresh.refundedAmount ?? 0);
      const requested = opts.amount === undefined ? remainingCents / 100 : roundMoney(opts.amount);
      if (!Number.isFinite(requested) || toCents(requested) <= 0) {
        throw new RefundRejected(400, "İade tutarı sıfırdan büyük olmalıdır.");
      }
      if (toCents(requested) > remainingCents) {
        throw new RefundRejected(
          400,
          `İade tutarı kalan iade edilebilir tutarı (${(remainingCents / 100).toFixed(2)} ₺) aşıyor.`
        );
      }
      await tx.paymentRefund.update({ where: { id: refund.id }, data: { amount: requested } });
      return { id: refund.id, amount: requested };
    });
    refundId = created.id;
    amount = created.amount;
  } catch (err) {
    if (err instanceof RefundRejected) return refundFail(err.status, err.message);
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return refundFail(
        409,
        "Bu sipariş için devam eden bir iade işlemi var. Sonucunu kontrol edip tekrar deneyin."
      );
    }
    throw err;
  }

  // 2) Sağlayıcı iadesi
  const result = await provider
    .refund({
      refundId,
      paymentRef: payment?.providerRef ?? order.paymentRef ?? refundId,
      providerTxnId: payment?.providerTxnId,
      amount,
      ip: opts.ip || "127.0.0.1",
    })
    .catch((err: unknown) => ({
      status: "UNKNOWN" as const,
      reason: err instanceof Error ? err.message : "İade sonucu alınamadı.",
    }));

  if (result.status === "FAILURE") {
    await prisma.paymentRefund.update({
      where: { id: refundId },
      data: { status: RefundStatus.FAILED, activeKey: null, error: result.reason },
    });
    return refundFail(502, `İade sağlayıcı tarafından reddedildi: ${result.reason}`);
  }
  if (result.status !== "SUCCESS") {
    // UNKNOWN: kilit bırakılmaz: iade iyzico'da gerçekleşmiş olabilir, ikinci iade engellenir.
    await prisma.paymentRefund
      .update({ where: { id: refundId }, data: { error: result.reason } })
      .catch(() => undefined);
    return refundFail(
      502,
      `${result.reason} İşlem kilitlendi; iyzico panelinden kontrol edilmeden yeni iade yapılamaz.`
    );
  }

  // 3) Muhasebe kaydı
  const refundRef = result.refundRef;
  const fullyRefundedCents = toCents(order.customerPrice);
  let supplierDeduction = 0;
  try {
    const final = await prisma.$transaction(async (tx) => {
      await tx.paymentRefund.update({
        where: { id: refundId },
        data: { status: RefundStatus.SUCCESS, activeKey: null, providerRef: refundRef },
      });
      const updated = await tx.order.update({
        where: { id: order.id },
        data: { refundedAmount: { increment: amount } },
      });
      const full = toCents(updated.refundedAmount) >= fullyRefundedCents;
      if (full) {
        await tx.order.update({
          where: { id: order.id },
          data: { paymentStatus: "REFUNDED", status: "CANCELLED" },
        });
        await tx.inquiry.update({
          where: { id: order.inquiryId },
          data: { status: "CANCELLED" },
        });
        const isWithdrawal = opts.refundReasonType === "WITHDRAWAL";
        if (order.supplierId && !isWithdrawal) {
          // Yalnızca daha önce CREDIT_EARNED yazılmışsa ve en fazla o tutar kadar kesinti yapılır.
          const earned = await tx.supplierLedgerEntry.findFirst({
            where: { orderId: order.id, type: "CREDIT_EARNED" },
            select: { id: true, amount: true },
          });
          const deduction = earned
            ? Math.min(roundMoney(earned.amount), roundMoney(order.purchasePrice))
            : 0;
          if (deduction > 0) {
            // Aynı sipariş için ikinci kez düşüm yazılmasın.
            const existing = await tx.supplierLedgerEntry.findFirst({
              where: { orderId: order.id, type: "DEDUCTION_DEFECT" },
              select: { id: true },
            });
            if (!existing) {
              await tx.supplierLedgerEntry.create({
                data: {
                  supplierId: order.supplierId,
                  orderId: order.id,
                  type: "DEDUCTION_DEFECT",
                  amount: -deduction,
                  description: `İade — ${order.orderNo}`,
                  status: "SETTLED",
                },
              });
              await tx.supplierProfile.update({
                where: { id: order.supplierId },
                data: { balance: { decrement: deduction } },
              });
              supplierDeduction = deduction;
            }
          }
        }
      }
      return { refundedTotal: roundMoney(updated.refundedAmount), full };
    });

    publishChange();
    try {
      notifyAsync({
        channel: "SMS",
        recipient: order.inquiry.customerPhone,
        template: "REFUND_COMPLETED",
        message: `Sayın Müşterimiz, ${order.orderNo} numaralı siparişinizin ${
          final.full ? "" : "kısmi "
        }iadesi onaylandı. ${amount.toLocaleString(
          "tr-TR"
        )} ₺ tutarındaki ödemeniz 3-5 iş günü içinde kartınıza yansıyacaktır.`,
        relatedInquiryId: order.inquiryId,
      });
    } catch (err) {
      console.error("Refund notification failed:", err);
    }

    return {
      ok: true,
      refundId,
      refundAmount: amount,
      refundedTotal: final.refundedTotal,
      fullyRefunded: final.full,
      supplierDeduction,
    };
  } catch (err) {
    // Para iade edildi ama kayıt yazılamadı: kilit (PENDING + activeKey) bırakılmaz,
    // böylece ikinci iade yapılamaz; sağlayıcı referansı saklanır.
    console.error("Refund succeeded at provider but DB finalize failed", { refundId, err });
    await prisma.paymentRefund
      .update({
        where: { id: refundId },
        data: {
          providerRef: refundRef,
          error: "Sağlayıcıda iade başarılı, sipariş kaydı güncellenemedi.",
        },
      })
      .catch(() => undefined);
    return refundFail(
      500,
      "İade sağlayıcıda yapıldı ancak sipariş kaydı güncellenemedi. Lütfen teknik ekibe bildirin."
    );
  }
}

/**
 * Linki oluşturan rota paymentExpiresAt yazmadıysa (eski kayıtlar) ilk erişimde
 * şimdi + TTL olarak sabitler. Yeni linklerde oluşturma anında set edilmelidir.
 */
export async function ensurePaymentLinkExpiry(inquiry: {
  id: string;
  paymentExpiresAt: Date | null;
}): Promise<Date> {
  if (inquiry.paymentExpiresAt) return inquiry.paymentExpiresAt;
  const expiresAt = await paymentLinkExpiresAt();
  try {
    const stamped = await prisma.inquiry.updateMany({
      where: { id: inquiry.id, paymentExpiresAt: null },
      data: { paymentExpiresAt: expiresAt },
    });
    if (stamped.count > 0) return expiresAt;
    // Eşzamanlı başka bir istek önce yazdı: onun değerini kullan.
    const row = await prisma.inquiry.findUnique({
      where: { id: inquiry.id },
      select: { paymentExpiresAt: true },
    });
    return row?.paymentExpiresAt ?? expiresAt;
  } catch (err) {
    console.error("Payment link expiry stamp failed", { inquiryId: inquiry.id, err });
    return expiresAt;
  }
}
