import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { normalizeTrPhone } from "@/lib/adapters/sms";

/** Kodun geçerlilik süresi. */
export const OTP_TTL_MS = 5 * 60 * 1000;
/** Doğrulanmış telefon bu süre boyunca talep oluşturabilir. */
export const OTP_VERIFIED_WINDOW_MS = 30 * 60 * 1000;
/** Bir kod için en fazla yanlış deneme. */
export const OTP_MAX_ATTEMPTS = 5;

export const PHONE_VERIFICATION_REQUIRED = "PHONE_VERIFICATION_REQUIRED";

/**
 * Production'da OTP her zaman zorunludur. Geliştirme/test ortamında
 * INQUIRY_OTP_REQUIRED=false ile kapatılabilir.
 */
export function isInquiryOtpRequired(): boolean {
  if (process.env.NODE_ENV === "production") return true;
  return process.env.INQUIRY_OTP_REQUIRED !== "false";
}

/** Geçerli TR cep numarası ise 10 haneli normal biçim, değilse null. */
export function normalizeMobile(raw: string): string | null {
  const phone = normalizeTrPhone(raw);
  return /^5\d{9}$/.test(phone) ? phone : null;
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashOtpCode(phone: string, code: string): string {
  const secret = process.env.OTP_SECRET || process.env.JWT_SECRET || "otobeyin-otp-dev";
  return crypto.createHmac("sha256", secret).update(`${phone}:${code}`).digest("hex");
}

export function otpCodeMatches(phone: string, code: string, codeHash: string): boolean {
  const a = Buffer.from(hashOtpCode(phone, code), "hex");
  const b = Buffer.from(codeHash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Talep oluşturulurken: bu telefon için son 30 dk içinde doğrulanmış kayıt var mı? */
export async function hasRecentPhoneVerification(
  rawPhone: string,
  verificationId: string | undefined,
  now = new Date()
): Promise<boolean> {
  const phone = normalizeMobile(rawPhone);
  if (!phone || !verificationId) return false;
  const row = await prisma.phoneVerification.findUnique({ where: { id: verificationId } });
  return Boolean(
    row &&
      row.phone === phone &&
      row.verifiedAt &&
      row.verifiedAt.getTime() > now.getTime() - OTP_VERIFIED_WINDOW_MS
  );
}

/** Takip/iade için telefon son 4 hane kontrolü. */
export function phoneLast4Matches(customerPhone: string, phone4: string | null | undefined): boolean {
  const given = (phone4 ?? "").replace(/\D/g, "");
  if (given.length !== 4) return false;
  const digits = customerPhone.replace(/\D/g, "");
  return digits.length >= 4 && crypto.timingSafeEqual(Buffer.from(digits.slice(-4)), Buffer.from(given));
}
