import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { getTrustedClientIp } from "@/lib/client-ip";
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
const EMAIL_LIMIT = { max: 10, windowMs: 15 * 60 * 1000 };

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

  const ip = getTrustedClientIp(req);
  const ipKey = `pwreset-verify-ip:${ip}`;
  const email = parsed.data.email.toLowerCase();
  const emailKey = `pwreset-verify-email:${email}`;
  if (
    (await isRateLimited(ipKey, IP_LIMIT)) ||
    (await isRateLimited(emailKey, EMAIL_LIMIT))
  ) {
    return NextResponse.json(
      { error: "Çok fazla deneme. Lütfen 15 dakika sonra tekrar deneyin." },
      { status: 429 }
    );
  }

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

  // Deneme hakkı, kod karşılaştırılmadan ÖNCE atomik olarak tüketilir;
  // eşzamanlı istekler sayaç sınırını aşamaz.
  const claimed =
    user?.isActive && token
      ? await prisma.passwordResetToken.updateMany({
          where: {
            id: token.id,
            usedAt: null,
            expiresAt: { gt: now },
            attempts: { lt: RESET_CODE_MAX_ATTEMPTS },
          },
          data: { attempts: { increment: 1 } },
        })
      : null;

  if (
    !user ||
    !token ||
    claimed?.count !== 1 ||
    !resetCodeMatches(user.id, parsed.data.code, token.tokenHash)
  ) {
    await registerRateLimitHit(ipKey, IP_LIMIT);
    await registerRateLimitHit(emailKey, EMAIL_LIMIT);
    return NextResponse.json({ error: RESET_INVALID_MESSAGE }, { status: 400 });
  }

  const passwordHash = await hashPassword(parsed.data.newPassword);
  const consumed = await prisma.$transaction(async (tx) => {
    // Aynı doğru kodla gelen iki eşzamanlı istekten yalnızca biri geçer.
    const used = await tx.passwordResetToken.updateMany({
      where: { id: token.id, usedAt: null },
      data: { usedAt: now },
    });
    if (used.count !== 1) return false;
    await tx.user.update({
      where: { id: user.id },
      // tokenVersion artışı mevcut tüm oturumları geçersiz kılar.
      data: { passwordHash, tokenVersion: { increment: 1 } },
    });
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: now },
    });
    return true;
  });
  if (!consumed) {
    return NextResponse.json({ error: RESET_INVALID_MESSAGE }, { status: 400 });
  }
  await resetRateLimit(`pwreset-email:${email}`);
  await resetRateLimit(emailKey);
  await resetRateLimit(`login-email:${email}`);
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
