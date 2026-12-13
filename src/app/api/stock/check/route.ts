import { getTrustedClientIp } from "@/lib/client-ip";
import { NextResponse } from "next/server";
import { findStockByCodes } from "@/lib/stock";
import { normalizePartCode } from "@/lib/vin";
import { isRateLimited, registerRateLimitHit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Herkese açık stok sorgusu: yalnızca var/yok bilgisi; adet ve fiyat dönmez. */
export async function GET(req: Request) {
  const ip = getTrustedClientIp(req);
  const limitKey = `stock-check:${ip}`;
  const limit = { max: 30, windowMs: 60_000 };
  if (await isRateLimited(limitKey, limit)) {
    return NextResponse.json(
      { inStock: false, error: "Çok fazla istek. Lütfen biraz sonra tekrar deneyin." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }
  await registerRateLimitHit(limitKey, limit);

  const code = normalizePartCode(new URL(req.url).searchParams.get("code") ?? "");
  if (code.length < 5) return NextResponse.json({ inStock: false });

  const item = (await findStockByCodes([code])).get(code);
  return NextResponse.json(
    item
      ? { inStock: true, brand: item.brand, category: item.category, condition: item.condition }
      : { inStock: false }
  );
}
