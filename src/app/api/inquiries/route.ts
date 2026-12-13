import { publishChange } from "@/lib/events";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { PartCategory, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { maintenanceGuard } from "@/lib/maintenance";
import { getSystemSettings } from "@/lib/settings";
import { decodeVin, normalizePartCode, type VinDecodeResult } from "@/lib/vin";
import { notifyAsync } from "@/lib/adapters/notifications";
import { saveImageFromDataUrl } from "@/lib/images";
import { getTrustedClientIp } from "@/lib/client-ip";
import {
  isRateLimited,
  registerRateLimitHit,
  resetRateLimit,
} from "@/lib/rate-limit";
import {
  PHONE_VERIFICATION_REQUIRED,
  hasRecentPhoneVerification,
  isInquiryOtpRequired,
  phoneLast4Matches,
} from "@/lib/phone-verification";
import { sessionOwnsInquiry } from "@/lib/customer-account";

const createInquirySchema = z.object({
  customerName: z.string().trim().optional(),
  customerPhone: z
    .string()
    .trim()
    .min(10, "Geçerli bir cep telefonu numarası giriniz (en az 10 karakter)."),
  customerEmail: z
    .string()
    .trim()
    .email("Geçerli bir e-posta adresi giriniz.")
    .optional()
    .or(z.literal("")),
  partCode: z.string().trim().optional(),
  vin: z.string().trim().optional(),
  category: z.nativeEnum(PartCategory).optional(),
  coreExchange: z.boolean().optional(),
  vinProgramming: z.boolean().optional(),
  brand: z.string().trim().optional(),
  note: z.string().trim().optional(),
  photoUrl: z.string().trim().optional(),
  photoDataUrl: z.string().optional(),
  /** /api/inquiries/verify/confirm yanıtındaki verificationId. */
  phoneVerificationId: z.string().trim().optional(),
});

/** Public görsel yüklemesi için IP başına limit (DB tabanlı). */
const UPLOAD_LIMIT = { max: 10, windowMs: 60 * 60 * 1000 };
/** Takipte telefon son 4 hane denemeleri: kod başına ve IP başına. */
const TRACK_CODE_LIMIT = { max: 5, windowMs: 15 * 60 * 1000 };
const TRACK_IP_LIMIT = { max: 20, windowMs: 60 * 60 * 1000 };
const CODE_RETRY_LIMIT = 5;

function generateInquiryCode(): string {
  const digits = crypto.randomInt(100000, 999999);
  return `OBP-${digits}`;
}

export async function POST(req: Request) {
  const blocked = await maintenanceGuard();
  if (blocked) return blocked;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Geçersiz istek gövdesi." },
      { status: 400 }
    );
  }

  const parsed = createInquirySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Talep bilgileri geçersiz." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const partCode = data.partCode || undefined;
  const rawVin = data.vin || undefined;

  const ipKey = `inquiry-ip:${getTrustedClientIp(req)}`;
  const phoneRateKey = `inquiry-phone:${data.customerPhone.replace(/\D/g, "").slice(-10)}`;
  const IP_CREATE_LIMIT = { max: 10, windowMs: 15 * 60 * 1000 };
  const PHONE_CREATE_LIMIT = { max: 5, windowMs: 30 * 60 * 1000 };
  if (
    (await isRateLimited(ipKey, IP_CREATE_LIMIT)) ||
    (await isRateLimited(phoneRateKey, PHONE_CREATE_LIMIT))
  ) {
    return NextResponse.json(
      { error: "Çok fazla talep oluşturuldu. Lütfen bir süre sonra tekrar deneyin." },
      { status: 429 }
    );
  }
  await registerRateLimitHit(ipKey, IP_CREATE_LIMIT);
  await registerRateLimitHit(phoneRateKey, PHONE_CREATE_LIMIT);

  if (!partCode && !rawVin) {
    return NextResponse.json(
      {
        error:
          "Parça kodu veya 17 haneli şase numarası (VIN) alanlarından en az biri zorunludur.",
      },
      { status: 400 }
    );
  }

  let decodedVin: VinDecodeResult | null = null;
  if (rawVin) {
    decodedVin = decodeVin(rawVin);
    if (!decodedVin.valid) {
      return NextResponse.json(
        {
          error: decodedVin.error || "Geçersiz şase numarası (VIN).",
          valid: false,
          vin: decodedVin.vin,
        },
        { status: 400 }
      );
    }
  }

  // SMS OTP: telefon son 30 dk içinde doğrulanmış olmalı.
  if (
    isInquiryOtpRequired() &&
    !(await hasRecentPhoneVerification(data.customerPhone, data.phoneVerificationId))
  ) {
    return NextResponse.json(
      {
        error: "Talep oluşturmak için telefon numaranızı SMS koduyla doğrulayınız.",
        code: PHONE_VERIFICATION_REQUIRED,
      },
      { status: 403 }
    );
  }

  const normalizedPartCode = partCode ? normalizePartCode(partCode) : null;
  const resolvedBrand = data.brand || decodedVin?.brand || null;

  // Hizmet fiyatları istemciden değil, sunucudaki güncel ayarlardan snapshot'lanır.
  const serviceSettings = await getSystemSettings();
  const coreExchangeRequested = Boolean(
    serviceSettings.enableCoreExchange && data.coreExchange
  );
  const vinProgrammingRequested = Boolean(
    serviceSettings.enableVinProgramming && data.vinProgramming
  );

  let savedPhotos: string[] = [];
  if (data.photoDataUrl) {
    const uploadKey = `inquiry-upload:${getTrustedClientIp(req)}`;
    if (await isRateLimited(uploadKey, UPLOAD_LIMIT)) {
      return NextResponse.json(
        { error: "Çok fazla görsel yüklemesi. Lütfen daha sonra tekrar deneyin." },
        { status: 429 }
      );
    }
    await registerRateLimitHit(uploadKey, UPLOAD_LIMIT);
    try {
      const url = await saveImageFromDataUrl(data.photoDataUrl, "inquiry");
      savedPhotos = [url];
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Görsel yüklenemedi. Lütfen farklı bir fotoğraf deneyin.",
        },
        { status: 400 }
      );
    }
  }

  // Takip kodu çakışırsa (unique) yeni kodla 5 kereye kadar tekrar denenir.
  const createWithCode = (code: string) =>
    prisma.inquiry.create({
      data: {
        code,
        customerName: data.customerName || null,
        customerPhone: data.customerPhone,
        customerEmail: data.customerEmail || null,
        partCode: partCode || null,
        normalizedPartCode,
        vin: decodedVin?.vin ?? null,
        coreExchange:
          data.coreExchange === undefined ? null : coreExchangeRequested,
        coreExchangeDeposit: coreExchangeRequested
          ? serviceSettings.coreDepositAmount
          : null,
        vinProgramming:
          data.vinProgramming === undefined ? null : vinProgrammingRequested,
        vinProgrammingFee: vinProgrammingRequested
          ? serviceSettings.vinProgrammingFee
          : null,
        decodedVehicleJson: decodedVin
          ? (decodedVin as unknown as Prisma.InputJsonValue)
          : undefined,
        category: data.category ?? PartCategory.ECU,
        brand: resolvedBrand,
        note: data.note || null,
        photoUrl: savedPhotos[0] ?? data.photoUrl ?? null,
        photoUrls: savedPhotos,
        status: "NEW",
      },
    });

  const createWithRetry = async () => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await createWithCode(generateInquiryCode());
      } catch (err) {
        const codeClash =
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002" &&
          String((err.meta as { target?: unknown } | undefined)?.target ?? "").includes("code");
        if (!codeClash || attempt >= CODE_RETRY_LIMIT) throw err;
      }
    }
  };
  const inquiry = await createWithRetry();

  try {
    notifyAsync({
      channel: "SMS",
      recipient: inquiry.customerPhone,
      template: "INQUIRY_CREATED",
      message: `Talebiniz alındı. Takip numaranız: ${inquiry.code}. Durum: ${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/takip/${inquiry.code}`,
      relatedInquiryId: inquiry.id,
    });
  } catch (err) {
    console.error("Inquiry notification log failed:", err);
  }

  publishChange();
  return NextResponse.json(
    {
      inquiry: {
        code: inquiry.code,
        status: inquiry.status,
        partCode: inquiry.partCode,
        vin: inquiry.vin,
        brand: inquiry.brand,
        category: inquiry.category,
        createdAt: inquiry.createdAt,
      },
    },
    { status: 201 }
  );
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawCode = searchParams.get("code")?.trim();
  const phone4 = searchParams.get("phone4")?.trim() || null;

  if (!rawCode) {
    return NextResponse.json(
      { error: "Takip kodu (code) parametresi zorunludur." },
      { status: 400 }
    );
  }

  const inquiry = await prisma.inquiry.findUnique({
    where: { code: rawCode.toUpperCase() },
    select: {
      code: true,
      status: true,
      partCode: true,
      vin: true,
      brand: true,
      category: true,
      customerOfferPrice: true,
      paymentToken: true,
      customerPhone: true,
      createdAt: true,
      updatedAt: true,
      selectedOffer: {
        select: { photoUrl: true, photoUrls: true },
      },
      order: {
        select: {
          orderNo: true,
          status: true,
          paymentStatus: true,
          outboundCargoCode: true,
          outboundTrackingNo: true,
          invoiceNo: true,
          returnDeadlineAt: true,
          testLabRecord: {
            select: {
              certificateCode: true,
              result: true,
              testedAt: true,
            },
          },
        },
      },
    },
  });

  if (!inquiry) {
    return NextResponse.json(
      { error: "Bu takip koduna ait talep bulunamadı." },
      { status: 404 }
    );
  }

  // Giriş yapmış ve telefonu doğrulanmış sahip, son 4 hane girmeden doğrulanmış sayılır.
  const ownerVerified = await sessionOwnsInquiry(inquiry.customerPhone);

  // phone4 yoksa yalnızca durum özeti; kişisel detay ve ödeme linki dönmez.
  if (!phone4 && !ownerVerified) {
    return NextResponse.json({
      inquiry: {
        code: inquiry.code,
        status: inquiry.status,
        category: inquiry.category,
        createdAt: inquiry.createdAt,
        updatedAt: inquiry.updatedAt,
        verified: false,
      },
    });
  }

  if (!ownerVerified) {
    const codeKey = `track-phone4:${inquiry.code}`;
    const ipKey = `track-phone4-ip:${getTrustedClientIp(req)}`;
    if (
      (await isRateLimited(codeKey, TRACK_CODE_LIMIT)) ||
      (await isRateLimited(ipKey, TRACK_IP_LIMIT))
    ) {
      return NextResponse.json(
        { error: "Çok fazla hatalı deneme. Lütfen 15 dakika sonra tekrar deneyin." },
        { status: 429 }
      );
    }
    // phone4 burada her zaman doludur: boşsa ve sahip değilse yukarıda dönülür.
    if (!phoneLast4Matches(inquiry.customerPhone, phone4!)) {
      await registerRateLimitHit(codeKey, TRACK_CODE_LIMIT);
      await registerRateLimitHit(ipKey, TRACK_IP_LIMIT);
      return NextResponse.json(
        { error: "Telefon numarasının son 4 hanesi eşleşmedi." },
        { status: 403 }
      );
    }
    await resetRateLimit(codeKey);
  }

  return NextResponse.json({
    inquiry: {
      verified: true,
      code: inquiry.code,
      status: inquiry.status,
      partCode: inquiry.partCode,
      vin: inquiry.vin,
      brand: inquiry.brand,
      category: inquiry.category,
      customerOfferPrice: inquiry.customerOfferPrice,
      paymentToken: inquiry.paymentToken,
      createdAt: inquiry.createdAt,
      updatedAt: inquiry.updatedAt,
      photos: inquiry.selectedOffer
        ? inquiry.selectedOffer.photoUrls.length > 0
          ? inquiry.selectedOffer.photoUrls
          : inquiry.selectedOffer.photoUrl
            ? [inquiry.selectedOffer.photoUrl]
            : []
        : [],
      order: inquiry.order
        ? {
            orderNo: inquiry.order.orderNo,
            status: inquiry.order.status,
            paymentStatus: inquiry.order.paymentStatus,
            outboundCargoCode: inquiry.order.outboundCargoCode,
            outboundTrackingNo: inquiry.order.outboundTrackingNo,
            invoiceNo: inquiry.order.invoiceNo,
            returnDeadlineAt: inquiry.order.returnDeadlineAt,
            certificateCode: inquiry.order.testLabRecord?.certificateCode ?? null,
            testResult: inquiry.order.testLabRecord?.result ?? null,
            testedAt: inquiry.order.testLabRecord?.testedAt ?? null,
          }
        : null,
    },
  });
}
