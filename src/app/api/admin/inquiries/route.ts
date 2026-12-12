import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findStockByCodes } from "@/lib/stock";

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
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { skip, take } = getPagination(req);

  const inquiries = await prisma.inquiry.findMany({
    orderBy: { createdAt: "desc" },
    skip,
    take,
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
    },
  });

  const stock = await findStockByCodes(
    inquiries.map((i) => i.normalizedPartCode ?? "")
  );

  return NextResponse.json({
    inquiries: inquiries.map((i) => ({
      ...i,
      stock: stock.get(i.normalizedPartCode ?? "") ?? null,
    })),
  });
}
