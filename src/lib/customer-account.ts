import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getSessionUser, requireRole } from "@/lib/auth";
import { normalizePhoneKey } from "@/lib/customers";

/** Girişli ve telefonu doğrulanmış müşteri; değilse null. */
export async function getVerifiedCustomer() {
  const auth = await requireRole(["CUSTOMER"]);
  if ("error" in auth) return null;
  const user = await prisma.user.findUnique({
    where: { id: auth.user.userId },
    select: { id: true, email: true, fullName: true, phone: true, phoneVerifiedAt: true },
  });
  if (!user || !user.phone || !user.phoneVerifiedAt) return null;
  return user;
}

/** Telefon anahtarı (son 10 hane) eşleşen talep id'leri; kayıtlı biçimden bağımsız. */
export async function findInquiryIdsByPhone(phone: string): Promise<string[]> {
  const key = normalizePhoneKey(phone);
  if (key.length < 10) return [];
  const rows = await prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT "id" FROM "Inquiry"
    WHERE right(regexp_replace("customerPhone", '\\D', '', 'g'), 10) = ${key}
  `);
  return rows.map((r) => r.id);
}

/** Oturumdaki müşteri bu talebin sahibi mi (doğrulanmış telefon eşleşmesi)? */
export async function sessionOwnsInquiry(customerPhone: string): Promise<boolean> {
  const session = await getSessionUser();
  if (!session || session.role !== "CUSTOMER") return false;
  const user = await getVerifiedCustomer();
  if (!user?.phone || user.id !== session.userId) return false;
  const a = normalizePhoneKey(user.phone);
  return a.length === 10 && a === normalizePhoneKey(customerPhone);
}
