import { NextResponse } from "next/server";
import { PaymentTxnStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  getIyzicoSecretKey,
  getPaymentProviderFor,
  verifyIyzicoWebhookSignature,
  type IyzicoWebhookPayload,
} from "@/lib/adapters/payment";
import { settlePendingPayment } from "@/lib/checkout";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

/**
 * iyzico webhook (merchant notification). Tarayıcı callback'e dönmeden kapansa da
 * ödeme burada sonuçlanır. Gövdedeki "status"a güvenilmez: imza (X-IYZ-SIGNATURE-V3)
 * doğrulandıktan sonra sonuç iyzico'dan sunucu tarafında (retrieve) tekrar sorgulanır.
 * Zaten SUCCESS/FAILED/... olan ödeme için no-op (idempotent).
 * 2xx dışı yanıtta iyzico bildirimi tekrar dener; bu yüzden yalnızca geçici
 * hatalarda 5xx dönülür.
 */
export async function POST(req: Request) {
  const secretKey = getIyzicoSecretKey();
  if (!secretKey) return json({ error: "iyzico yapılandırılmamış." }, 503);

  const raw = await req.text();
  let payload: IyzicoWebhookPayload;
  try {
    payload = JSON.parse(raw) as IyzicoWebhookPayload;
  } catch {
    return json({ error: "Geçersiz gövde." }, 400);
  }
  if (!payload || typeof payload !== "object") return json({ error: "Geçersiz gövde." }, 400);

  const signature = req.headers.get("x-iyz-signature-v3");
  if (!verifyIyzicoWebhookSignature(secretKey, payload, signature)) {
    console.warn("iyzico webhook signature mismatch", {
      eventType: payload.iyziEventType,
      conversationId: payload.paymentConversationId,
    });
    return json({ error: "İmza doğrulanamadı." }, 401);
  }

  const token = typeof payload.token === "string" ? payload.token : "";
  const conversationId =
    typeof payload.paymentConversationId === "string" ? payload.paymentConversationId : "";
  const payment = token
    ? await prisma.payment.findUnique({ where: { token } })
    : conversationId
      ? await prisma.payment.findUnique({ where: { id: conversationId } })
      : null;

  if (!payment || (conversationId && payment.id !== conversationId)) {
    // Bizde olmayan ödeme: tekrar denenmesin.
    return json({ ok: true, ignored: "unknown_payment" });
  }
  if (payment.provider !== "iyzico") return json({ ok: true, ignored: "provider" });
  if (payment.status !== PaymentTxnStatus.PENDING) {
    return json({ ok: true, status: payment.status, noop: true });
  }

  try {
    const provider = getPaymentProviderFor("iyzico");
    const outcome = await settlePendingPayment(payment, provider, { onFailure: "FAILED" });
    return json({ ok: true, outcome });
  } catch (err) {
    console.error("iyzico webhook processing failed", { paymentId: payment.id, err });
    return json({ error: "Geçici hata." }, 500);
  }
}
