import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { getClientIp, recordAudit } from "@/lib/audit";
import { isRateLimited, registerRateLimitHit, resetRateLimit } from "@/lib/rate-limit";
import {
  MIN_PASSWORD_LENGTH,
  RESET_CODE_MAX_ATTEMPTS,
  RESET_INVALID_MESSAGE,
  resetCodeMatches,
} from "@/lib/password-reset";

const schema = z.object({
  email: z.string().trim().email("Geçerli bir e-posta adresi giriniz."),
  code: z.string().trim().regex(/^\d{6}$/, "Kod 6 haneli olmalıdır."),
  newPassword: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `Yeni şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalıdır.`)
    .max(128, "Şifre en fazla 128 karakter olabilir."),
});

const IP_LIMIT = { max: 20, windowMs: 15 * 60 * 1000 };

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Geçersiz bilgiler." },
      { status: 400 }
    );
  }

  const ip = getClientIp(req) || "local";
  const ipKey = `pwreset-verify-ip:${ip}`;
  if (await isRateLimited(ipKey, IP_LIMIT)) {
    return NextResponse.json(
      { error: "Çok fazla deneme. Lütfen 15 dakika sonra tekrar deneyin." },
      { status: 429 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const now = new Date();
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, role: true, isActive: true },
  });
  const token = user
    ? await prisma.passwordResetToken.findFirst({
        where: { userId: user.id, usedAt: null, expiresAt: { gt: now } },
        orderBy: { createdAt: "desc" },
      })
    : null;

  if (
    !user ||
    !user.isActive ||
    !token ||
    token.attempts >= RESET_CODE_MAX_ATTEMPTS ||
    !resetCodeMatches(user.id, parsed.data.code, token.tokenHash)
  ) {
    await registerRateLimitHit(ipKey, IP_LIMIT);
    if (token && token.attempts < RESET_CODE_MAX_ATTEMPTS) {
      await prisma.passwordResetToken.update({
        where: { id: token.id },
        data: { attempts: { increment: 1 } },
      });
    }
    return NextResponse.json({ error: RESET_INVALID_MESSAGE }, { status: 400 });
  }

  const passwordHash = await hashPassword(parsed.data.newPassword);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      // tokenVersion artışı mevcut tüm oturumları geçersiz kılar.
      data: { passwordHash, tokenVersion: { increment: 1 } },
    }),
    prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: now },
    }),
  ]);
  await resetRateLimit(`pwreset-email:${email}`);
  await recordAudit({
    actor: { userId: user.id, email: user.email, role: user.role },
    action: "PASSWORD_RESET_COMPLETED",
    entity: "User",
    entityId: user.id,
    request: req,
  });

  return NextResponse.json({
    ok: true,
    message: "Şifreniz güncellendi. Yeni şifrenizle giriş yapabilirsiniz.",
  });
}
