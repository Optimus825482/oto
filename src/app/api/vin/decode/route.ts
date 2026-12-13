import { getTrustedClientIp } from "@/lib/client-ip";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { decodeVinLive } from "@/lib/vin";
import { isRateLimited, registerRateLimitHit } from "@/lib/rate-limit";

const VIN_CACHE_TTL_MS = 10 * 60 * 1000;
const VIN_CACHE_MAX = 500;
type VinDecoded = Awaited<ReturnType<typeof decodeVinLive>>;
const vinCache = new Map<string, { at: number; value: VinDecoded }>();

const vinSchema = z.object({
  vin: z.string().trim().min(1, "Şase numarası (VIN) alanı zorunludur."),
});

export async function POST(req: Request) {
  const ip = getTrustedClientIp(req);
  const limitKey = `vin-decode:${ip}`;
  const limit = { max: 30, windowMs: 60_000 };
  if (await isRateLimited(limitKey, limit)) {
    return NextResponse.json(
      { valid: false, error: "Çok fazla istek. Lütfen biraz sonra tekrar deneyin." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }
  await registerRateLimitHit(limitKey, limit);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { valid: false, error: "Geçersiz istek gövdesi." },
      { status: 400 }
    );
  }

  const parsed = vinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        valid: false,
        error: parsed.error.issues[0]?.message || "Şase numarası (VIN) geçersiz.",
      },
      { status: 400 }
    );
  }

  const cacheKey = parsed.data.vin.replace(/\s+/g, "").toUpperCase();
  const hit = vinCache.get(cacheKey);
  let decoded: VinDecoded;
  if (hit && Date.now() - hit.at < VIN_CACHE_TTL_MS) {
    decoded = hit.value;
  } else {
    decoded = await decodeVinLive(parsed.data.vin);
    if (decoded.valid) {
      if (vinCache.size >= VIN_CACHE_MAX) {
        const oldest = vinCache.keys().next().value;
        if (oldest) vinCache.delete(oldest);
      }
      vinCache.set(cacheKey, { at: Date.now(), value: decoded });
    }
  }
  if (!decoded.valid) {
    return NextResponse.json(decoded, { status: 400 });
  }

  let compatibleParts: unknown[] = [];
  const brandKeyword = decoded.brand?.trim().split(/[\s/]+/)[0];
  if (brandKeyword && brandKeyword !== "Diğer") {
    try {
      const matched = await prisma.catalogPart.findMany({
        where: {
          brand: { contains: brandKeyword, mode: "insensitive" },
        },
        orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
        take: 8,
        omit: { referencePrice: true },
      });
      if (Array.isArray(matched)) {
        compatibleParts = matched;
      }
    } catch {
      compatibleParts = [];
    }
  }

  return NextResponse.json({ ...decoded, compatibleParts }, { status: 200 });
}
