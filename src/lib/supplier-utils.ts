/**
 * Tedarikçi paneli yardımcıları: TR IBAN doğrulama ve müşteri notunda
 * iletişim bilgisi maskeleme (kapalı ağ: tedarikçi müşteriye doğrudan ulaşamaz).
 */

/** Boşluk/tireleri atıp büyük harfe çevirir: "tr12 0006 ..." → "TR120006..." */
export function normalizeIban(raw: string): string {
  return raw.replace(/[\s-]/g, "").toUpperCase();
}

/** TR IBAN: "TR" + 24 hane (toplam 26) ve ISO 13616 mod-97 kontrolü. */
export function isValidTrIban(raw: string): boolean {
  const iban = normalizeIban(raw);
  if (!/^TR\d{24}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  const numeric = rearranged.replace(/[A-Z]/g, (ch) =>
    String(ch.charCodeAt(0) - 55)
  );
  let remainder = 0;
  for (const digit of numeric) {
    remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

/** "TR120006..." → "TR12 0006 ..." (4'lü gruplar). */
export function formatIban(raw: string): string {
  return normalizeIban(raw).replace(/(.{4})/g, "$1 ").trim();
}

export const MASKED_CONTACT = "[iletişim bilgisi gizlendi]";

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+\s*(?:@|\(at\)|\[at\])\s*[A-Za-z0-9.-]+\s*(?:\.|\(dot\)|\[dot\])\s*[A-Za-z]{2,}/gi;
// TR telefon: (+90 / 0090 / 90 / 0) + 10 hane (5xx cep veya 2xx-4xx sabit), ayraçlı veya bitişik.
// Harf/rakamla bitişik başlayan diziler (ör. "A646 150 00 00" parça kodu) eşleşmez.
const PHONE_PATTERN =
  /(?<![A-Za-z0-9])(?:(?:\+|00)?90[\s.\-]*|0[\s.\-]*)?\(?[2-5]\d{2}\)?[\s.\-]*\d{3}[\s.\-]*\d{2}[\s.\-]*\d{2}(?![0-9])/g;
const SOCIAL_PATTERN = /(?:wa\.me|whatsapp|instagram\.com|t\.me|telegram)\S*/gi;

/**
 * Serbest metindeki telefon / e-posta / mesajlaşma bağlantısı benzeri kalıpları maskeler.
 * Not: Harfle başlayan parça kodları/VIN etkilenmez; ancak 10 haneli ve 2-5 ile başlayan
 * salt rakam kodlar (ör. bazı Bosch numaraları) telefon sanılıp maskelenebilir — bilinçli tercih.
 */
export function maskContactInfo(text: string | null | undefined): string | null {
  if (!text) return text ?? null;
  return text
    .replace(EMAIL_PATTERN, MASKED_CONTACT)
    .replace(SOCIAL_PATTERN, MASKED_CONTACT)
    .replace(PHONE_PATTERN, MASKED_CONTACT);
}
