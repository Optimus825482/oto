import { createHmac, randomInt, timingSafeEqual } from "crypto";

/** Şifre sıfırlama kodu: 6 hane, 15 dk geçerli, en fazla 5 deneme. */
export const RESET_CODE_TTL_MS = 15 * 60 * 1000;
export const RESET_CODE_MAX_ATTEMPTS = 5;
export const MIN_PASSWORD_LENGTH = 8;

/** Kullanıcı var/yok sızdırmamak için her durumda dönen ortak yanıt. */
export const FORGOT_PASSWORD_GENERIC_MESSAGE =
  "Bu e-posta adresiyle kayıtlı ve telefon numarası tanımlı bir hesap varsa, şifre sıfırlama kodu SMS ile gönderildi.";
export const RESET_INVALID_MESSAGE =
  "Kod geçersiz veya süresi dolmuş. Lütfen yeni kod isteyin.";

function getResetSecret(): string {
  return (
    process.env.PASSWORD_RESET_SECRET ||
    process.env.JWT_SECRET ||
    "otobeyinpazari-local-dev-reset-secret"
  );
}

export function generateResetCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** Kod düz metin saklanmaz; kullanıcıya bağlı HMAC özeti tutulur. */
export function hashResetCode(userId: string, code: string): string {
  return createHmac("sha256", getResetSecret())
    .update(`${userId}:${code}`)
    .digest("hex");
}

export function resetCodeMatches(
  userId: string,
  code: string,
  storedHash: string
): boolean {
  const a = Buffer.from(hashResetCode(userId, code), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** "05321234567" → "0532*****67" (loglar için). */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 6) return "***";
  return `${digits.slice(0, 4)}${"*".repeat(Math.max(1, digits.length - 6))}${digits.slice(-2)}`;
}
