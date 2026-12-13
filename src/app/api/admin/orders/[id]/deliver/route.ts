import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { publishChange } from "@/lib/events";
import { notifyAsync } from "@/lib/adapters/notifications";

const RETURN_WINDOW_DAYS = 14;

/**
 * Müşteriye kargolanmış siparişi "Teslim Edildi" olarak işaretler
 * ve 14 günlük koşulsuz iade süresini teslim anından başlatır.
 */
export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      inquiry: { select: { id: true, customerPhone: true } },
    },
  });

  if (!order) {
    return NextResponse.json({ error: "Sipariş bulunamadı." }, { status: 404 });
  }
  if (order.status === "DELIVERED") {
    return NextResponse.json(
      { error: "Sipariş zaten teslim edilmiş." },
      { status: 409 }
    );
  }
  if (order.status !== "SHIPPED_TO_CUSTOMER") {
    return NextResponse.json(
      {
        error:
          "Yalnızca müşteriye kargolanmış siparişler teslim edildi olarak işaretlenebilir.",
      },
      { status: 400 }
    );
  }

  const now = new Date();
  const returnDeadlineAt = new Date(
    now.getTime() + RETURN_WINDOW_DAYS * 24 * 60 * 60 * 1000
  );

  const [updatedOrder] = await prisma.$transaction([
    prisma.order.update({
      where: { id: order.id },
      data: { status: "DELIVERED", returnDeadlineAt },
    }),
    prisma.inquiry.update({
      where: { id: order.inquiryId },
      data: { status: "DELIVERED" },
    }),
  ]);

  publishChange();

  try {
    notifyAsync({
      channel: "SMS",
      recipient: order.inquiry.customerPhone,
      template: "ORDER_DELIVERED",
      message: `Sayın Müşterimiz, ${order.orderNo} numaralı siparişiniz teslim edilmiştir. 14 gün koşulsuz iade güvenceniz teslim tarihi itibarıyla başlamıştır.`,
      relatedInquiryId: order.inquiryId,
    });
  } catch (err) {
    console.error("Order delivered notification failed:", err);
  }

  return NextResponse.json({ ok: true, order: updatedOrder });
}
