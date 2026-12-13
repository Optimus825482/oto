import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { getTrustedClientIp } from "@/lib/client-ip";
import { isRateLimited, registerRateLimitHit } from "@/lib/rate-limit";
import { sendSms } from "@/lib/adapters/sms";
import {
  FORGOT_PASSWORD_GENERIC_MESSAGE,
  RESET_CODE_TTL_MS,
  generateResetCode,
  hashResetCode,
  maskPhone,
} from "@/lib/password-reset";

const schema = z.object({
  email: z.string().trim().email("Geçerli bir e-posta adresi giriniz."),
});

const WINDOW_MS = 15 * 60 * 1000;
const EMAIL_LIMIT = { max: 3, windowMs: WINDOW_MS };
const IP_LIMIT = { max: 10, windowMs: WINDOW_MS };
/** SMS ile sıfırlama yalnızca bu rollere açık; yönetici hesapları yönetici panelinden sıfırlanır. */
const SELF_SERVICE_ROLES = new Set(["CUSTOMER", "SUPPLIER"]);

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
      { error: parsed.error.issues[0]?.message || "Geçersiz e-posta." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const ip = getTrustedClientIp(req);
  const emailKey = `pwreset-email:${email}`;
  const ipKey = `pwreset-ip:${ip}`;
  const now = new Date();

  const [emailLimited, ipLimited] = await Promise.all([
    isRateLimited(emailKey, EMAIL_LIMIT, now),
    isRateLimited(ipKey, IP_LIMIT, now),
  ]);
  if (ipLimited) {
    return NextResponse.json(
      { error: "Çok fazla istek. Lütfen 15 dakika sonra tekrar deneyin." },
      { status: 429 }
    );
  }
  await Promise.all([
    registerRateLimitHit(emailKey, EMAIL_LIMIT, now),
    registerRateLimitHit(ipKey, IP_LIMIT, now),
  ]);
  // E-posta bazlı limit aşıldıysa sessizce aynı yanıtı ver (hesap varlığını sızdırma).
  if (emailLimited) {
    return NextResponse.json({ ok: true, message: FORGOT_PASSWORD_GENERIC_MESSAGE });
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, role: true, isActive: true, phone: true },
  });

  if (user && user.isActive && user.phone && SELF_SERVICE_ROLES.has(user.role)) {
    // Arka planda çalışır: yanıt süresi hesabın var olup olmadığını ele vermesin.
    void issueResetCode({ ...user, phone: user.phone }, req, now).catch((err) =>
      console.error("[forgot-password] kod gönderilemedi:", err)
    );
  }

  return NextResponse.json({ ok: true, message: FORGOT_PASSWORD_GENERIC_MESSAGE });
}

async function issueResetCode(
  user: { id: string; email: string; role: string; phone: string },
  req: Request,
  now: Date
): Promise<void> {
  const code = generateResetCode();
  await prisma.$transaction([
    // Önceki kullanılmamış kodlar geçersiz olur.
    prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: now },
    }),
    prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashResetCode(user.id, code),
        expiresAt: new Date(now.getTime() + RESET_CODE_TTL_MS),
      },
    }),
  ]);

  const sms = await sendSms(
    user.phone,
    `OtoBeyinPazari şifre sıfırlama kodunuz: ${code}. Kod 15 dakika geçerlidir. Bu isteği siz yapmadıysanız dikkate almayın.`,
    { otp: true }
  );
  // Kod içeren mesaj log'a yazılmaz.
  await prisma.notificationLog
    .create({
      data: {
        channel: "SMS",
        recipient: maskPhone(user.phone),
        template: "PASSWORD_RESET_CODE",
        message: "Şifre sıfırlama kodu gönderildi (kod gizli).",
        status: sms.status,
        errorMessage: sms.error ?? null,
        lastAttemptAt: now,
      },
    })
    .catch((err) => console.error("[forgot-password] log yazılamadı:", err));
  await recordAudit({
    actor: { userId: user.id, email: user.email, role: user.role },
    action: "PASSWORD_RESET_REQUESTED",
    entity: "User",
    entityId: user.id,
    after: { smsStatus: sms.status },
    request: req,
  });
}
