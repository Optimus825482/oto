import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { publishChange } from "@/lib/events";
import { roundMoney } from "@/lib/money";
import { sendNotification } from "@/lib/adapters/notifications";
import { formatTRY } from "@/types/domain";
import { getCompanyInfo } from "@/lib/company";
import { findStockByCodes } from "@/lib/stock";
import { paymentLinkExpiresAt, isPaymentLinkExpired } from "@/lib/checkout";

const schema = z.object({
  price: z.coerce
    .number()
    .finite("Fiyat geçerli bir sayı olmalıdır.")
    .positive("Fiyat 0'dan büyük olmalıdır.")
    .max(10_000_000, "Fiyat en fazla 10.000.000 olabilir."),
});

/** Test mock'ları `$transaction` içermez; gerçek istemcide Serializable çalışır. */
async function withTransaction<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  const client = prisma as unknown as { $transaction?: unknown };
  if (typeof client.$transaction === "function") {
    return prisma.$transaction((tx) => fn(tx), {
      isolationLevel: "Serializable",
    });
  }
  return fn(prisma as unknown as Prisma.TransactionClient);
}

/** Kendi stoğumuzdan satış: tedarikçi teklifi olmadan fiyatı müşteriye SMS ile gönderir. */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const { id } = await context.params;
  const inquiry = await prisma.inquiry.findUnique({ where: { id }, include: { order: true } });
  if (!inquiry) return NextResponse.json({ error: "Talep bulunamadı." }, { status: 404 });
  if (inquiry.order) {
    return NextResponse.json({ error: "Bu talep siparişe dönüşmüş." }, { status: 409 });
  }

  const isExpiredOffer =
    inquiry.status === "OFFER_SENT" && isPaymentLinkExpired(inquiry);
  if (
    inquiry.status &&
    inquiry.status !== "NEW" &&
    inquiry.status !== "BROADCASTED" &&
    inquiry.status !== "QUOTES_RECEIVED" &&
    !isExpiredOffer
  ) {
    return NextResponse.json(
      {
        error:
          "Fiyat yalnızca yeni, yayınlanmış veya teklif alınmış durumdaki talepler için gönderilebilir.",
      },
      { status: 409 }
    );
  }

  const price = roundMoney(parsed.data.price);

  // Parça kodu stokla eşleşiyorsa online ödeme linki, eşleşmiyorsa telefonla sipariş.
  const code = inquiry.normalizedPartCode ?? "";
  const paymentToken = (await findStockByCodes([code])).has(code)
    ? crypto.randomBytes(16).toString("hex")
    : null;

  const paymentExpiresAt = paymentToken ? await paymentLinkExpiresAt() : null;
  await withTransaction((tx) =>
    tx.inquiry.update({
      where: { id },
      data: {
        customerOfferPrice: price,
        selectedOfferId: null,
        marginPercent: null,
        paymentToken,
        paymentExpiresAt,
        status: "OFFER_SENT",
      },
    })
  );

  const { companyPhone } = await getCompanyInfo();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const orderHint = paymentToken
    ? `Online ödeme: ${appUrl}/teklif/${paymentToken}`
    : `Sipariş için ${companyPhone}.`;
  const notification = await sendNotification({
    channel: "SMS",
    recipient: inquiry.customerPhone,
    template: "STOCK_QUOTE",
    message: `Sayın Müşterimiz, ${inquiry.code} numaralı talebinizdeki ${inquiry.partCode || "parça"} stoğumuzda mevcuttur. Fiyat: ${formatTRY(price)}. ${orderHint}`,
    relatedInquiryId: inquiry.id,
  });

  publishChange();
  return NextResponse.json({ smsStatus: notification.status });
}
