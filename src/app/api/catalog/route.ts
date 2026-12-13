import { NextResponse } from "next/server";
import { PartCategory, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { normalizePartCode } from "@/lib/vin";
import { searchExternalParts } from "@/lib/adapters/oem-search";

const VALID_CATEGORIES = new Set<string>(Object.values(PartCategory));

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const category = searchParams.get("category")?.trim().toUpperCase() || "";
  const brand = searchParams.get("brand")?.trim() || "";
  const page = Math.max(
    1,
    Number.parseInt(searchParams.get("page") ?? "", 10) || 1
  );
  const limit = Math.min(
    200,
    Math.max(1, Number.parseInt(searchParams.get("limit") ?? "", 10) || 100)
  );

  const where: Prisma.CatalogPartWhereInput = {};

  if (category && category !== "ALL" && VALID_CATEGORIES.has(category)) {
    where.category = category as PartCategory;
  }

  if (brand && brand.toUpperCase() !== "ALL") {
    where.brand = { contains: brand, mode: "insensitive" };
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

    if (normalizedQ) {
      orConditions.push(
        { normalizedCode: { contains: normalizedQ, mode: "insensitive" } },
        { hwCode: { contains: normalizedQ, mode: "insensitive" } },
        { swCode: { contains: normalizedQ, mode: "insensitive" } },
        { crossRefCodes: { has: normalizedQ } }
      );
    }

    where.OR = orConditions;
  }

  // Harici sağlayıcı (ayarlıysa) önceliklidir; sonuç yoksa/erişilemezse yerel katalog.
  if (q && page === 1 && !category && !brand) {
    const external = await searchExternalParts(q);
    if (external) {
      const items = external.slice(0, limit).map((p, i) => ({
        id: `ext-${i}-${normalizePartCode(p.oemCode)}`,
        oemCode: p.oemCode,
        normalizedCode: normalizePartCode(p.oemCode),
        name: p.name ?? null,
        brand: p.brand ?? "",
        model: p.model ?? "",
        yearRange: p.yearRange ?? null,
        crossRefCodes: p.crossRefCodes ?? [],
        imageUrl: p.imageUrl ?? null,
        source: "external" as const,
      }));
      return NextResponse.json(
        { items, total: items.length, page: 1, limit, totalPages: 1, source: "external" },
        { headers: { "Cache-Control": "public, max-age=15, stale-while-revalidate=60" } }
      );
    }
  }

  const [items, total] = await Promise.all([
    prisma.catalogPart.findMany({
      where,
      omit: { referencePrice: true }, // sitede fiyat gösterilmez
      orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.catalogPart.count({ where }),
  ]);

  return NextResponse.json(
    {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    { headers: { "Cache-Control": "public, max-age=15, stale-while-revalidate=60" } }
  );
}
