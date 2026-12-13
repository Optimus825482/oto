import { getIntegrationSettings, type IntegrationSettingsDTO } from "@/lib/settings";
import { isRateLimited, registerRateLimitHit } from "@/lib/rate-limit";
import { normalizePartCode } from "@/lib/vin";

/**
 * OEM numarası / parça adı ile arama için sağlayıcı katmanı.
 * Öncelik: ayarlardaki harici sağlayıcı (ör. sase.tr) -> yerel CatalogPart.
 * Harici sağlayıcı hazır değilse, hata verirse veya sonuç dönmezse çağıran
 * yerel kataloğa düşer; bu modül asla istisna fırlatmaz.
 */
export interface ExternalPart {
  oemCode: string;
  name?: string;
  brand?: string;
  model?: string;
  yearRange?: string;
  crossRefCodes?: string[];
  imageUrl?: string;
}

export interface OemProviderConfig {
  apiUrl: string;
  apiKey: string;
}

export interface OemSearchProvider {
  id: string;
  /** Sonuç yoksa [] döner; erişim/yanıt hatasında istisna fırlatır. */
  search(query: string, config: OemProviderConfig, signal: AbortSignal): Promise<ExternalPart[]>;
}

/**
 * sase.tr: REST API var (SSS'de belirtilmiş) ancak endpoint/kimlik doğrulama
 * dokümanı henüz alınmadı. Doküman gelince yalnızca bu sağlayıcının `search`
 * gövdesi doldurulur; cache, rate limit ve yedekleme akışı hazırdır.
 */
export const saseProvider: OemSearchProvider = {
  id: "sase",
  async search() {
    throw new Error("sase.tr API entegrasyonu henüz tamamlanmadı (API dokümanı bekleniyor).");
  },
};

const PROVIDERS: Record<string, OemSearchProvider> = { sase: saseProvider };

const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 500;
const cache = new Map<string, { at: number; value: ExternalPart[] }>();
/** Harici sağlayıcıya giden toplam çağrı sınırı (kota/maliyet koruması). */
const OUTBOUND_LIMIT = { max: 60, windowMs: 60_000 };
const TIMEOUT_MS = 4000;

export function clearOemCache(): void {
  cache.clear();
}

export function resolveActiveProvider(
  settings: Pick<IntegrationSettingsDTO, "oemProvider" | "oemApiUrl" | "oemApiKey">
): { provider: OemSearchProvider; config: OemProviderConfig } | null {
  const provider = PROVIDERS[settings.oemProvider];
  if (!provider || !settings.oemApiUrl || !settings.oemApiKey) return null;
  return { provider, config: { apiUrl: settings.oemApiUrl, apiKey: settings.oemApiKey } };
}

/**
 * Harici sağlayıcıda arar. null => harici kullanılamadı/sonuç yok, yerel kataloğa düş.
 */
export async function searchExternalParts(rawQuery: string): Promise<ExternalPart[] | null> {
  const query = rawQuery.trim();
  if (query.length < 3) return null;

  let active: ReturnType<typeof resolveActiveProvider>;
  try {
    active = resolveActiveProvider(await getIntegrationSettings());
  } catch {
    return null;
  }
  if (!active) return null;

  const key = `${active.provider.id}:${normalizePartCode(query) || query.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value.length ? hit.value : null;

  const limitKey = `oem-provider:${active.provider.id}`;
  if (await isRateLimited(limitKey, OUTBOUND_LIMIT)) return null;
  await registerRateLimitHit(limitKey, OUTBOUND_LIMIT);

  try {
    const result = await active.provider.search(query, active.config, AbortSignal.timeout(TIMEOUT_MS));
    if (cache.size >= CACHE_MAX) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
    cache.set(key, { at: Date.now(), value: result });
    return result.length ? result : null;
  } catch (err) {
    console.error(`[oem-search] ${active.provider.id} hatası, yerel kataloğa düşülüyor:`, err);
    return null;
  }
}
