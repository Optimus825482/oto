import { publishChange } from "@/lib/events";
import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { roundMoney } from "@/lib/money";
import { calculateCustomerPrice } from "@/lib/pricing";
import { formatTRY } from "@/types/domain";
import { paymentLinkExpiresAt } from "@/lib/checkout";
import {
  buildCustomerQuoteSms,
  notifyAsync,
} from "@/lib/adapters/notifications";

const selectOfferSchema = z.object({
  offerId: z.string().min(1, "Teklif ID zorunludur."),
  marginPercent: z.coerce.number().min(5).max(80).default(22),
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

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }

  const parsed = selectOfferSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Geçersiz teklif seçimi verisi.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const inquiry = await prisma.inquiry.findUnique({
    where: { id },
    include: { order: true },
  });
  if (!inquiry) {
    return NextResponse.json({ error: "Talep bulunamadı." }, { status: 404 });
  }

  if (inquiry.order) {
    return NextResponse.json(
      { error: "Siparişe dönüşmüş talep için teklif seçilemez." },
      { status: 409 }
    );
  }

  if (
    inquiry.status &&
    inquiry.status !== "BROADCASTED" &&
    inquiry.status !== "QUOTES_RECEIVED"
  ) {
    return NextResponse.json(
      {
        error:
          "Teklif yalnızca yayınlanmış veya teklif alınmış durumdaki talepler için seçilebilir.",
      },
      { status: 409 }
    );
  }

  const offer = await prisma.supplierOffer.findFirst({
    where: { id: parsed.data.offerId, inquiryId: id },
  });
  if (!offer) {
    return NextResponse.json(
      { error: "Bu talebe ait tedarikçi teklifi bulunamadı." },
      { status: 404 }
    );
  }

  const pricing = calculateCustomerPrice(
    offer.purchasePrice,
    parsed.data.marginPercent
  );
  const paymentToken = crypto.randomBytes(16).toString("hex");

  const updatedInquiry = await withTransaction(async (tx) => {
    await tx.supplierOffer.update({
      where: { id: offer.id },
      data: { status: "ACCEPTED" },
    });

    await tx.supplierOffer.updateMany({
      where: {
        inquiryId: id,
        id: { not: offer.id },
      },
      data: { status: "REJECTED" },
    });

    return tx.inquiry.update({
      where: { id },
      data: {
        selectedOfferId: offer.id,
        marginPercent: pricing.marginPercent,
        customerOfferPrice: roundMoney(pricing.customerPrice),
        paymentToken,
        paymentExpiresAt: await paymentLinkExpiresAt(),
        status: "OFFER_SENT",
      },
    });
  });

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const offerUrl = `${baseUrl}/teklif/${paymentToken}`;

  const smsPreview = buildCustomerQuoteSms({
    partCode: inquiry.partCode || inquiry.code,
    customerPriceFormatted: formatTRY(pricing.customerPrice),
    offerUrl,
  });

  notifyAsync({
    channel: "SMS",
    recipient: inquiry.customerPhone,
    template: "CUSTOMER_QUOTE",
    message: smsPreview,
    relatedInquiryId: inquiry.id,
  });

  publishChange();
  return NextResponse.json({
    inquiry: updatedInquiry,
    pricing,
    offerUrl,
    smsPreview,
  });
}
