import { NextResponse } from "next/server";
import { getPublicSettingsBundle } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Vitrin/etiket tarafı için kısa süreli tarayıcı önbelleği. */
const CACHE_HEADERS = {
  "Cache-Control": "public, max-age=30, stale-while-revalidate=120",
} as const;

export async function GET() {
  // Tek DB okuması: ayarlar + firma bilgisi aynı satırdan döner.
  const { settings, company } = await getPublicSettingsBundle();
  return NextResponse.json({ settings, company }, { headers: CACHE_HEADERS });
}
