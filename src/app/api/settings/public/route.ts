import { NextResponse } from "next/server";
import { getPublicSettingsBundle } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Ek hizmet açma/kapama siteye anında yansısın: önbellek yok. */
const CACHE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
} as const;

export async function GET() {
  // Tek DB okuması: ayarlar + firma bilgisi aynı satırdan döner.
  const { settings, company } = await getPublicSettingsBundle();
  return NextResponse.json({ settings, company }, { headers: CACHE_HEADERS });
}
