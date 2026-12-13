import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { getTrustedClientIp } from "@/lib/client-ip";
import { isRateLimited, registerRateLimitHit, resetRateLimit } from "@/lib/rate-limit";

const loginSchema = z.object({
  email: z.string().trim().email("Geçerli bir e-posta adresi giriniz."),
  password: z.string().min(1, "Şifre alanı zorunludur."),
});

// Kalıcı (DB tabanlı) rate limit: restart ve çoklu instance'a dayanıklı.
// Hem IP+e-posta hem de yalnız IP için (parola püskürtme saldırılarına karşı) sayaç tutulur.
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_FAILURES = 5;
const RATE_LIMIT_MAX_FAILURES_PER_IP = 30;
// IP değiştirerek tek hesabı deneyen saldırıya karşı; eşik, gerçek kullanıcıyı kolayca kilitlemeyecek kadar yüksek.
const RATE_LIMIT_MAX_FAILURES_PER_EMAIL = 100;
// Kullanıcı bulunamadığında da bcrypt.compare çalıştırarak timing farkını azaltır.
const DUMMY_PASSWORD_HASH =
  "$2b$10$yMpJNC17Q8supYjJeLxZ5exdlgT9jxq3j53Orzm02zAzLK/B5Ck7q";

const ACCOUNT_LIMIT = { max: RATE_LIMIT_MAX_FAILURES, windowMs: RATE_LIMIT_WINDOW_MS };
const IP_LIMIT = { max: RATE_LIMIT_MAX_FAILURES_PER_IP, windowMs: RATE_LIMIT_WINDOW_MS };
const EMAIL_LIMIT = { max: RATE_LIMIT_MAX_FAILURES_PER_EMAIL, windowMs: RATE_LIMIT_WINDOW_MS };

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Geçersiz istek gövdesi." },
      { status: 400 }
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Giriş bilgileri geçersiz." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const ip = getTrustedClientIp(req);
  const rateLimitKey = `login:${ip}:${email}`;
  const ipRateLimitKey = `login-ip:${ip}`;
  const emailRateLimitKey = `login-email:${email}`;
  const now = new Date();

  const [accountLimited, ipLimited, emailLimited] = await Promise.all([
    isRateLimited(rateLimitKey, ACCOUNT_LIMIT, now),
    isRateLimited(ipRateLimitKey, IP_LIMIT, now),
    isRateLimited(emailRateLimitKey, EMAIL_LIMIT, now),
  ]);
  if (accountLimited || ipLimited || emailLimited) {
    // Engellenen denemeler denetim kaydına yazılmaz (saldırı anında tabloyu şişirmemek için).
    return NextResponse.json(
      {
        error:
          "Çok fazla giriş denemesi. Lütfen 15 dakika sonra tekrar deneyin.",
      },
      { status: 429 }
    );
  }

  const registerLoginFailure = async (reason: string, userId?: string) => {
    await Promise.all([
      registerRateLimitHit(rateLimitKey, ACCOUNT_LIMIT, now),
      registerRateLimitHit(ipRateLimitKey, IP_LIMIT, now),
      registerRateLimitHit(emailRateLimitKey, EMAIL_LIMIT, now),
      recordAudit({
        actor: userId ? { userId, email } : { email },
        action: "LOGIN_FAILURE",
        entity: "User",
        entityId: userId ?? null,
        after: { email, reason },
        request: req,
      }),
    ]);
  };

  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      supplierProfile: {
        select: {
          id: true,
          companyName: true,
          city: true,
          isApproved: true,
        },
      },
    },
  });

  if (!user) {
    // Kullanıcı yoksa da hash karşılaştırması yaparak yanıt süresini benzer tut.
    await verifyPassword(parsed.data.password, DUMMY_PASSWORD_HASH);
    await registerLoginFailure("USER_NOT_FOUND");
    return NextResponse.json(
      { error: "E-posta adresi veya şifre hatalı." },
      { status: 401 }
    );
  }

  if (!user.isActive) {
    await verifyPassword(parsed.data.password, user.passwordHash);
    await registerLoginFailure("USER_INACTIVE", user.id);
    return NextResponse.json(
      { error: "Hesabınız devre dışı bırakılmıştır." },
      { status: 401 }
    );
  }

  const passwordValid = await verifyPassword(
    parsed.data.password,
    user.passwordHash
  );
  if (!passwordValid) {
    await registerLoginFailure("INVALID_PASSWORD", user.id);
    return NextResponse.json(
      { error: "E-posta adresi veya şifre hatalı." },
      { status: 401 }
    );
  }

  await resetRateLimit(rateLimitKey);
  await resetRateLimit(emailRateLimitKey);
  await recordAudit({
    actor: { userId: user.id, email: user.email, role: user.role },
    action: "LOGIN_SUCCESS",
    entity: "User",
    entityId: user.id,
    request: req,
  });

  const token = await createSessionToken({
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    supplierId: user.supplierProfile?.id ?? null,
    tokenVersion: user.tokenVersion ?? 0,
  });

  const response = NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role,
      supplierId: user.supplierProfile?.id ?? null,
      supplierProfile: user.supplierProfile ?? null,
    },
  });

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
    secure: process.env.NODE_ENV === "production",
  });

  return response;
}
