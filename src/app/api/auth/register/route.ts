import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  createSessionToken,
  hashPassword,
} from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { getTrustedClientIp } from "@/lib/client-ip";
import { isRateLimited, registerRateLimitHit } from "@/lib/rate-limit";
import { normalizePhoneKey } from "@/lib/customers";
import { OTP_VERIFIED_WINDOW_MS, normalizeMobile } from "@/lib/phone-verification";

const schema = z.object({
  fullName: z.string().trim().min(2, "Ad soyad zorunludur.").max(100),
  email: z.string().trim().email("Geçerli bir e-posta adresi giriniz."),
  phone: z.string().trim().min(10, "Geçerli bir cep telefonu giriniz."),
  password: z.string().min(8, "Şifre en az 8 karakter olmalıdır.").max(200),
  verificationId: z.string().min(1, "Telefon doğrulaması zorunludur."),
});

const IP_LIMIT = { max: 10, windowMs: 60 * 60 * 1000 };

/** Müşteri kaydı: telefon SMS OTP ile doğrulanmış olmalıdır. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Geçersiz istek." },
      { status: 400 }
    );
  }
  const data = parsed.data;
  const phone = normalizeMobile(data.phone);
  if (!phone) {
    return NextResponse.json(
      { error: "Geçerli bir cep telefonu numarası giriniz (ör. 0532 123 45 67)." },
      { status: 400 }
    );
  }

  const ipKey = `register-ip:${getTrustedClientIp(req)}`;
  if (await isRateLimited(ipKey, IP_LIMIT)) {
    return NextResponse.json(
      { error: "Çok fazla kayıt denemesi. Lütfen daha sonra tekrar deneyin." },
      { status: 429 }
    );
  }
  await registerRateLimitHit(ipKey, IP_LIMIT);

  // Doğrulama kaydı tek kullanımlıktır: kullanıcı varlığı sorgulanmadan önce tüketilir.
  const consumed = await prisma.phoneVerification.deleteMany({
    where: {
      id: data.verificationId,
      phone,
      verifiedAt: { gt: new Date(Date.now() - OTP_VERIFIED_WINDOW_MS) },
    },
  });
  if (consumed.count === 0) {
    return NextResponse.json(
      { error: "Telefon doğrulaması geçersiz veya süresi dolmuş. Lütfen tekrar doğrulayın." },
      { status: 400 }
    );
  }

  const email = data.email.toLowerCase();
  const key = normalizePhoneKey(phone);
  const emailTaken = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  const sameLast4 = await prisma.user.findMany({
    where: { phone: { endsWith: key.slice(-4) } },
    select: { phone: true },
  });
  const phoneTaken = sameLast4.some((r) => r.phone && normalizePhoneKey(r.phone) === key);
  if (emailTaken || phoneTaken) {
    return NextResponse.json(
      { error: "Bu e-posta veya telefon ile zaten bir hesap var. Giriş yapmayı deneyin." },
      { status: 409 }
    );
  }

  const user = await prisma.user.create({
    data: {
      email,
      fullName: data.fullName,
      phone,
      phoneVerifiedAt: new Date(),
      passwordHash: await hashPassword(data.password),
      role: "CUSTOMER",
    },
  });

  await recordAudit({
    actor: { userId: user.id, email: user.email, role: user.role },
    action: "CUSTOMER_REGISTER",
    entity: "User",
    entityId: user.id,
    request: req,
  });

  const token = await createSessionToken({
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    supplierId: null,
    tokenVersion: user.tokenVersion ?? 0,
  });
  const res = NextResponse.json({
    user: { id: user.id, email: user.email, fullName: user.fullName, phone: user.phone, role: user.role },
  });
  res.cookies.set(SESSION_COOKIE_NAME, token, SESSION_COOKIE_OPTIONS);
  return res;
}
