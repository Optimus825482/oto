/**
 * Para birimi yardımcıları.
 *
 * Tüm parasal değerler 2 ondalık basamağa yuvarlanarak saklanır.
 * Veritabanındaki alanlar şimdilik Float; bu yardımcılar kayan nokta
 * birikimini (0.1 + 0.2 = 0.30000000000000004) yazma sınırında keser.
 * İleride Decimal(12,2) migrasyonuna geçildiğinde tek dokunuş noktasıdır.
 */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) {
    throw new Error(`Geçersiz para değeri: ${value}`);
  }
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Kuruş cinsinden tam sayıya çevirir (karşılaştırma ve toplama için). */
export function toCents(value: number): number {
  return Math.round(roundMoney(value) * 100);
}

/** Kuruştan TL'ye döner. */
export function fromCents(cents: number): number {
  return roundMoney(cents / 100);
}

/** İki parasal değeri kuruş hassasiyetinde karşılaştırır. */
export function moneyEquals(a: number, b: number): boolean {
  return toCents(a) === toCents(b);
}
