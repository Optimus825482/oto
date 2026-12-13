import { randomInt } from "node:crypto";

export const STAFF_ROLES = ["ADMIN", "OPERATOR", "TECHNICIAN"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/** Okunabilir (0/O/1/l/I içermeyen) kriptografik rastgele geçici şifre. */
export function generateTempPassword(length = 12): string {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

/**
 * Son aktif ADMIN korunur: hedef kullanıcı ADMIN+aktif ise ve değişiklik onu
 * ADMIN-dışı/pasif yapıyor (veya siliyorsa) başka aktif ADMIN gerekir.
 */
export function wouldRemoveLastAdmin(args: {
  target: { role: string; isActive: boolean };
  next: { role?: string; isActive?: boolean } | "delete";
  otherActiveAdmins: number;
}): boolean {
  const { target, next, otherActiveAdmins } = args;
  if (target.role !== "ADMIN" || !target.isActive) return false;
  const stillAdmin =
    next !== "delete" &&
    (next.role ?? target.role) === "ADMIN" &&
    (next.isActive ?? target.isActive);
  return !stillAdmin && otherActiveAdmins < 1;
}
