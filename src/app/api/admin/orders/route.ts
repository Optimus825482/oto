import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";

function getPagination(req?: Request) {
  const { searchParams } = new URL(req?.url ?? "http://localhost");
  const page = Math.max(
    1,
    Number.parseInt(searchParams.get("page") ?? "", 10) || 1
  );
  const limit = Math.min(
    200,
    Math.max(1, Number.parseInt(searchParams.get("limit") ?? "", 10) || 100)
  );
  return { skip: (page - 1) * limit, take: limit };
}

export async function GET(req: Request) {
  const auth = await requireRole(["ADMIN", "OPERATOR", "TECHNICIAN"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { skip, take } = getPagination(req);
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim();

  const orders = await prisma.order.findMany({
    ...(q
      ? {
          where: {
            OR: [
              { orderNo: { contains: q, mode: "insensitive" } },
              { inquiry: { code: { contains: q, mode: "insensitive" } } },
              { inquiry: { partCode: { contains: q, mode: "insensitive" } } },
            ],
          },
        }
      : {}),
    orderBy: { createdAt: "desc" },
    skip,
    take,
    include: {
      inquiry: true,
      supplier: true,
      testLabRecord: true,
    },
  });

  if (auth.user.role === "TECHNICIAN") {
    const sanitized = orders.map((order) => ({
      ...order,
      customerPrice: 0,
      purchasePrice: 0,
      shippingCost: 0,
      netProfit: 0,
      deliveryAddress: null,
      taxInfoJson: null,
      inquiry: {
        ...order.inquiry,
        customerName: null,
        customerPhone: "",
        customerEmail: null,
      },
      supplier: order.supplier
        ? {
            ...order.supplier,
            iban: null,
            taxNumber: null,
            balance: 0,
          }
        : null,
    }));
    return NextResponse.json({ orders: sanitized });
  }

  return NextResponse.json({ orders });
}
