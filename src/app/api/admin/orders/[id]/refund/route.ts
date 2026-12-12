import { publishChange } from "@/lib/events";
import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { roundMoney } from "@/lib/money";
import { notifyAsync } from "@/lib/adapters/notifications";

/**
 * İade onayı: emanet (escrow) tutarını iade eder, siparişi kapatır ve
 * tedarikçi hakedişinden düşer.
 *
 * NOT: Gerçek sağlayıcı (iyzico) iade çağrısı adapter'da henüz yok.
 * Mock/sandbox modda iade yalnızca muhasebe kaydı olarak işlenir;
 * canlıya geçişte provider.refund() eklenmelidir.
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
    include: { inquiry: true, supplier: true },
  });

  if (!order) {
    return NextResponse.json({ error: "Sipariş bulunamadı." }, { status: 404 });
  }
  if (order.status === "CANCELLED") {
    return NextResponse.json(
      { error: "Bu sipariş zaten iptal/iade edilmiş." },
      { status: 409 }
    );
  }
  if (order.paymentStatus === "REFUNDED") {
    return NextResponse.json(
      { error: "Bu siparişin ödemesi zaten iade edilmiş." },
      { status: 409 }
    );
  }
  if (order.paymentStatus === "PENDING") {
    return NextResponse.json(
      { error: "Ödemesi alınmamış sipariş iade edilemez." },
      { status: 409 }
    );
  }

  const refundAmount = roundMoney(order.customerPrice);
  const supplierDeduction = order.supplierId ? roundMoney(order.purchasePrice) : 0;

  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: order.id },
      data: { paymentStatus: "REFUNDED", status: "CANCELLED" },
    });
    await tx.inquiry.update({
      where: { id: order.inquiryId },
      data: { status: "CANCELLED" },
    });

    if (order.supplierId && supplierDeduction > 0) {
      // Aynı sipariş için ikinci kez düşüm yazılmasın.
      const existing = await tx.supplierLedgerEntry.findFirst({
        where: { orderId: order.id, type: "DEDUCTION_DEFECT" },
        select: { id: true },
      });
      if (!existing) {
        await tx.supplierLedgerEntry.create({
          data: {
            supplierId: order.supplierId,
            orderId: order.id,
            type: "DEDUCTION_DEFECT",
            amount: -supplierDeduction,
            description: `İade — ${order.orderNo}`,
            status: "SETTLED",
          },
        });
        await tx.supplierProfile.update({
          where: { id: order.supplierId },
          data: { balance: { decrement: supplierDeduction } },
        });
      }
    }
  });

  publishChange();

  try {
    notifyAsync({
      channel: "SMS",
      recipient: order.inquiry.customerPhone,
      template: "REFUND_COMPLETED",
      message: `Sayın Müşterimiz, ${order.orderNo} numaralı siparişinizin iadesi onaylandı. ${refundAmount.toLocaleString(
        "tr-TR"
      )} ₺ tutarındaki ödemeniz 3-5 iş günü içinde kartınıza yansıyacaktır.`,
      relatedInquiryId: order.inquiryId,
    });
  } catch (err) {
    console.error("Refund notification failed:", err);
  }

  return NextResponse.json({ ok: true, refundAmount, supplierDeduction });
}
