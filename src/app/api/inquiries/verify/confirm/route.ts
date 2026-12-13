import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getTrustedClientIp } from "@/lib/client-ip";
import { isRateLimited, registerRateLimitHit } from "@/lib/rate-limit";
import {
  OTP_MAX_ATTEMPTS,
  normalizeMobile,
  otpCodeMatches,
} from "@/lib/phone-verification";

const IP_LIMIT = { max: 20, windowMs: 15 * 60 * 1000 };

/** SMS kodunu doğrular; başarılıysa talep oluştururken gönderilecek verificationId döner. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { phone?: unknown; code?: unknown };
  const phone = typeof body.phone === "string" ? normalizeMobile(body.phone) : null;
  const code = typeof body.code === "string" ? body.code.replace(/\D/g, "") : "";
  if (!phone || code.length !== 6) {
    return NextResponse.json(
      { error: "Telefon numarası ve 6 haneli doğrulama kodu zorunludur." },
      { status: 400 }
    );
  }

  const ipKey = `otp-confirm-ip:${getTrustedClientIp(req)}`;
  if (await isRateLimited(ipKey, IP_LIMIT)) {
    return NextResponse.json(
      { error: "Çok fazla deneme yapıldı. Lütfen daha sonra tekrar deneyin." },
      { status: 429 }
    );
  }

  const now = new Date();
  const row = await prisma.phoneVerification.findFirst({
    where: { phone, verifiedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
  });
  if (!row) {
    return NextResponse.json(
      { error: "Doğrulama kodunun süresi doldu. Lütfen yeni kod isteyin." },
      { status: 400 }
    );
  }

  // Deneme hakkı atomik düşülür (eşzamanlı isteklerle limit aşılmasın).
  const claimed = await prisma.phoneVerification.updateMany({
    where: { id: row.id, verifiedAt: null, attempts: { lt: OTP_MAX_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (claimed.count === 0) {
    return NextResponse.json(
      { error: "Deneme hakkınız doldu. Lütfen yeni kod isteyin." },
      { status: 429 }
    );
  }

  if (!otpCodeMatches(phone, code, row.codeHash)) {
    await registerRateLimitHit(ipKey, IP_LIMIT);
    return NextResponse.json(
      {
        error: "Doğrulama kodu hatalı.",
        remainingAttempts: Math.max(0, OTP_MAX_ATTEMPTS - row.attempts - 1),
      },
      { status: 400 }
    );
  }

  await prisma.phoneVerification.update({
    where: { id: row.id },
    data: { verifiedAt: now },
  });
  return NextResponse.json({ ok: true, verificationId: row.id });
}
