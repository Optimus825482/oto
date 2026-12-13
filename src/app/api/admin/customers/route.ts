import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { aggregateCustomers } from "@/lib/customers";

const SCAN_LIMIT = 10_000;

export async function GET(req: Request) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();
  const type = searchParams.get("type") ?? "ALL"; // ALL | B2B | INDIVIDUAL
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "", 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(searchParams.get("limit") ?? "", 10) || 20)
  );

  const inquiries = await prisma.inquiry.findMany({
    orderBy: { createdAt: "desc" },
    take: SCAN_LIMIT,
    select: {
      code: true,
      customerName: true,
      customerPhone: true,
      customerEmail: true,
      partCode: true,
      status: true,
      createdAt: true,
      order: {
        select: {
          orderNo: true,
          customerPrice: true,
          status: true,
          paymentStatus: true,
          invoiceType: true,
          taxInfoJson: true,
        },
      },
    },
  });

  let customers = aggregateCustomers(inquiries);
  if (type === "B2B") customers = customers.filter((c) => c.isB2B);
  if (type === "INDIVIDUAL") customers = customers.filter((c) => !c.isB2B);
  if (q) {
    const qDigits = q.replace(/\D/g, "");
    customers = customers.filter(
      (c) =>
        (c.name ?? "").toLowerCase().includes(q) ||
        (c.email ?? "").toLowerCase().includes(q) ||
        (qDigits.length >= 3 && c.phone.replace(/\D/g, "").includes(qDigits)) ||
        c.history.some((h) => h.code.toLowerCase().includes(q))
    );
  }

  const total = customers.length;
  const totalRevenue = customers.reduce((sum, c) => sum + c.totalRevenue, 0);

  return NextResponse.json({
    items: customers.slice((page - 1) * limit, page * limit),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    totals: {
      customers: total,
      b2b: customers.filter((c) => c.isB2B).length,
      revenue: Math.round(totalRevenue * 100) / 100,
    },
  });
}
