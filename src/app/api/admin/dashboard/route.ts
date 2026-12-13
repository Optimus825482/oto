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
      where: {
        paymentStatus: { in: ["ESCROW_HELD", "RELEASED"] },
        status: { not: "CANCELLED" },
      },
      _sum: {
        customerPrice: true,
        netProfit: true,
        refundedAmount: true,
      },
    }),
  ]);

  const refundedTotal = revenueAgg._sum.refundedAmount ?? 0;
  const data: DashboardKpis = {
    totalInquiries,
    newInquiries,
    awaitingQuotes,
    activeOrders,
    inTestLab,
    passedTests,
    totalRevenue: Math.max(0, (revenueAgg._sum.customerPrice ?? 0) - refundedTotal),
    totalNetProfit: (revenueAgg._sum.netProfit ?? 0) - refundedTotal,
  };

  kpiCache = { data, expiresAt: Date.now() + KPI_TTL_MS };
  return data;
}

export interface DashboardAlerts {
  pendingTests: { count: number; stale: number };
  delayedCargo: { count: number; items: { orderNo: string; status: string; days: number }[] };
  lowStock: { count: number; items: { name: string; quantity: number }[] };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const ALERT_THRESHOLDS = {
  testStaleDays: 2,
  inboundCargoDays: 3,
  outboundCargoDays: 5,
  lowStockQty: 2,
} as const;

async function loadAlerts(): Promise<DashboardAlerts> {
  const now = Date.now();
  const ago = (days: number) => new Date(now - days * DAY_MS);

  const [pendingTests, staleTests, delayedOrders, lowStockCount, lowStockItems] =
    await Promise.all([
      prisma.order.count({ where: { status: "IN_TEST_LAB" } }),
      prisma.order.count({
        where: {
          status: "IN_TEST_LAB",
          updatedAt: { lt: ago(ALERT_THRESHOLDS.testStaleDays) },
        },
      }),
      prisma.order.findMany({
        where: {
          OR: [
            {
              status: "SUPPLIER_SHIPPED",
              updatedAt: { lt: ago(ALERT_THRESHOLDS.inboundCargoDays) },
            },
            {
              status: "SHIPPED_TO_CUSTOMER",
              updatedAt: { lt: ago(ALERT_THRESHOLDS.outboundCargoDays) },
            },
          ],
        },
        orderBy: { updatedAt: "asc" },
        take: 10,
        select: { orderNo: true, status: true, updatedAt: true },
      }),
      prisma.product.count({
        where: { isActive: true, stockQty: { lte: ALERT_THRESHOLDS.lowStockQty } },
      }),
      prisma.product.findMany({
        where: { isActive: true, stockQty: { lte: ALERT_THRESHOLDS.lowStockQty } },
        orderBy: { stockQty: "asc" },
        take: 5,
        select: { name: true, stockQty: true },
      }),
    ]);

  return {
    pendingTests: { count: pendingTests, stale: staleTests },
    delayedCargo: {
      count: delayedOrders.length,
      items: delayedOrders.map((o) => ({
        orderNo: o.orderNo,
        status: o.status,
        days: Math.floor((now - o.updatedAt.getTime()) / DAY_MS),
      })),
    },
    lowStock: {
      count: lowStockCount,
      items: lowStockItems.map((p) => ({ name: p.name, quantity: p.stockQty })),
    },
  };
}

export async function GET() {
  const auth = await requireRole(["ADMIN", "OPERATOR", "TECHNICIAN"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const [kpis, alerts, recentNotifications] = await Promise.all([
    loadKpis(),
    loadAlerts().catch((err) => {
      console.error("Dashboard alerts failed:", err);
      return null;
    }),
    prisma.notificationLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  return NextResponse.json({ kpis, alerts, recentNotifications });
}
