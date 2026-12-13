import crypto from "node:crypto";
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { maintenanceGuard } from "@/lib/maintenance";
import { getSystemSettings } from "@/lib/settings";
import { getPaymentProvider } from "@/lib/adapters/payment";
import { normalizeTrPhone } from "@/lib/adapters/sms";
import { findStockByCodes } from "@/lib/stock";
import { roundMoney } from "@/lib/money";
import type { CheckoutDetails } from "@/lib/checkout-details";
import {
  PAYMENT_SESSION_TTL_MS,
  SHIPPING_COST,
  ensurePaymentLinkExpiry,
  isPaymentLinkExpired,
} from "@/lib/checkout";

const payOfferSchema = z.object({
  fullName: z.string().trim().min(2, "Ad soyad alanı zorunludur."),
  email: z.string().trim().email("Geçerli bir e-posta adresi giriniz."),
  city: z.string().trim().min(2, "Şehir alanı zorunludur."),
  deliveryAddress: z
    .string()
    .trim()
    .min(10, "Teslimat adresi en az 10 karakter olmalıdır."),
  invoiceType: z.enum(["INDIVIDUAL", "CORPORATE"]),
  taxInfo: z.record(z.unknown()).optional(),
  coreExchangeRequested: z.boolean().optional().default(false),
  vinProgrammingRequested: z.boolean().optional().default(false),
});

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Ödemeyi başlatır; sipariş ancak /api/payments/callback doğrulamasından sonra oluşur. */
export async function POST(req: Request, context: { params: Promise<{ token: string }> }) {
  const blocked = await maintenanceGuard();
  if (blocked) return blocked;
  const { token } = await context.params;
  if (!token?.trim()) return fail("Teklif anahtarı geçersiz.", 400);

  const parsed = payOfferSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message || "Ödeme bilgileri geçersiz.", 400);
  }

  const inquiry = await prisma.inquiry.findUnique({
    where: { paymentToken: token.trim() },
    include: { order: true },
  });
  if (!inquiry) return fail("Teklif bulunamadı veya süresi dolmuş.", 404);
  if (inquiry.order) return fail("Bu teklif için ödeme zaten alınmıştır.", 409);
  const openPayment = await prisma.payment.findFirst?.({
    where: {
      inquiryId: inquiry.id,
      status: "PENDING",
      expiresAt: { gt: new Date() },
    },
    select: { id: true },
  });
  if (openPayment) {
    return fail(
      "Bu teklif için devam eden bir ödeme oturumu var. Lütfen mevcut ödeme sayfasını tamamlayın veya birkaç dakika sonra tekrar deneyin.",
      409
    );
  }
  if (!inquiry.paymentExpiresAt) {
    inquiry.paymentExpiresAt = await ensurePaymentLinkExpiry(inquiry);
  }
  if (isPaymentLinkExpired(inquiry)) {
    return fail("Bu ödeme linkinin süresi dolmuştur. Lütfen yeni teklif için bizimle iletişime geçin.", 410);
  }
  if (inquiry.customerOfferPrice == null) {
    return fail("Bu talep için onaylanmış bir müşteri teklifi bulunmuyor.", 400);
  }

  let supplierId: string | null = null;
  let purchasePrice = 0;
  if (inquiry.selectedOfferId) {
    const offer = await prisma.supplierOffer.findUnique({
      where: { id: inquiry.selectedOfferId },
    });
    if (!offer) return fail("Seçili tedarikçi teklifi bulunamadı.", 400);
    supplierId = offer.supplierId;
    purchasePrice = roundMoney(offer.purchasePrice);
  } else {
    const code = inquiry.normalizedPartCode ?? "";
    if (!(await findStockByCodes([code])).has(code)) {
      return fail("Bu parça şu an stokta görünmüyor. Lütfen bizi arayın.", 409);
    }
  }

  const settings = await getSystemSettings();
  const vin = settings.enableVinProgramming && parsed.data.vinProgrammingRequested;
  const core = settings.enableCoreExchange && parsed.data.coreExchangeRequested;
  const vinFee = vin
    ? (inquiry.vinProgrammingFee ?? settings.vinProgrammingFee)
    : 0;
  const coreDiscount = core
    ? (inquiry.coreExchangeDeposit ?? settings.coreDepositAmount)
    : 0;

  if (parsed.data.invoiceType === "CORPORATE") {
    const tax = (parsed.data.taxInfo ?? {}) as Record<string, unknown>;
    const companyTitle = typeof tax.companyTitle === "string" ? tax.companyTitle.trim() : "";
    const taxNumber = typeof tax.taxNumber === "string" ? tax.taxNumber.replace(/\D/g, "") : "";
    const taxOffice = typeof tax.taxOffice === "string" ? tax.taxOffice.trim() : "";
    if (companyTitle.length < 2) {
      return fail("Kurumsal fatura için şirket ünvanı zorunludur.", 400);
    }
    if (taxNumber.length !== 10 && taxNumber.length !== 11) {
      return fail("Kurumsal fatura için VKN (10 hane) veya TCKN (11 hane) zorunludur.", 400);
    }
    if (taxOffice.length < 2) {
      return fail("Kurumsal fatura için vergi dairesi zorunludur.", 400);
    }
  }

  const amount = roundMoney(inquiry.customerOfferPrice + vinFee - coreDiscount);
  if (amount <= 0) {
    return fail("Ödenecek tutar sıfırdan büyük olmalıdır. Lütfen bizimle iletişime geçin.", 400);
  }
  // Ödeme alınıp sipariş "kâr negatif" diye reddedilmesin: kontrol tahsilattan önce.
  if (roundMoney(amount - purchasePrice - SHIPPING_COST) < 0) {
    return fail(
      core
        ? "Eski beyin iadesi indirimi bu teklifte uygulanamıyor. Lütfen iade seçeneği olmadan devam edin veya bizimle iletişime geçin."
        : "Bu teklif şu an ödemeye uygun değil. Lütfen bizimle iletişime geçin.",
      400
    );
  }

  const addressWithCity = parsed.data.deliveryAddress
    .toLocaleLowerCase("tr-TR")
    .includes(parsed.data.city.toLocaleLowerCase("tr-TR"))
    ? parsed.data.deliveryAddress
    : `${parsed.data.deliveryAddress} (${parsed.data.city})`;

  const details: CheckoutDetails = {
    supplierId,
    purchasePrice,
    deliveryAddress: addressWithCity,
    invoiceType: parsed.data.invoiceType,
    taxInfo: parsed.data.taxInfo,
    coreExchangeRequested: core,
    coreDepositAmount: coreDiscount,
    vinProgrammingRequested: vin,
    vinProgrammingFee: vinFee,
  };

  await prisma.inquiry.update({
    where: { id: inquiry.id },
    data: {
      customerName: parsed.data.fullName,
      customerEmail: parsed.data.email,
    },
  });

  const provider = getPaymentProvider();
  const paymentId = `PAY-${crypto.randomBytes(8).toString("hex")}`;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const phone = normalizeTrPhone(inquiry.customerPhone);

  try {
    const session = await provider.initialize({
      paymentId,
      inquiryCode: inquiry.code,
      itemName: inquiry.partCode || inquiry.code,
      amount,
      buyer: {
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        phone: phone ? `+90${phone}` : inquiry.customerPhone,
        address: parsed.data.deliveryAddress,
        city: parsed.data.city,
        ip: req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "127.0.0.1",
      },
      callbackUrl: `${appUrl}/api/payments/callback`,
    });

    await prisma.payment.create({
      data: {
        id: paymentId,
        token: session.token,
        inquiryId: inquiry.id,
        amount,
        provider: provider.name,
        expiresAt: new Date(Date.now() + PAYMENT_SESSION_TTL_MS),
        detailsJson: details as unknown as Prisma.InputJsonValue,
      },
    });

    return NextResponse.json({ paymentUrl: session.paymentUrl }, { status: 201 });
  } catch (err) {
    console.error("Checkout initialize failed:", err);
    return fail("Ödeme sayfası açılamadı. Lütfen tekrar deneyin.", 502);
  }
}
