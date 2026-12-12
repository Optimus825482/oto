import { NextResponse } from "next/server";
import { PartCategory, type Prisma } from "@prisma/client";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { invalidateCatalogStats, getCatalogStats } from "@/lib/catalog-stats";
import { normalizePartCode } from "@/lib/vin";
import { saveImageFromDataUrl } from "@/lib/images";

const VALID_CATEGORIES = new Set<string>(Object.values(PartCategory));

const createCatalogPartSchema = z.object({
  oemCode: z.string().min(1, "OEM kodu zorunludur."),
  hwCode: z.string().optional(),
  swCode: z.string().optional(),
  crossRefCodes: z.array(z.string()).default([]),
  category: z.nativeEnum(PartCategory).default(PartCategory.ECU),
  brand: z.string().min(1, "Marka zorunludur."),
  model: z.string().min(1, "Model zorunludur."),
  yearRange: z.string().optional(),
  engineCode: z.string().optional(),
  manufacturer: z.string().min(1, "Üretici zorunludur."),
  condition: z.string().optional(),
  imageUrl: z.string().optional(),
  imageDataUrl: z.string().optional(),
  referencePrice: z.coerce.number().positive().optional(),
  isFeatured: z.boolean().optional(),
});

export async function GET(req: Request) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);

  const q = searchParams.get("q")?.trim() || "";
  const brand = searchParams.get("brand")?.trim() || "";
  const category = searchParams.get("category")?.trim().toUpperCase() || "";
  const manufacturer = searchParams.get("manufacturer")?.trim() || "";
  const featured = searchParams.get("featured")?.trim().toLowerCase() || "";

  const rawPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;

  const rawLimit = Number.parseInt(searchParams.get("limit") || "25", 10);
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(rawLimit, 1000)
      : 25;
  const skip = (page - 1) * limit;

  const where: Prisma.CatalogPartWhereInput = {};

  if (brand && brand.toUpperCase() !== "ALL") {
    where.brand = { equals: brand, mode: "insensitive" };
  }

  if (category && category !== "ALL" && VALID_CATEGORIES.has(category)) {
    where.category = category as PartCategory;
  }

  if (manufacturer && manufacturer.toUpperCase() !== "ALL") {
    where.manufacturer = { contains: manufacturer, mode: "insensitive" };
  }

  if (featured === "true") {
    where.isFeatured = true;
  }

  if (q) {
    const normalizedQ = normalizePartCode(q);
    const orConditions: Prisma.CatalogPartWhereInput[] = [
      { oemCode: { contains: q, mode: "insensitive" } },
      { hwCode: { contains: q, mode: "insensitive" } },
      { swCode: { contains: q, mode: "insensitive" } },
      { brand: { contains: q, mode: "insensitive" } },
      { model: { contains: q, mode: "insensitive" } },
      { engineCode: { contains: q, mode: "insensitive" } },
      { manufacturer: { contains: q, mode: "insensitive" } },
    ];

    if (normalizedQ && normalizedQ !== q) {
      orConditions.push(
        { normalizedCode: { contains: normalizedQ, mode: "insensitive" } },
        { crossRefCodes: { has: normalizedQ } }
      );
    }

    where.OR = orConditions;
  }

  const [items, total, stats] = await Promise.all([
    prisma.catalogPart.findMany({
      where,
      orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
      skip,
      take: limit,
    }),
    prisma.catalogPart.count({ where }),
    // Özet sayaçlar 15 sn önbelleklenir (her aramada 6 toplu sorgu çalışmasın).
    getCatalogStats(),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return NextResponse.json({
    items,
    parts: items,
    total,
    page,
    limit,
    totalPages,
    stats: {
      totalAll: stats.totalAll,
      featuredCount: stats.featuredCount,
      brandCount: stats.brands.length,
      manufacturerCount: stats.manufacturers.length,
      brands: stats.brands,
      manufacturers: stats.manufacturers,
      categoryCounts: stats.categoryCounts,
    },
  });
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }

  const parsed = createCatalogPartSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Geçersiz katalog parçası verisi.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const normalizedCrossRefs = Array.from(
    new Set(
      parsed.data.crossRefCodes
        .map((c) => normalizePartCode(c))
        .filter((c) => c.length > 0)
    )
  );

  let imageUrl: string | undefined = parsed.data.imageUrl;
  if (parsed.data.imageDataUrl) {
    try {
      imageUrl = await saveImageFromDataUrl(parsed.data.imageDataUrl, "catalog");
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

  const part = await prisma.catalogPart.create({
    data: {
      oemCode: parsed.data.oemCode,
      normalizedCode: normalizePartCode(parsed.data.oemCode),
      hwCode: parsed.data.hwCode,
      swCode: parsed.data.swCode,
      crossRefCodes: normalizedCrossRefs,
      category: parsed.data.category,
      brand: parsed.data.brand,
      model: parsed.data.model,
      yearRange: parsed.data.yearRange,
      engineCode: parsed.data.engineCode,
      manufacturer: parsed.data.manufacturer,
      ...(parsed.data.condition ? { condition: parsed.data.condition } : {}),
      imageUrl,
      referencePrice: parsed.data.referencePrice,
      isFeatured: parsed.data.isFeatured ?? false,
    },
  });

  invalidateCatalogStats();
  return NextResponse.json({ part }, { status: 201 });
}
