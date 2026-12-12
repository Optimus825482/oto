import { NextResponse } from "next/server";
import { PartCategory, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

const VALID_CATEGORIES = new Set<string>(Object.values(PartCategory));

/** Marka listesi her istekte distinct tarama yapmasın (60 sn TTL). */
let brandsCache: { data: string[]; expiresAt: number } | null = null;

async function loadBrands(): Promise<string[]> {
  if (brandsCache && brandsCache.expiresAt > Date.now()) return brandsCache.data;
  const rows = await prisma.product.findMany({
    where: { isActive: true },
    distinct: ["brand"],
    select: { brand: true },
    orderBy: { brand: "asc" },
  });
  const data = rows.map((row) => row.brand);
  brandsCache = { data, expiresAt: Date.now() + 60_000 };
  return data;
}

/** Vitrin ürün kataloğu: yalnızca aktif ürünler, doğru toplam ile sayfalı. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const category = searchParams.get("category")?.trim().toUpperCase() || "";
  const brand = searchParams.get("brand")?.trim() || "";
  const featuredOnly = searchParams.get("featured") === "true";

  const page = Math.max(
    1,
    Number.parseInt(searchParams.get("page") ?? "", 10) || 1
  );
  const limit = Math.min(
    60,
    Math.max(1, Number.parseInt(searchParams.get("limit") ?? "", 10) || 12)
  );

  const where: Prisma.ProductWhereInput = { isActive: true };

  if (category && category !== "ALL" && VALID_CATEGORIES.has(category)) {
    where.category = category as PartCategory;
  }
  if (brand && brand.toUpperCase() !== "ALL") {
    where.brand = { equals: brand, mode: "insensitive" };
  }
  if (featuredOnly) where.isFeatured = true;

  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { oemCode: { contains: q, mode: "insensitive" } },
      { brand: { contains: q, mode: "insensitive" } },
      { model: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
    ];
  }

  const [items, total, brandRows] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.product.count({ where }),
    loadBrands(),
  ]);

  return NextResponse.json(
    {
    items: items.map((item) => {
      // Vitrinde fiyat gösterilmez: fiyat, müşterinin talebine özel olarak
      // tedarikçi ağından çıkarılır. Admin API'si fiyatı ayrıca döner.
      const { price: _price, comparePrice: _comparePrice, ...safe } = item;
      return { ...safe, inStock: item.stockQty > 0 };
    }),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    brands: brandRows,
    },
    // Vitrin sorgusu: 15 sn tarayıcı/CDN önbelleği (admin düzenlemesi sonrası
    // en geç 15 sn'de tazelenir).
    { headers: { "Cache-Control": "public, max-age=15, stale-while-revalidate=60" } }
  );
}
