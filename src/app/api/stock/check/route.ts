import { NextResponse } from "next/server";
import { findStockByCodes } from "@/lib/stock";
import { normalizePartCode } from "@/lib/vin";

export const dynamic = "force-dynamic";

/** Herkese açık stok sorgusu: yalnızca var/yok bilgisi; adet ve fiyat dönmez. */
export async function GET(req: Request) {
  const code = normalizePartCode(new URL(req.url).searchParams.get("code") ?? "");
  if (code.length < 5) return NextResponse.json({ inStock: false });

  const item = (await findStockByCodes([code])).get(code);
  return NextResponse.json(
    item
      ? { inStock: true, brand: item.brand, category: item.category, condition: item.condition }
      : { inStock: false }
  );
}
