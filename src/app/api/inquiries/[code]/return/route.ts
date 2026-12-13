import { publishChange } from "@/lib/events";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { notifyAsync } from "@/lib/adapters/notifications";
import { getTrustedClientIp } from "@/lib/client-ip";
import { isRateLimited, registerRateLimitHit } from "@/lib/rate-limit";
import { sessionOwnsInquiry } from "@/lib/customer-account";
import { phoneLast4Matches } from "@/lib/phone-verification";

const RETURN_WINDOW_DAYS = 14;
const PHONE4_CODE_LIMIT = { max: 5, windowMs: 15 * 60 * 1000 };
const PHONE4_IP_LIMIT = { max: 20, windowMs: 60 * 60 * 1000 };

/** Müşterinin takip kodu + telefon son 4 hanesiyle 14 gün içinde iade talebi açması. */
export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const body = (await req.json().catch(() => ({}))) as {
    reason?: unknown;
    phone4?: unknown;
  };
  const reason =
    typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  const phone4 = typeof body.phone4 === "string" ? body.phone4 : "";

  const inquiry = await prisma.inquiry.findUnique({
    where: { code: code.trim().toUpperCase() },
    include: { order: true },
  });

  if (!inquiry || !inquiry.order) {
    return NextResponse.json(
      { error: "Bu takip koduna ait teslim edilmiş bir sipariş bulunamadı." },
      { status: 404 }
    );
  }

  const ownerVerified = await sessionOwnsInquiry(inquiry.customerPhone);
  const codeKey = `return-phone4:${inquiry.code}`;
  const ipKey = `return-phone4-ip:${getTrustedClientIp(req)}`;
  if (
    !ownerVerified &&
    ((await isRateLimited(codeKey, PHONE4_CODE_LIMIT)) ||
      (await isRateLimited(ipKey, PHONE4_IP_LIMIT)))
  ) {
    return NextResponse.json(
      { error: "Çok fazla hatalı deneme. Lütfen 15 dakika sonra tekrar deneyin." },
      { status: 429 }
    );
  }
  if (!ownerVerified && !phoneLast4Matches(inquiry.customerPhone, phone4)) {
    await registerRateLimitHit(codeKey, PHONE4_CODE_LIMIT);
    await registerRateLimitHit(ipKey, PHONE4_IP_LIMIT);
    return NextResponse.json(
      { error: "Telefon numarasının son 4 hanesi doğrulanamadı." },
      { status: 403 }
    );
  }

  const order = inquiry.order;
  if (order.status === "RETURN_REQUESTED") {
    return NextResponse.json(
      { error: "Bu sipariş için iade talebi zaten açılmış." },
      { status: 409 }
    );
  }
  if (order.status !== "DELIVERED" && order.status !== "SHIPPED_TO_CUSTOMER") {
    return NextResponse.json(
      {
        error:
          "İade talebi yalnızca kargoya verilmiş veya teslim edilmiş siparişler için açılabilir.",
      },
      { status: 409 }
    );
  }

  const deadline =
    order.returnDeadlineAt ??
    new Date(order.createdAt.getTime() + RETURN_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  if (Date.now() > deadline.getTime()) {
    return NextResponse.json(
      { error: "14 günlük iade süresi dolmuş. Lütfen bizimle iletişime geçin." },
      { status: 409 }
    );
  }

  await prisma.$transaction([
    prisma.order.update({
      where: { id: order.id },
      data: {
        status: "RETURN_REQUESTED",
        returnStatus: "REQUESTED",
        returnReason: reason || null,
        returnRequestedAt: new Date(),
        returnAdminNote: null,
        returnDecidedAt: null,
      },
    }),
    prisma.inquiry.update({
      where: { id: inquiry.id },
      data: { status: "RETURN_REQUESTED" },
    }),
  ]);

  publishChange();

  try {
    notifyAsync({
      channel: "PANEL",
      recipient: inquiry.customerPhone,
      template: "RETURN_REQUESTED",
      message: `Sayın Müşterimiz, ${order.orderNo} numaralı siparişiniz için iade talebiniz alındı.${
        reason ? ` Not: ${reason}` : ""
      } İade kargo kodu SMS ile iletilecektir.`,
      relatedInquiryId: inquiry.id,
    });
  } catch (err) {
    console.error("Return notification failed:", err);
  }

  return NextResponse.json({
    ok: true,
    orderNo: order.orderNo,
    deadline: deadline.toISOString(),
  });
}
