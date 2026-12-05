import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { publishChange } from "@/lib/events";
import { sendNotification } from "@/lib/adapters/notifications";
import { formatTRY } from "@/types/domain";
import { getCompanyInfo } from "@/lib/company";
import { findStockByCodes } from "@/lib/stock";

const schema = z.object({
  price: z.coerce.number().positive("Fiyat 0'dan büyük olmalıdır."),
});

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

  // Parça kodu stokla eşleşiyorsa online ödeme linki, eşleşmiyorsa telefonla sipariş.
  const code = inquiry.normalizedPartCode ?? "";
  const paymentToken = (await findStockByCodes([code])).has(code)
    ? crypto.randomBytes(16).toString("hex")
    : null;

  await prisma.inquiry.update({
    where: { id },
    data: {
      customerOfferPrice: parsed.data.price,
      selectedOfferId: null,
      marginPercent: null,
      paymentToken,
      status: "OFFER_SENT",
    },
  });

  const { companyPhone } = await getCompanyInfo();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const orderHint = paymentToken
    ? `Online ödeme: ${appUrl}/teklif/${paymentToken}`
    : `Sipariş için ${companyPhone}.`;
  const notification = await sendNotification({
    channel: "SMS",
    recipient: inquiry.customerPhone,
    template: "STOCK_QUOTE",
    message: `Sayın Müşterimiz, ${inquiry.code} numaralı talebinizdeki ${inquiry.partCode || "parça"} stoğumuzda mevcuttur. Fiyat: ${formatTRY(parsed.data.price)}. ${orderHint}`,
    relatedInquiryId: inquiry.id,
  });

  publishChange();
  return NextResponse.json({ smsStatus: notification.status });
}
