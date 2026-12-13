import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";

interface OverviewData {
  kpis: {
    newInquiries: number;
    activeOrders: number;
    awaitingQuotes: number;
    inTestLab: number;
    products: number;
    activeProducts: number;
    suppliers: number;
    pendingInvoices: number;
    revenue: number;
    netProfit: number;
    pageViews7d: number;
    productClicks7d: number;
    liveVisitors: number;
    todayUnique: number;
  };
  recentInquiries: {
    code: string;
    partCode: string | null;
    brand: string | null;
    status: string;
    createdAt: Date;
  }[];
  recentNotifications: {
    id: string;
    channel: string;
    template: string;
    recipient: string;
    createdAt: Date;
  }[];
  /** Son 7 günün günlük ziyaret/talep serisi (grafik için). */
  trend: { date: string; pageViews: number; inquiries: number }[];
  /** Bugünün 24 saatlik kova serisi (00:00 → 23:00, boş saatler 0). */
  trendToday: { hour: number; pageViews: number; inquiries: number }[];
  /** Son 30 dakikanın 5 dakikalık 6 kovası; bucket "HH:mm" başlangıç etiketi. */
  trendLive: { bucket: string; pageViews: number }[];
}

/** Kontrol paneli tek istekte dolar; sayaçlar 10 sn önbelleklenir. */
const TTL_MS = 5_000;
let cache: { data: OverviewData; expiresAt: number } | null = null;

async function loadOverview(): Promise<OverviewData> {
  if (cache && cache.expiresAt > Date.now()) return cache.data;

  const now = new Date();
  const since7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const since5m = new Date(now.getTime() - 5 * 60 * 1000);
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const activeStatuses = [
    "PAID",
    "SUPPLIER_SHIPPED",
    "IN_TEST_LAB",
    "TEST_PASSED",
    "SHIPPED_TO_CUSTOMER",
  ] as const;

  const start7d = new Date(now);
  start7d.setDate(start7d.getDate() - 6);
  start7d.setHours(0, 0, 0, 0);

  // Anlık seri: 5 dakikalık kovalar, son 6 kova (30 dk) — şu anki kovada biter.
  const liveBucketMs = 5 * 60 * 1000;
  const currentLiveBucket =
    Math.floor(now.getTime() / liveBucketMs) * liveBucketMs;
  const liveStart = new Date(currentLiveBucket - 5 * liveBucketMs);

  const [
    newInquiries,
    activeOrders,
    awaitingQuotes,
    inTestLab,
    products,
    activeProducts,
    suppliers,
    pendingInvoices,
    revenueAgg,
    pageViews7d,
    productClicks7d,
    liveSessions,
    todaySessions,
    recentInquiries,
    recentNotifications,
    viewRows,
    inquiryRows,
    todayViewRows,
    todayInquiryRows,
    liveViewRows,
  ] = await Promise.all([
    prisma.inquiry.count({ where: { status: "NEW" } }),
    prisma.order.count({ where: { status: { in: [...activeStatuses] } } }),
    prisma.inquiry.count({
      where: { status: { in: ["BROADCASTED", "QUOTES_RECEIVED"] } },
    }),
    prisma.order.count({ where: { status: "IN_TEST_LAB" } }),
    prisma.product.count(),
    prisma.product.count({ where: { isActive: true } }),
    prisma.supplierProfile.count(),
    prisma.order.count({ where: { invoiceNo: null } }),
    prisma.order.aggregate({
      _sum: { customerPrice: true, netProfit: true },
    }),
    prisma.analyticsEvent.count({
      where: { type: "PAGE_VIEW", createdAt: { gte: since7d } },
    }),
    prisma.analyticsEvent.count({
      where: { type: "PRODUCT_CLICK", createdAt: { gte: since7d } },
    }),
    prisma.analyticsEvent.findMany({
      where: { type: "PAGE_VIEW", createdAt: { gte: since5m } },
      distinct: ["sessionId"],
      select: { sessionId: true },
    }),
    prisma.analyticsEvent.findMany({
      where: { type: "PAGE_VIEW", createdAt: { gte: startOfDay } },
      distinct: ["sessionId"],
      select: { sessionId: true },
    }),
    prisma.inquiry.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        code: true,
        partCode: true,
        brand: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.notificationLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        channel: true,
        template: true,
        recipient: true,
        createdAt: true,
      },
    }),
    prisma.analyticsEvent.findMany({
      where: { type: "PAGE_VIEW", createdAt: { gte: start7d } },
      select: { createdAt: true },
    }),
    prisma.inquiry.findMany({
      where: { createdAt: { gte: start7d } },
      select: { createdAt: true },
    }),
    prisma.analyticsEvent.findMany({
      where: { type: "PAGE_VIEW", createdAt: { gte: startOfDay } },
      select: { createdAt: true },
    }),
    prisma.inquiry.findMany({
      where: { createdAt: { gte: startOfDay } },
      select: { createdAt: true },
    }),
    prisma.analyticsEvent.findMany({
      where: { type: "PAGE_VIEW", createdAt: { gte: liveStart } },
      select: { createdAt: true },
    }),
  ]);

  const dayKey = (date: Date) => date.toISOString().slice(0, 10);
  const buckets = new Map<string, { pageViews: number; inquiries: number }>();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date(now);
    day.setDate(day.getDate() - offset);
    buckets.set(dayKey(day), { pageViews: 0, inquiries: 0 });
  }
  for (const row of viewRows) {
    const bucket = buckets.get(dayKey(row.createdAt));
    if (bucket) bucket.pageViews += 1;
  }
  for (const row of inquiryRows) {
    const bucket = buckets.get(dayKey(row.createdAt));
    if (bucket) bucket.inquiries += 1;
  }
  const trend = Array.from(buckets.entries()).map(([date, value]) => ({
    date,
    ...value,
  }));

  const trendToday = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    pageViews: 0,
    inquiries: 0,
  }));
  for (const row of todayViewRows) {
    trendToday[row.createdAt.getHours()].pageViews += 1;
  }
  for (const row of todayInquiryRows) {
    trendToday[row.createdAt.getHours()].inquiries += 1;
  }

  const timeLabel = (date: Date) =>
    `${String(date.getHours()).padStart(2, "0")}:${String(
      date.getMinutes()
    ).padStart(2, "0")}`;
  const trendLive = Array.from({ length: 6 }, (_, index) => ({
    bucket: timeLabel(new Date(liveStart.getTime() + index * liveBucketMs)),
    pageViews: 0,
  }));
  for (const row of liveViewRows) {
    const index = Math.floor(
      (row.createdAt.getTime() - liveStart.getTime()) / liveBucketMs
    );
    if (index >= 0 && index < trendLive.length) {
      trendLive[index].pageViews += 1;
    }
  }

  const data: OverviewData = {
    kpis: {
      newInquiries,
      activeOrders,
      awaitingQuotes,
      inTestLab,
      products,
      activeProducts,
      suppliers,
      pendingInvoices,
      revenue: revenueAgg._sum.customerPrice ?? 0,
      netProfit: revenueAgg._sum.netProfit ?? 0,
      pageViews7d,
      productClicks7d,
      liveVisitors: liveSessions.length,
      todayUnique: todaySessions.length,
    },
    recentInquiries,
    recentNotifications,
    trend,
    trendToday,
    trendLive,
  };

  cache = { data, expiresAt: Date.now() + TTL_MS };
  return data;
}

export async function GET() {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  return NextResponse.json(await loadOverview());
}
