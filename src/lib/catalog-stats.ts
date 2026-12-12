import { prisma } from "@/lib/db";

/**
 * Parça Arşivi'nin özet sayaçları. 9.981+ kayıtta her aramada 6 ayrı
 * toplu sorgu çalıştırmak yerine 15 saniyelik bellek içi önbellek.
 * Yazma işlemleri `invalidateCatalogStats()` çağırarak tazeler.
 */
export interface CatalogStats {
  totalAll: number;
  featuredCount: number;
  brands: string[];
  manufacturers: string[];
  categoryCounts: Record<string, number>;
}

const TTL_MS = 15_000;
let cache: { data: CatalogStats; expiresAt: number } | null = null;

export async function getCatalogStats(): Promise<CatalogStats> {
  if (cache && cache.expiresAt > Date.now()) return cache.data;

  const [totalAll, featuredCount, distinctBrands, distinctManufacturers, grouped] =
    await Promise.all([
      prisma.catalogPart.count(),
      prisma.catalogPart.count({ where: { isFeatured: true } }),
      prisma.catalogPart.findMany({
        distinct: ["brand"],
        select: { brand: true },
        orderBy: { brand: "asc" },
      }),
      prisma.catalogPart.findMany({
        distinct: ["manufacturer"],
        select: { manufacturer: true },
        orderBy: { manufacturer: "asc" },
      }),
      prisma.catalogPart.groupBy({
        by: ["category"],
        _count: { _all: true },
      }),
    ]);

  const categoryCounts: Record<string, number> = {};
  for (const row of grouped) {
    categoryCounts[row.category] = row._count._all;
  }

  const data: CatalogStats = {
    totalAll,
    featuredCount,
    brands: distinctBrands
      .map((entry) => entry.brand)
      .filter((value): value is string => Boolean(value)),
    manufacturers: distinctManufacturers
      .map((entry) => entry.manufacturer)
      .filter((value): value is string => Boolean(value)),
    categoryCounts,
  };

  cache = { data, expiresAt: Date.now() + TTL_MS };
  return data;
}

export function invalidateCatalogStats(): void {
  cache = null;
}
