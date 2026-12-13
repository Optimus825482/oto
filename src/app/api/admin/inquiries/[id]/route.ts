import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findStockByCodes } from "@/lib/stock";

/** Tek talep detayı: teklifler, sipariş, bildirimler, ödemeler ve işlem geçmişi. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { id } = await params;

  const inquiry = await prisma.inquiry.findUnique({
    where: { id },
    include: {
      offers: {
        orderBy: { purchasePrice: "asc" },
        include: {
          supplier: {
            select: {
              id: true,
              companyName: true,
              city: true,
              rating: true,
              totalDelivered: true,
              defectCount: true,
            },
          },
        },
      },
      order: true,
      notifications: { orderBy: { createdAt: "desc" }, take: 100 },
      payments: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          amount: true,
          provider: true,
          status: true,
          createdAt: true,
          expiresAt: true,
        },
      },
    },
  });
  if (!inquiry) {
    return NextResponse.json({ error: "Talep bulunamadı." }, { status: 404 });
  }

  const entityIds = [inquiry.id, inquiry.order?.id].filter(
    (v): v is string => Boolean(v)
  );
  const [stock, history] = await Promise.all([
    findStockByCodes([inquiry.normalizedPartCode ?? ""]),
    prisma.auditLog.findMany({
      where: { entityId: { in: entityIds } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        action: true,
        entity: true,
        actorEmail: true,
        actorRole: true,
        createdAt: true,
      },
    }),
  ]);

  return NextResponse.json({
    inquiry: {
      ...inquiry,
      stock: stock.get(inquiry.normalizedPartCode ?? "") ?? null,
    },
    history,
  });
}
