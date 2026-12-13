import { prisma } from "./db";

/** Admin panelinden düzenlenebilen vitrin metinleri ve varsayılanları. */
export const SITE_CONTENT_DEFAULTS = {
  "hero.title": "Aracınızın beynini bulalım",
  "hero.subtitle":
    "Parça numarasını ve telefonunuzu yazın. Tedarikçi ağımızdan bulalım, test edelim, fiyatını SMS ile gönderelim.",
  "hero.badges":
    "Test edilmiş parça,E-fatura ve test sertifikası,14 gün iade güvencesi",
  "catalog.title": "Test edilmiş, stokta hazır parçalar",
  "catalog.subtitle":
    "Her ürün laboratuvarda test edilir, faturalı ve 14 gün iade garantisiyle gönderilir. Fiyat, talebinize özel olarak tedarikçi ağımızdan çıkarılır.",
  // Bakım modu: "1" = uygulama kapalı (varsayılan), "0" = yayında.
  "maintenance.enabled": "1",
  "maintenance.title": "Kısa bir süre sonra yayındayız",
  "maintenance.message":
    "OtoBeyinPazari.com çok yakında yayında. Hazırlıklarımızı tamamlıyoruz; bizi takip etmeye devam edin.",
} as const;

export type SiteContentKey = keyof typeof SITE_CONTENT_DEFAULTS;

/** İzin verilen içerik anahtarları; API'ler bu liste dışını reddeder. */
export const CONTENT_KEYS = Object.keys(
  SITE_CONTENT_DEFAULTS
) as SiteContentKey[];

/**
 * Vitrin içerikleri: DB'de olan değerler, olmayan anahtarlar varsayılanla döner.
 * DB hatasında tamamen varsayılanlar kullanılır (sayfa düşmez).
 */
export async function getSiteContent(): Promise<Record<string, string>> {
  const content: Record<string, string> = { ...SITE_CONTENT_DEFAULTS };
  try {
    const rows = await prisma.siteContent.findMany({
      where: { key: { in: CONTENT_KEYS } },
    });
    for (const row of rows) {
      if ((CONTENT_KEYS as string[]).includes(row.key)) {
        content[row.key] = row.value;
      }
    }
  } catch {
    // Varsayılanlarla devam et.
  }
  return content;
}
