import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from "@/lib/auth";

const loginSchema = z.object({
  email: z.string().trim().email("Geçerli bir e-posta adresi giriniz."),
  password: z.string().min(1, "Şifre alanı zorunludur."),
});

// NOT: Bu rate limit bellek içidir ve yalnızca tek instance/process için geçerlidir.
// Uygulama birden fazla instance ile çalıştırılırsa paylaşılan bir store (ör. Redis) gerekir.
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_FAILURES = 5;
// Kullanıcı bulunamadığında da bcrypt.compare çalıştırarak timing farkını azaltır.
const DUMMY_PASSWORD_HASH =
  "$2b$10$yMpJNC17Q8supYjJeLxZ5exdlgT9jxq3j53Orzm02zAzLK/B5Ck7q";

interface LoginAttempt {
  count: number;
  windowStart: number;
}

const loginAttempts = new Map<string, LoginAttempt>();

function pruneLoginAttempts(now: number): void {
  for (const [key, attempt] of loginAttempts) {
    if (now - attempt.windowStart >= RATE_LIMIT_WINDOW_MS) {
      loginAttempts.delete(key);
    }
  }
}

function isRateLimited(key: string, now: number): boolean {
  const attempt = loginAttempts.get(key);
  if (!attempt) return false;
  if (now - attempt.windowStart >= RATE_LIMIT_WINDOW_MS) {
    loginAttempts.delete(key);
    return false;
  }
  return attempt.count >= RATE_LIMIT_MAX_FAILURES;
}

function registerLoginFailure(key: string, now: number): void {
  const attempt = loginAttempts.get(key);
  if (!attempt || now - attempt.windowStart >= RATE_LIMIT_WINDOW_MS) {
    loginAttempts.set(key, { count: 1, windowStart: now });
    return;
  }
  attempt.count += 1;
}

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
  const forwardedFor = req.headers.get("x-forwarded-for");
  const ip = forwardedFor?.split(",")[0].trim() || "local";
  const rateLimitKey = `${ip}:${email}`;
  const now = Date.now();

  pruneLoginAttempts(now);
  if (isRateLimited(rateLimitKey, now)) {
    return NextResponse.json(
      {
        error:
          "Çok fazla giriş denemesi. Lütfen 15 dakika sonra tekrar deneyin.",
      },
      { status: 429 }
    );
  }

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
    registerLoginFailure(rateLimitKey, now);
    return NextResponse.json(
      { error: "E-posta adresi veya şifre hatalı." },
      { status: 401 }
    );
  }

  if (!user.isActive) {
    await verifyPassword(parsed.data.password, user.passwordHash);
    registerLoginFailure(rateLimitKey, now);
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
    registerLoginFailure(rateLimitKey, now);
    return NextResponse.json(
      { error: "E-posta adresi veya şifre hatalı." },
      { status: 401 }
    );
  }

  loginAttempts.delete(rateLimitKey);

  const token = await createSessionToken({
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    supplierId: user.supplierProfile?.id ?? null,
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
