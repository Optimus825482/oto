import { publishChange } from "@/lib/events";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { saveImagesFromDataUrls } from "@/lib/images";

const createOfferSchema = z.object({
  inquiryId: z.string().trim().min(1, "Talep ID zorunludur."),
  purchasePrice: z
    .number({ invalid_type_error: "Alış fiyatı sayı olmalıdır." })
    .finite("Alış fiyatı geçerli bir sayı olmalıdır.")
    .positive("Alış fiyatı 0'dan büyük olmalıdır.")
    .max(10_000_000, "Alış fiyatı en fazla 10.000.000 olabilir."),
  shippingDays: z
    .number({ invalid_type_error: "Kargo süresi sayı olmalıdır." })
    .int()
    .min(1, "Kargo süresi en az 1 gün olmalıdır.")
    .max(14, "Kargo süresi en fazla 14 gün olabilir.")
    .default(1),
  conditionNote: z
    .string()
    .trim()
    .min(3, "Durum notu en az 3 karakter olmalıdır."),
  photoUrl: z.string().trim().optional(),
  photoDataUrls: z
    .array(z.string())
    .max(3, "En fazla 3 görsel yükleyebilirsiniz.")
    .optional(),
});

export async function POST(request: Request) {
  const auth = await requireRole(["SUPPLIER"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const supplierId = auth.user.supplierId;
  if (!supplierId) {
    return NextResponse.json(
      { error: "Tedarikçi profili bulunamadı." },
      { status: 403 }
    );
  }

  const profile = await prisma.supplierProfile.findUnique({
    where: { id: supplierId },
    select: { isApproved: true },
  });
  if (!profile || !profile.isApproved) {
    return NextResponse.json(
      { error: "Tedarikçi hesabınız onay bekliyor." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Geçersiz JSON gövdesi." },
      { status: 400 }
    );
  }

  const parsed = createOfferSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Geçersiz teklif verisi.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const {
    inquiryId,
    purchasePrice,
    shippingDays,
    conditionNote,
    photoUrl,
    photoDataUrls,
  } = parsed.data;

  const inquiry = await prisma.inquiry.findUnique({
    where: { id: inquiryId },
    select: { id: true, status: true },
  });

  if (!inquiry) {
    return NextResponse.json({ error: "Talep bulunamadı." }, { status: 404 });
  }

  if (
    inquiry.status !== "BROADCASTED" &&
    inquiry.status !== "QUOTES_RECEIVED"
  ) {
    return NextResponse.json(
      { error: "Bu talep artık teklif kabul etmemektedir." },
      { status: 400 }
    );
  }

  let savedPhotos: string[] = [];
  if (photoDataUrls && photoDataUrls.length > 0) {
    try {
      savedPhotos = await saveImagesFromDataUrls(photoDataUrls, "offer", 3);
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Görseller yüklenemedi. Lütfen farklı fotoğraflar deneyin.",
        },
        { status: 400 }
      );
    }
  }

  const offer = await prisma.supplierOffer.upsert({
    where: {
      inquiryId_supplierId: {
        inquiryId,
        supplierId,
      },
    },
    create: {
      inquiryId,
      supplierId,
      purchasePrice,
      shippingDays,
      conditionNote,
      photoUrl: savedPhotos[0] ?? photoUrl ?? null,
      photoUrls: savedPhotos,
    },
    update: {
      purchasePrice,
      shippingDays,
      conditionNote,
      // Yeni görsel yüklendiyse eskilerin yerine geçer; yüklenmediyse korunur.
      photoUrl: savedPhotos[0] ?? photoUrl ?? null,
      ...(savedPhotos.length > 0 ? { photoUrls: savedPhotos } : {}),
    },
  });

  if (inquiry.status === "BROADCASTED") {
    await prisma.inquiry.update({
      where: { id: inquiry.id },
      data: { status: "QUOTES_RECEIVED" },
    });
  }

  publishChange();
  return NextResponse.json({ offer }, { status: 201 });
}

/** Tedarikçinin verdiği teklifler: durumları (Kabul/Red/Beklemede) ve sipariş bilgisiyle. */
export async function GET(request: Request) {
  const auth = await requireRole(["SUPPLIER"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const supplierId = auth.user.supplierId;
  if (!supplierId) {
    return NextResponse.json(
      { error: "Tedarikçi profili bulunamadı." },
      { status: 403 }
    );
  }

  const profile = await prisma.supplierProfile.findUnique({
    where: { id: supplierId },
    select: { isApproved: true },
  });
  if (!profile || !profile.isApproved) {
    return NextResponse.json(
      { error: "Tedarikçi hesabınız onay bekliyor." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status")?.toUpperCase() || "";
  const page = Math.max(
    1,
    Number.parseInt(searchParams.get("page") ?? "", 10) || 1
  );
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(searchParams.get("limit") ?? "", 10) || 50)
  );

  const where: {
    supplierId: string;
    status?: "PENDING" | "ACCEPTED" | "REJECTED";
  } = { supplierId };
  if (status === "PENDING" || status === "ACCEPTED" || status === "REJECTED") {
    where.status = status;
  }

  const [offers, total] = await Promise.all([
    prisma.supplierOffer.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        status: true,
        purchasePrice: true,
        shippingDays: true,
        conditionNote: true,
        photoUrls: true,
        createdAt: true,
        inquiry: {
          select: {
            id: true,
            code: true,
            partCode: true,
            brand: true,
            category: true,
            vin: true,
            status: true,
            createdAt: true,
            order: {
              select: {
                id: true,
                orderNo: true,
                status: true,
                paymentStatus: true,
                purchasePrice: true,
                inboundCargoCode: true,
                inboundTrackingNo: true,
                createdAt: true,
              },
            },
          },
        },
      },
    }),
    prisma.supplierOffer.count({ where }),
  ]);

  return NextResponse.json({
    offers,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
}
