"use client";

/**
 * `/api/settings/public` tek bir yerde toplanır: aynı sayfada birden fazla
 * bileşen (HowItWorks, useCompanyInfo, etiketler) çağırdığında ağ isteği
 * paylaşılır. Sunucu tarafındaki Cache-Control ile birlikte çalışır.
 */
export interface PublicCompanyInfo {
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  workingHours: string;
}

interface PublicSettingsPayload {
  company?: PublicCompanyInfo;
  settings?: Record<string, unknown>;
}

const TTL_MS = 3_000;
let cache: { data: PublicSettingsPayload; expiresAt: number } | null = null;
let inFlight: Promise<PublicSettingsPayload | null> | null = null;

export async function fetchPublicSettingsPayload(): Promise<PublicSettingsPayload | null> {
  if (cache && cache.expiresAt > Date.now()) return cache.data;
  if (inFlight) return inFlight;

  inFlight = fetch("/api/settings/public", { cache: "no-store" })
    .then((res) => (res.ok ? (res.json() as Promise<PublicSettingsPayload>) : null))
    .then((data) => {
      if (data) cache = { data, expiresAt: Date.now() + TTL_MS };
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
}
