import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";

interface DashboardKpis {
  totalInquiries: number;
  newInquiries: number;
  awaitingQuotes: number;
  activeOrders: number;
  inTestLab: number;
  passedTests: number;
  totalRevenue: number;
  totalNetProfit: number;
}

/**
 * KPI'lar 6 toplu sorgu + tam tablo toplamı gerektirir. SSE her değişimde
 * dashboard'u yenilediği için 8 saniyelik bellek içi önbellek kullanılır;
 * böylece olay fırtınasında tekrar tekrar tam tablo taranmaz.
 */
const KPI_TTL_MS = 8_000;
let kpiCache: { data: DashboardKpis; expiresAt: number } | null = null;

async function loadKpis(): Promise<DashboardKpis> {
  if (kpiCache && kpiCache.expiresAt > Date.now()) return kpiCache.data;

  const [
    totalInquiries,
    newInquiries,
    awaitingQuotes,
    activeOrders,
    inTestLab,
    passedTests,
    revenueAgg,
  ] = await Promise.all([
    prisma.inquiry.count(),
    prisma.inquiry.count({ where: { status: "NEW" } }),
    prisma.inquiry.count({
      where: { status: { in: ["BROADCASTED", "QUOTES_RECEIVED"] } },
    }),
    // Aktif: ödeme alınmış, test/kargo sürecinde olan siparişler.
    prisma.order.count({
      where: {
        status: {
          in: [
            "PAID",
            "SUPPLIER_SHIPPED",
            "IN_TEST_LAB",
            "TEST_PASSED",
            "SHIPPED_TO_CUSTOMER",
          ],
        },
      },
    }),
    prisma.order.count({ where: { status: "IN_TEST_LAB" } }),
    prisma.testLabRecord.count({ where: { result: "PASS" } }),
    prisma.order.aggregate({
      _sum: {
        customerPrice: true,
        netProfit: true,
      },
    }),
  ]);

  const data: DashboardKpis = {
    totalInquiries,
    newInquiries,
    awaitingQuotes,
    activeOrders,
    inTestLab,
    passedTests,
    totalRevenue: revenueAgg._sum.customerPrice ?? 0,
    totalNetProfit: revenueAgg._sum.netProfit ?? 0,
  };

  kpiCache = { data, expiresAt: Date.now() + KPI_TTL_MS };
  return data;
}

export async function GET() {
  const auth = await requireRole(["ADMIN", "OPERATOR", "TECHNICIAN"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const [kpis, recentNotifications] = await Promise.all([
    loadKpis(),
    prisma.notificationLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  return NextResponse.json({ kpis, recentNotifications });
}
