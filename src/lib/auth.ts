import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { UserRole } from "@prisma/client";
import { prisma } from "./db";

export const SESSION_COOKIE_NAME = "obp_session";

export interface SessionPayload {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  supplierId?: string | null;
  /** User.tokenVersion ile eşleşmeli; şifre değişince/tüm oturumlar kapatılınca artar. */
  tokenVersion?: number;
}

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "JWT_SECRET ortam değişkeni tanımlı değil. Production ortamında oturum imzalama için JWT_SECRET zorunludur."
      );
    }
    return new TextEncoder().encode(
      "otobeyinpazari-local-dev-secret-key-2026-change-in-prod"
    );
  }
  if (
    process.env.NODE_ENV === "production" &&
    (secret.length < 32 || /change-in-prod|example|local-dev/i.test(secret))
  ) {
    throw new Error(
      "JWT_SECRET production ortamı için yeterince güçlü değil (en az 32 karakter ve varsayılan değerlerden farklı olmalı)."
    );
  }
  return new TextEncoder().encode(secret);
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(
  plain: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function createSessionToken(
  payload: SessionPayload
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
      typeof payload.userId !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.role !== "string"
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      email: payload.email,
      fullName: typeof payload.fullName === "string" ? payload.fullName : "",
      role: payload.role as UserRole,
      supplierId:
        typeof payload.supplierId === "string" ? payload.supplierId : null,
      tokenVersion:
        typeof payload.tokenVersion === "number" ? payload.tokenVersion : 0,
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireRole(
  allowedRoles: UserRole[]
): Promise<{ user: SessionPayload } | { error: string; status: 401 | 403 }> {
  const session = await getSessionUser();
  if (!session) {
    return { error: "Oturum açmanız gerekiyor.", status: 401 };
  }

  // JWT içindeki role/isActive bilgisine güvenme; güncel durumu DB'den doğrula.
  // Tek sorguda rol, aktiflik ve tedarikçi profili birlikte çekilir.
  const dbUser = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      role: true,
      isActive: true,
      tokenVersion: true,
      supplierProfile: { select: { id: true } },
    },
  });

  if (!dbUser) {
    return {
      error: "Oturum bilgileri geçersiz. Lütfen tekrar giriş yapın.",
      status: 401,
    };
  }
  if (!dbUser.isActive) {
    return { error: "Hesabınız pasif durumda.", status: 401 };
  }
  // Şifre değişikliği / "tüm oturumları kapat" sonrası eski JWT'ler geçersizdir.
  if ((dbUser.tokenVersion ?? 0) !== (session.tokenVersion ?? 0)) {
    return {
      error: "Oturumunuz sonlandırıldı. Lütfen tekrar giriş yapın.",
      status: 401,
    };
  }
  if (!allowedRoles.includes(dbUser.role)) {
    return { error: "Bu işlem için yetkiniz bulunmuyor.", status: 403 };
  }

  const user: SessionPayload = {
    ...session,
    role: dbUser.role,
    supplierId: dbUser.supplierProfile?.id ?? null,
    tokenVersion: dbUser.tokenVersion ?? 0,
  };

  return { user };
}

/** Oturum çerezinin ortak ayarları (login, şifre değişimi vb. aynı değerleri kullanır). */
export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 7,
  secure: process.env.NODE_ENV === "production",
};

/** Tüm roller (oturum sahibi herkes) için requireRole kısayolu. */
export const ALL_ROLES: UserRole[] = [
  "ADMIN",
  "OPERATOR",
  "TECHNICIAN",
  "SUPPLIER",
  "CUSTOMER",
];
