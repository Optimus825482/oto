import { NextResponse } from "next/server";
import { prisma } from "./db";

/** Bakım modunda da erişilebilir kalan yol önekleri (admin, giriş, tedarikçi paneli). */
const ALLOWED_PREFIXES = ["/admin", "/giris", "/tedarikci", "/offline"];

export function isPathAllowedInMaintenance(pathname: string): boolean {
  return ALLOWED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
}

/** Bakım modunda vitrini görebilen roller. */
export const MAINTENANCE_BYPASS_ROLES = [
  "ADMIN",
  "OPERATOR",
  "TECHNICIAN",
  "SUPPLIER",
];

const TTL_MS = 5_000;
let cache: { value: boolean; at: number } | null = null;

export function resetMaintenanceCache() {
  cache = null;
}

/**
 * Uygulama geçici olarak kapalı mı? Kayıt yoksa VARSAYILAN: kapalı (açık
 * "0" değeri yazılana kadar). DB okunamazsa siteyi düşürmemek için açık sayılır.
 */
export async function isMaintenanceMode(): Promise<boolean> {
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) return cache.value;
  let value = true;
  try {
    const row = await prisma.siteContent.findUnique({
      where: { key: "maintenance.enabled" },
    });
    value = row ? row.value.trim() !== "0" : true;
  } catch {
    value = false;
  }
  cache = { value, at: now };
  return value;
}

/** Herkese açık yazma uçları için: bakım modunda 503 döner, değilse null. */
export async function maintenanceGuard(): Promise<NextResponse | null> {
  if (!(await isMaintenanceMode())) return null;
  return NextResponse.json(
    { error: "Hizmetimiz kısa bir süre sonra yayında olacak." },
    { status: 503, headers: { "Retry-After": "3600" } }
  );
}
