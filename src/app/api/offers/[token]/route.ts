import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSystemSettings } from "@/lib/settings";
import { ensurePaymentLinkExpiry, isPaymentLinkExpired } from "@/lib/checkout";

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token || !token.trim()) {
    return NextResponse.json(
      { error: "Teklif anahtarı geçersiz." },
      { status: 400 }
    );
  }

  const inquiry = await prisma.inquiry.findUnique({
    where: { paymentToken: token.trim() },
    select: {
      id: true,
      code: true,
      partCode: true,
      vin: true,
      brand: true,
      category: true,
      status: true,
      customerOfferPrice: true,
      paymentExpiresAt: true,
      createdAt: true,
      selectedOffer: {
        select: { photoUrl: true, photoUrls: true },
      },
      order: {
        select: {
          orderNo: true,
          paymentStatus: true,
          customerPrice: true,
        },
      },
    },
  });

  if (!inquiry) {
    return NextResponse.json(
      { error: "Teklif bulunamadı veya süresi dolmuş." },
      { status: 404 }
    );
  }

  if (!inquiry.order && !inquiry.paymentExpiresAt) {
    inquiry.paymentExpiresAt = await ensurePaymentLinkExpiry(inquiry);
  }
  if (isPaymentLinkExpired(inquiry)) {
    return NextResponse.json(
      {
        error:
          "Bu ödeme linkinin süresi dolmuştur. Güncel teklif için lütfen bizimle iletişime geçin.",
        expired: true,
      },
      { status: 410 }
    );
  }

  const settings = await getSystemSettings();

  return NextResponse.json({
    offer: {
      code: inquiry.code,
      partCode: inquiry.partCode,
      vin: inquiry.vin,
      brand: inquiry.brand,
      category: inquiry.category,
      status: inquiry.status,
      customerOfferPrice: inquiry.customerOfferPrice,
      createdAt: inquiry.createdAt,
      expiresAt: inquiry.paymentExpiresAt,
      photos: inquiry.selectedOffer
        ? inquiry.selectedOffer.photoUrls.length > 0
          ? inquiry.selectedOffer.photoUrls
          : inquiry.selectedOffer.photoUrl
            ? [inquiry.selectedOffer.photoUrl]
            : []
        : [],
      orderNo: inquiry.order?.orderNo ?? null,
      paymentStatus: inquiry.order?.paymentStatus ?? null,
      paidCustomerPrice: inquiry.order?.customerPrice ?? null,
    },
    settings,
  });
}
