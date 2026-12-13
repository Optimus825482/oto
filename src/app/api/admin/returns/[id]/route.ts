import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { publishChange } from "@/lib/events";
import { notifyAsync } from "@/lib/adapters/notifications";

const bodySchema = z.object({
  action: z.enum(["approve", "reject", "note"]),
  note: z.string().trim().max(1000).optional(),
});

/**
 * İade talebi işleme. Onay yalnızca talebi "onaylandı" işaretler; gerçek ödeme
 * iadesi mevcut /api/admin/orders/[id]/refund rotasıyla ayrıca yapılır.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { id } = await context.params;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Geçersiz işlem." }, { status: 400 });
  }
  const { action, note } = parsed.data;

  const order = await prisma.order.findUnique({
    where: { id },
    select: {
      id: true,
      orderNo: true,
      inquiryId: true,
      status: true,
      paymentStatus: true,
      returnStatus: true,
      returnAdminNote: true,
      inquiry: { select: { customerPhone: true } },
    },
  });
  if (!order) {
    return NextResponse.json({ error: "Sipariş bulunamadı." }, { status: 404 });
  }
  const isOpenReturn =
    order.status === "RETURN_REQUESTED" || order.returnStatus === "APPROVED";
  if (!isOpenReturn && order.returnStatus === null) {
    return NextResponse.json(
      { error: "Bu siparişte iade talebi yok." },
      { status: 409 }
    );
  }
  if (order.paymentStatus === "REFUNDED") {
    return NextResponse.json(
      { error: "Bu iade zaten ödenmiş." },
      { status: 409 }
    );
  }

  if (action === "note") {
    if (!note) {
      return NextResponse.json({ error: "Not boş olamaz." }, { status: 400 });
    }
    await prisma.order.update({
      where: { id },
      data: { returnAdminNote: note },
    });
    publishChange();
    return NextResponse.json({ ok: true });
  }

  if (order.returnStatus === "REJECTED") {
    return NextResponse.json(
      { error: "Reddedilmiş talep tekrar işlenemez." },
      { status: 409 }
    );
  }

  if (action === "approve") {
    if (order.returnStatus === "APPROVED") {
      return NextResponse.json(
        { error: "Talep zaten onaylanmış." },
        { status: 409 }
      );
    }
    await prisma.order.update({
      where: { id },
      data: {
        returnStatus: "APPROVED",
        returnDecidedAt: new Date(),
        ...(note ? { returnAdminNote: note } : {}),
      },
    });
  } else {
    if (order.returnStatus === "APPROVED") {
      return NextResponse.json(
        { error: "Onaylanmış talep reddedilemez." },
        { status: 409 }
      );
    }
    if (!note) {
      return NextResponse.json(
        { error: "Red gerekçesi (not) zorunludur." },
        { status: 400 }
      );
    }
    await prisma.$transaction([
      prisma.order.update({
        where: { id },
        data: {
          returnStatus: "REJECTED",
          returnDecidedAt: new Date(),
          returnAdminNote: note,
          status: "DELIVERED",
        },
      }),
      prisma.inquiry.update({
        where: { id: order.inquiryId },
        data: { status: "DELIVERED" },
      }),
    ]);
  }

  publishChange();

  try {
    notifyAsync({
      channel: "PANEL",
      recipient: order.inquiry.customerPhone,
      template: action === "approve" ? "RETURN_APPROVED" : "RETURN_REJECTED",
      message:
        action === "approve"
          ? `Sayın Müşterimiz, ${order.orderNo} numaralı siparişiniz için iade talebiniz onaylandı.`
          : `Sayın Müşterimiz, ${order.orderNo} numaralı siparişiniz için iade talebiniz kabul edilemedi. Gerekçe: ${note}`,
      relatedInquiryId: order.inquiryId,
    });
  } catch (err) {
    console.error("Return decision notification failed:", err);
  }

  return NextResponse.json({ ok: true, returnStatus: action === "approve" ? "APPROVED" : "REJECTED" });
}
