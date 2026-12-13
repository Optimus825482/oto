import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { publishChange } from "@/lib/events";
import { getPaymentProviderFor } from "@/lib/adapters/payment";
import { notifyAsync } from "@/lib/adapters/notifications";
import { getTrustedClientIp } from "@/lib/client-ip";

/**
 * Sipariş oluşmamış (DUPLICATE veya siparişsiz SUCCESS) ödemelerin
 * ödeme sağlayıcısı üzerinden iadesi.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const payment = await prisma.payment.findUnique({
    where: { id },
    include: { inquiry: { include: { order: true } } },
  });

  if (!payment) {
    return NextResponse.json({ error: "Ödeme kaydı bulunamadı." }, { status: 404 });
  }
  if (payment.status === "REFUNDED") {
    return NextResponse.json(
      { error: "Bu ödeme zaten iade edilmiş." },
      { status: 409 }
    );
  }
  const canRefundStandalone =
    payment.status === "DUPLICATE" ||
    (payment.status === "SUCCESS" && !payment.inquiry.order);
  if (!canRefundStandalone) {
    if (payment.inquiry.order && payment.status === "SUCCESS") {
      return NextResponse.json(
        { error: "Siparişe bağlı ödemeler sipariş iade ekranından iade edilmelidir." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Bu durumdaki ödeme iade edilemez." },
      { status: 409 }
    );
  }
  if (!payment.providerRef) {
    return NextResponse.json(
      { error: "Ödeme sağlayıcı referansı eksik, iade başlatılamaz." },
      { status: 409 }
    );
  }

  const provider = getPaymentProviderFor(payment.provider);
  const refundId = `PRF-${crypto.randomBytes(6).toString("hex")}`;
  const result = await provider
    .refund({
      refundId,
      paymentRef: payment.providerRef,
      providerTxnId: payment.providerTxnId,
      amount: payment.amount,
      ip: getTrustedClientIp(req),
    })
    .catch((err) => ({
      status: "UNKNOWN" as const,
      reason: err instanceof Error ? err.message : "İade sonucu alınamadı.",
    }));

  if (result.status !== "SUCCESS") {
    return NextResponse.json(
      { error: `İade sağlayıcı tarafından tamamlanamadı: ${result.reason}` },
      { status: 502 }
    );
  }

  await prisma.payment.update({
    where: { id: payment.id },
    data: { status: "REFUNDED" },
  });

  publishChange();
  notifyAsync({
    channel: "PANEL",
    recipient: "ADMIN",
    template: "STANDALONE_PAYMENT_REFUNDED",
    message: `${payment.inquiry.code} talebine ait ${payment.id} ödemesi (${payment.amount} ₺) iade edildi. Ref: ${result.refundRef}`,
    relatedInquiryId: payment.inquiryId,
  });

  return NextResponse.json({
    ok: true,
    paymentId: payment.id,
    refundRef: result.refundRef,
  });
}
