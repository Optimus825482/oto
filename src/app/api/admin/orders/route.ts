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

  const orders = await prisma.order.findMany({
    orderBy: { createdAt: "desc" },
    skip,
    take,
    include: {
      inquiry: true,
      supplier: true,
      testLabRecord: true,
    },
  });

  return NextResponse.json({ orders });
}
