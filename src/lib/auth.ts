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
  if (!allowedRoles.includes(dbUser.role)) {
    return { error: "Bu işlem için yetkiniz bulunmuyor.", status: 403 };
  }

  const user: SessionPayload = {
    ...session,
    role: dbUser.role,
    supplierId: dbUser.supplierProfile?.id ?? null,
  };

  return { user };
}
