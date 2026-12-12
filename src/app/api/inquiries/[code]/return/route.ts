import { publishChange } from "@/lib/events";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { notifyAsync } from "@/lib/adapters/notifications";

const RETURN_WINDOW_DAYS = 14;

/** Müşterinin takip koduyla 14 gün içinde iade talebi açması. */
export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const body = (await req.json().catch(() => ({}))) as { reason?: unknown };
  const reason =
    typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";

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

  const order = inquiry.order;
  if (order.status === "RETURN_REQUESTED") {
    return NextResponse.json(
      { error: "Bu sipariş için iade talebi zaten açılmış." },
      { status: 409 }
    );
  }
  if (order.status !== "DELIVERED") {
    return NextResponse.json(
      { error: "İade talebi yalnızca teslim edilmiş siparişler için açılabilir." },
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
      data: { status: "RETURN_REQUESTED" },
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
