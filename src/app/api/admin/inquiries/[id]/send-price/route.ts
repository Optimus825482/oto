import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { publishChange } from "@/lib/events";
import { sendNotification } from "@/lib/adapters/notifications";
import { formatTRY } from "@/types/domain";
import { getCompanyInfo } from "@/lib/company";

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

  await prisma.inquiry.update({
    where: { id },
    data: {
      customerOfferPrice: parsed.data.price,
      selectedOfferId: null,
      marginPercent: null,
      paymentToken: null,
      status: "OFFER_SENT",
    },
  });

  const { companyPhone } = await getCompanyInfo();
  const notification = await sendNotification({
    channel: "SMS",
    recipient: inquiry.customerPhone,
    template: "STOCK_QUOTE",
    message: `Sayın Müşterimiz, ${inquiry.code} numaralı talebinizdeki ${inquiry.partCode || "parça"} stoğumuzda mevcuttur. Fiyat: ${formatTRY(parsed.data.price)}. Sipariş için ${companyPhone}.`,
    relatedInquiryId: inquiry.id,
  });

  publishChange();
  return NextResponse.json({ smsStatus: notification.status });
}
