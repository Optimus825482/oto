import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { deriveReturnState } from "@/lib/returns";

export async function GET(req: Request) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const filter = (searchParams.get("status") ?? "ALL").toUpperCase();

  const orders = await prisma.order.findMany({
    where: {
      OR: [{ returnStatus: { not: null } }, { status: "RETURN_REQUESTED" }],
    },
    orderBy: [{ returnRequestedAt: "desc" }, { updatedAt: "desc" }],
    take: 300,
    select: {
      id: true,
      orderNo: true,
      customerPrice: true,
      status: true,
      paymentStatus: true,
      returnStatus: true,
      returnReason: true,
      returnRequestedAt: true,
      returnAdminNote: true,
      returnDecidedAt: true,
      updatedAt: true,
      inquiry: {
        select: {
          code: true,
          customerName: true,
          customerPhone: true,
          partCode: true,
        },
      },
    },
  });

  const items = orders
    .map((o) => ({
      id: o.id,
      orderNo: o.orderNo,
      amount: o.customerPrice,
      paymentStatus: o.paymentStatus,
      returnState: deriveReturnState(o),
      reason: o.returnReason,
      adminNote: o.returnAdminNote,
      requestedAt: o.returnRequestedAt ?? o.updatedAt,
      decidedAt: o.returnDecidedAt,
      code: o.inquiry.code,
      customerName: o.inquiry.customerName,
      customerPhone: o.inquiry.customerPhone,
      partCode: o.inquiry.partCode,
    }))
    .filter((i) => filter === "ALL" || i.returnState === filter);

  return NextResponse.json({
    items,
    counts: {
      REQUESTED: orders.filter((o) => deriveReturnState(o) === "REQUESTED").length,
      APPROVED: orders.filter((o) => deriveReturnState(o) === "APPROVED").length,
      REJECTED: orders.filter((o) => deriveReturnState(o) === "REJECTED").length,
      REFUNDED: orders.filter((o) => deriveReturnState(o) === "REFUNDED").length,
    },
  });
}
