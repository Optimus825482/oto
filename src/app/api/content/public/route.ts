import { NextResponse } from "next/server";
import { getSiteContent } from "@/lib/site-content";

export const dynamic = "force-dynamic";

/** Vitrin metinleri için kısa süreli tarayıcı önbelleği. */
const CACHE_HEADERS = {
  "Cache-Control": "public, max-age=60, stale-while-revalidate=120",
} as const;

export async function GET() {
  // Yalnız whitelist anahtarlar; eksik olanlar varsayılanla gelir.
  const content = await getSiteContent();
  return NextResponse.json({ content }, { headers: CACHE_HEADERS });
}
