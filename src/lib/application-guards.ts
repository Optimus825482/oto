import { NextResponse } from "next/server";
import { getTrustedClientIp } from "@/lib/client-ip";
import { isRateLimited, registerRateLimitHit } from "@/lib/rate-limit";
import { normalizeTrPhone } from "@/lib/adapters/sms";

/** Başvuru formları (tedarikçi, B2B bayi) için ortak koruma yardımcıları. */
export const APPLICATION_RATE_LIMIT = { max: 5, windowMs: 60 * 60 * 1000 };

/**
 * IP bazlı başvuru limiti. Limit aşıldıysa 429 yanıtı döner; aksi halde
 * denemeyi sayar ve null döner.
 */
export async function guardApplicationRate(
  req: Request,
  scope: string
): Promise<NextResponse | null> {
  const ip = getTrustedClientIp(req);
  const key = `apply-${scope}:${ip}`;
  if (await isRateLimited(key, APPLICATION_RATE_LIMIT)) {
    return NextResponse.json(
      { error: "Çok fazla başvuru denemesi. Lütfen daha sonra tekrar deneyin." },
      { status: 429 }
    );
  }
  await registerRateLimitHit(key, APPLICATION_RATE_LIMIT);
  return null;
}

/** Honeypot alanı (görünmez "website") doluysa bot kabul edilir. */
export function isHoneypotFilled(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  const value = (body as Record<string, unknown>).website;
  return typeof value === "string" ? value.trim().length > 0 : value != null && value !== "";
}

/** Aynı telefonun farklı yazımlarını yakalamak için aday değerler. */
export function phoneVariants(raw: string): string[] {
  const normalized = normalizeTrPhone(raw);
  return Array.from(
    new Set([raw.trim(), normalized, `0${normalized}`, `+90${normalized}`, `90${normalized}`])
  ).filter(Boolean);
}
