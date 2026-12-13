import { prisma } from "./db";

/**
 * DB tabanlı (PostgreSQL) sabit pencereli rate limit. Sayaçlar
 * `RateLimitBucket` tablosunda tutulur; böylece süreç yeniden başlasa veya
 * birden fazla instance çalışsa da limit korunur.
 *
 * Kullanım (başarısız deneme sayacı):
 *   if (await isRateLimited(key, opts)) -> 429
 *   başarısızlıkta registerRateLimitHit(key, opts)
 *   başarıda resetRateLimit(key)
 *
 * DB hatasında "fail-open" davranır (isteği engellemez) ve hatayı loglar.
 */
export interface RateLimitOptions {
  /** Pencere içinde izin verilen en fazla deneme. */
  max: number;
  /** Pencere süresi (ms). */
  windowMs: number;
}

export interface RateLimitState {
  limited: boolean;
  count: number;
  /** Pencerenin sıfırlanacağı an (limit yoksa null). */
  resetAt: Date | null;
}

const PRUNE_PROBABILITY = 0.02;

export async function getRateLimitState(
  key: string,
  opts: RateLimitOptions,
  now: Date = new Date()
): Promise<RateLimitState> {
  try {
    const bucket = await prisma.rateLimitBucket.findUnique({ where: { key } });
    if (!bucket) return { limited: false, count: 0, resetAt: null };
    const resetAt = new Date(bucket.windowStart.getTime() + opts.windowMs);
    if (resetAt.getTime() <= now.getTime()) {
      return { limited: false, count: 0, resetAt: null };
    }
    return { limited: bucket.count >= opts.max, count: bucket.count, resetAt };
  } catch (err) {
    console.error("[rate-limit] okuma hatası (fail-open):", err);
    return { limited: false, count: 0, resetAt: null };
  }
}

export async function isRateLimited(
  key: string,
  opts: RateLimitOptions,
  now: Date = new Date()
): Promise<boolean> {
  return (await getRateLimitState(key, opts, now)).limited;
}

/** Bir denemeyi sayaca ekler; pencere dolmuşsa yeni pencere başlatır. */
export async function registerRateLimitHit(
  key: string,
  opts: RateLimitOptions,
  now: Date = new Date()
): Promise<void> {
  const windowFloor = new Date(now.getTime() - opts.windowMs);
  try {
    // Aktif pencere varsa atomik artır.
    const updated = await prisma.rateLimitBucket.updateMany({
      where: { key, windowStart: { gt: windowFloor } },
      data: { count: { increment: 1 } },
    });
    if (updated.count === 0) {
      // Kayıt yok ya da pencere bitmiş: yeni pencere başlat.
      await prisma.rateLimitBucket.upsert({
        where: { key },
        create: { key, count: 1, windowStart: now },
        update: { count: 1, windowStart: now },
      });
    }
    if (Math.random() < PRUNE_PROBABILITY) {
      void pruneRateLimitBuckets(opts.windowMs, now);
    }
  } catch (err) {
    console.error("[rate-limit] yazma hatası:", err);
  }
}

export async function resetRateLimit(key: string): Promise<void> {
  try {
    await prisma.rateLimitBucket.deleteMany({ where: { key } });
  } catch (err) {
    console.error("[rate-limit] sıfırlama hatası:", err);
  }
}

/** Süresi dolmuş sayaçları temizler. */
export async function pruneRateLimitBuckets(
  windowMs: number,
  now: Date = new Date()
): Promise<void> {
  try {
    await prisma.rateLimitBucket.deleteMany({
      where: { windowStart: { lt: new Date(now.getTime() - windowMs) } },
    });
  } catch (err) {
    console.error("[rate-limit] temizlik hatası:", err);
  }
}
