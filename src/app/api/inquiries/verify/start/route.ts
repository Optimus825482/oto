import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { sendSms } from "@/lib/adapters/sms";
import { getTrustedClientIp } from "@/lib/client-ip";
import { isRateLimited, registerRateLimitHit } from "@/lib/rate-limit";
import {
  OTP_TTL_MS,
  generateOtpCode,
  hashOtpCode,
  normalizeMobile,
} from "@/lib/phone-verification";

const HOUR_MS = 60 * 60 * 1000;
const PHONE_LIMIT = { max: 3, windowMs: HOUR_MS };
const IP_LIMIT = { max: 10, windowMs: HOUR_MS };

/** Talep öncesi telefona 6 haneli doğrulama kodu gönderir. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { phone?: unknown };
  const phone = typeof body.phone === "string" ? normalizeMobile(body.phone) : null;
  if (!phone) {
    return NextResponse.json(
      { error: "Geçerli bir cep telefonu numarası giriniz (ör. 0532 123 45 67)." },
      { status: 400 }
    );
  }

  const ipKey = `otp-start-ip:${getTrustedClientIp(req)}`;
  const phoneKey = `otp-start-phone:${phone}`;
  if (
    (await isRateLimited(ipKey, IP_LIMIT)) ||
    (await isRateLimited(phoneKey, PHONE_LIMIT))
  ) {
    return NextResponse.json(
      { error: "Çok fazla doğrulama kodu istendi. Lütfen bir saat sonra tekrar deneyin." },
      { status: 429 }
    );
  }
  await registerRateLimitHit(ipKey, IP_LIMIT);
  await registerRateLimitHit(phoneKey, PHONE_LIMIT);

  const code = generateOtpCode();
  await prisma.phoneVerification.create({
    data: {
      phone,
      codeHash: hashOtpCode(phone, code),
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
    },
  });

  // SANDBOX modunda sms adaptörü mesajı (kodu) sunucu loguna yazar.
  const result = await sendSms(
    phone,
    `OtoBeyinPazari doğrulama kodunuz: ${code}. Kod 5 dakika geçerlidir, kimseyle paylaşmayın.`,
    { otp: true }
  );
  if (result.status === "FAILED") {
    return NextResponse.json(
      { error: "Doğrulama SMS'i gönderilemedi. Lütfen biraz sonra tekrar deneyin." },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true, expiresInSeconds: OTP_TTL_MS / 1000 });
}
