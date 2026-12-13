import { getTrustedClientIp } from "@/lib/client-ip";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getGrowthToolSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const EVENT_TYPES = [
  "PAGE_VIEW",
  "CLICK",
  "PRODUCT_CLICK",
  "INQUIRY_START",
  "INQUIRY_CREATED",
] as const;

const eventSchema = z.object({
  type: z.enum(EVENT_TYPES),
  path: z
    .string()
    .trim()
    .min(1)
    .max(200, "path en fazla 200 karakter olabilir.")
    .startsWith("/", "path / ile başlamalıdır."),
  label: z.string().trim().max(80, "label en fazla 80 karakter olabilir.").optional(),
  sessionId: z
    .string()
    .trim()
    .min(1)
    .max(64, "sessionId en fazla 64 karakter olabilir."),
  referrerHost: z.string().trim().max(200).optional(),
  device: z.string().trim().max(20).optional(),
  xPct: z.number().finite().optional(),
  yPct: z.number().finite().optional(),
  viewportW: z.number().int().min(0).max(20000).optional(),
  viewportH: z.number().int().min(0).max(20000).optional(),
});

const bodySchema = z.object({
  events: z
    .array(z.unknown())
    .min(1, "events boş olamaz.")
    .max(25, "En fazla 25 olay gönderilebilir."),
});

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 60;
const rateLog = new Map<string, { count: number; resetAt: number }>();

/** IP başına dakikada 60 istek. */
function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  for (const [key, value] of rateLog) {
    if (value.resetAt <= now) rateLog.delete(key);
  }
  const current = rateLog.get(ip);
  if (!current) {
    rateLog.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (current.count >= RATE_MAX_REQUESTS) return false;
  current.count += 1;
  return true;
}

/** Saklama süresinden eski olayları seyrek olarak temizler. */
async function cleanupOldEvents(): Promise<void> {
  try {
    const settings = await getGrowthToolSettings();
    const days = Math.min(Math.max(settings.analyticsRetentionDays, 7), 365);
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    await prisma.analyticsEvent.deleteMany({
      where: { createdAt: { lt: cutoff } },
    });
  } catch {
    // Temizlik hatası toplama isteğini etkilemez.
  }
}

export async function POST(req: Request) {
  const ip = getTrustedClientIp(req);
  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: "Çok fazla istek. Lütfen bir dakika sonra tekrar deneyin." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Geçersiz JSON gövdesi." },
      { status: 400 }
    );
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Geçersiz olay verisi." },
      { status: 400 }
    );
  }

  const events: z.infer<typeof eventSchema>[] = [];
  for (const raw of parsed.data.events) {
    const result = eventSchema.safeParse(raw);
    if (!result.success) continue;
    const event = result.data;
    // Koordinat 0-100 dışındaysa olayı at.
    if (event.xPct !== undefined && (event.xPct < 0 || event.xPct > 100)) continue;
    if (event.yPct !== undefined && (event.yPct < 0 || event.yPct > 100)) continue;
    events.push(event);
  }

  if (events.length === 0) {
    return new NextResponse(null, { status: 204 });
  }

  try {
    await prisma.analyticsEvent.createMany({
      data: events.map((event) => ({
        type: event.type,
        path: event.path,
        label: event.label || null,
        sessionId: event.sessionId,
        referrerHost: event.referrerHost || null,
        device: event.device || null,
        xPct: event.xPct ?? null,
        yPct: event.yPct ?? null,
        viewportW: event.viewportW ?? null,
        viewportH: event.viewportH ?? null,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Olaylar kaydedilemedi." },
      { status: 500 }
    );
  }

  if (Math.random() < 0.02) {
    await cleanupOldEvents();
  }

  return new NextResponse(null, { status: 204 });
}
