import { prisma } from "@/lib/db";

export interface StockSummary {
  quantity: number;
  brand: string;
  category: string;
  condition: string;
}

/** Eldeki (adet > 0) stoğu normalize edilmiş OEM koduna göre toplar. */
export async function findStockByCodes(
  normalizedCodes: string[]
): Promise<Map<string, StockSummary>> {
  const result = new Map<string, StockSummary>();
  const codes = Array.from(new Set(normalizedCodes.filter(Boolean)));
  if (codes.length === 0) return result;

  const rows = await prisma.product.findMany({
    where: { normalizedCode: { in: codes }, isActive: true, stockQty: { gt: 0 } },
  });
  for (const row of rows) {
    if (!row.normalizedCode) continue;
    const current = result.get(row.normalizedCode);
    if (current) current.quantity += row.stockQty;
    else
      result.set(row.normalizedCode, {
        quantity: row.stockQty,
        brand: row.brand,
        category: row.category,
        condition: row.condition,
      });
  }
  return result;
}
