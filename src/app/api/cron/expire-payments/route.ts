import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { reconcilePendingPayments } from "@/lib/checkout";

export const dynamic = "force-dynamic";

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  const given = bearer || req.headers.get("x-cron-secret")?.trim() || "";
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Korumalı cron: PENDING kalan ödemeleri iyzico'dan sorgulayıp toparlar
 * (callback'e dönülmeden tarayıcı kapanmışsa siparişi oluşturur), süresi
 * geçmiş ödenmemiş oturumları EXPIRED yapar.
 * Header: `Authorization: Bearer <CRON_SECRET>` veya `x-cron-secret: <CRON_SECRET>`.
 */
async function handle(req: Request) {
  if (!process.env.CRON_SECRET?.trim()) {
    return NextResponse.json({ error: "CRON_SECRET tanımlı değil." }, { status: 503 });
  }
  if (!authorized(req)) {
    return NextResponse.json({ error: "Yetkisiz." }, { status: 401 });
  }
  const summary = await reconcilePendingPayments();
  return NextResponse.json({ ok: true, ...summary });
}

export const GET = handle;
export const POST = handle;
