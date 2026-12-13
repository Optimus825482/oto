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
import { paymentLinkExpiresAt, isPaymentLinkExpired, SHIPPING_COST } from "@/lib/checkout";
import { recordAudit } from "@/lib/audit";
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

  const isExpiredOffer =
    inquiry.status === "OFFER_SENT" && isPaymentLinkExpired(inquiry);
  if (
    inquiry.status &&
    inquiry.status !== "BROADCASTED" &&
    inquiry.status !== "QUOTES_RECEIVED" &&
    !isExpiredOffer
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
  if (roundMoney(pricing.customerPrice - offer.purchasePrice - SHIPPING_COST) < 0) {
    return NextResponse.json(
      {
        error:
          "Kargo maliyeti düşüldüğünde net kâr negatif oluyor. Lütfen marjı artırın.",
      },
      { status: 400 }
    );
  }
  const paymentToken = crypto.randomBytes(16).toString("hex");
  const expiresAt = await paymentLinkExpiresAt();

  const updatedInquiry = await withTransaction(async (tx) => {
    const inquiryClient = tx.inquiry as unknown as {
      updateMany?: (args: unknown) => Promise<{ count: number }>;
    };
    if (typeof inquiryClient.updateMany === "function") {
      const locked = await inquiryClient.updateMany({
        where: { id, status: inquiry.status },
        data: {
          selectedOfferId: offer.id,
          marginPercent: pricing.marginPercent,
          customerOfferPrice: roundMoney(pricing.customerPrice),
          paymentToken,
          paymentExpiresAt: expiresAt,
          status: "OFFER_SENT",
        },
      });
      if (locked.count === 0) {
        throw new Error("INQUIRY_RACE_CONFLICT");
      }
    }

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
        paymentExpiresAt: expiresAt,
        status: "OFFER_SENT",
      },
    });
  }).catch((err: unknown) => {
    if (err instanceof Error && err.message === "INQUIRY_RACE_CONFLICT") {
      return null;
    }
    throw err;
  });

  if (!updatedInquiry) {
    return NextResponse.json(
      { error: "Bu talep için teklif seçimi başka bir operatör tarafından az önce yapıldı." },
      { status: 409 }
    );
  }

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

  notifyAsync({
    channel: "PANEL",
    recipient: offer.supplierId,
    template: "OFFER_ACCEPTED",
    message: `${inquiry.code} numaralı talep için verdiğiniz ${formatTRY(offer.purchasePrice)} tutarlı teklif seçildi. Müşteri ödemesi bekleniyor.`,
    relatedInquiryId: inquiry.id,
  });

  await recordAudit({
    actor: auth.user,
    action: "OFFER_SELECT",
    entity: "Inquiry",
    entityId: inquiry.id,
    after: {
      offerId: offer.id,
      supplierId: offer.supplierId,
      customerOfferPrice: pricing.customerPrice,
      marginPercent: pricing.marginPercent,
    },
    request: req,
  });

  publishChange();
  return NextResponse.json({
    inquiry: updatedInquiry,
    pricing,
    offerUrl,
    smsPreview,
  });
}
