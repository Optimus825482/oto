import { NextResponse } from "next/server";
import { z } from "zod";
import {
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  createSessionToken,
  hashPassword,
  requireRole,
  verifyPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { isRateLimited, registerRateLimitHit, resetRateLimit } from "@/lib/rate-limit";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-reset";

const schema = z
  .object({
    currentPassword: z.string().min(1, "Mevcut şifre zorunludur."),
    newPassword: z
      .string()
      .min(MIN_PASSWORD_LENGTH, `Yeni şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalıdır.`)
      .max(128, "Şifre en fazla 128 karakter olabilir."),
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    message: "Yeni şifre mevcut şifreden farklı olmalıdır.",
    path: ["newPassword"],
  });

const LIMIT = { max: 5, windowMs: 15 * 60 * 1000 };

export async function POST(req: Request) {
  const auth = await requireRole(["SUPPLIER"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Şifre bilgileri geçersiz." },
      { status: 400 }
    );
  }

  const limitKey = `pwchange:${auth.user.userId}`;
  if (await isRateLimited(limitKey, LIMIT)) {
    return NextResponse.json(
      { error: "Çok fazla hatalı deneme. Lütfen 15 dakika sonra tekrar deneyin." },
      { status: 429 }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: auth.user.userId },
    select: { id: true, passwordHash: true },
  });
  if (!user || !(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) {
    await registerRateLimitHit(limitKey, LIMIT);
    return NextResponse.json({ error: "Mevcut şifre hatalı." }, { status: 400 });
  }

  const passwordHash = await hashPassword(parsed.data.newPassword);
  // tokenVersion artar: diğer cihazlardaki oturumlar kapanır.
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash, tokenVersion: { increment: 1 } },
    select: { tokenVersion: true },
  });
  await resetRateLimit(limitKey);
  await recordAudit({
    actor: { userId: auth.user.userId, email: auth.user.email, role: auth.user.role },
    action: "PASSWORD_CHANGE",
    entity: "User",
    entityId: auth.user.userId,
    request: req,
  });

  // Bu cihazdaki oturum yeni tokenVersion ile yenilenir.
  const token = await createSessionToken({
    userId: auth.user.userId,
    email: auth.user.email,
    fullName: auth.user.fullName,
    role: auth.user.role,
    supplierId: auth.user.supplierId ?? null,
    tokenVersion: updated.tokenVersion,
  });
  const response = NextResponse.json({
    ok: true,
    message: "Şifreniz güncellendi. Diğer cihazlardaki oturumlar kapatıldı.",
  });
  response.cookies.set(SESSION_COOKIE_NAME, token, SESSION_COOKIE_OPTIONS);
  return response;
}
