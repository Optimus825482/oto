import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function clampDays(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "7", 10);
  if (Number.isNaN(parsed)) return 7;
  return Math.min(Math.max(parsed, 1), 90);
}

export async function GET(req: Request) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const days = clampDays(searchParams.get("days"));
  const requestedPath = searchParams.get("path");
  const path =
    requestedPath && requestedPath.startsWith("/") && requestedPath.length <= 200
      ? requestedPath
      : "/";

  const since = startOfDay(new Date(Date.now() - (days - 1) * DAY_MS));
  const range = { createdAt: { gte: since } };

  const [
    pageViews,
    uniqueSessionRows,
    clicks,
    productClicks,
    inquiryStarts,
    inquiries,
    dailyRows,
    topPageRows,
    topProductRows,
    referrerRows,
    deviceRows,
    heatmapRows,
    topElementRows,
    pathRows,
  ] = await Promise.all([
    prisma.analyticsEvent.count({ where: { type: "PAGE_VIEW", ...range } }),
    prisma.analyticsEvent.findMany({
      where: range,
      distinct: ["sessionId"],
      select: { sessionId: true },
    }),
    prisma.analyticsEvent.count({ where: { type: "CLICK", ...range } }),
    prisma.analyticsEvent.count({ where: { type: "PRODUCT_CLICK", ...range } }),
    prisma.analyticsEvent.count({ where: { type: "INQUIRY_START", ...range } }),
    prisma.analyticsEvent.count({ where: { type: "INQUIRY_CREATED", ...range } }),
    prisma.analyticsEvent.findMany({
      where: {
        ...range,
        type: { in: ["PAGE_VIEW", "PRODUCT_CLICK", "INQUIRY_CREATED"] },
      },
      select: { type: true, createdAt: true },
    }),
    prisma.analyticsEvent.groupBy({
      by: ["path"],
      where: { type: "PAGE_VIEW", ...range },
      _count: { _all: true },
      orderBy: { _count: { path: "desc" } },
      take: 10,
    }),
    prisma.analyticsEvent.groupBy({
      by: ["label"],
      where: { type: "PRODUCT_CLICK", label: { not: null }, ...range },
      _count: { _all: true },
      orderBy: { _count: { label: "desc" } },
      take: 10,
    }),
    prisma.analyticsEvent.groupBy({
      by: ["referrerHost"],
      where: { type: "PAGE_VIEW", ...range },
      _count: { _all: true },
      orderBy: { _count: { referrerHost: "desc" } },
      take: 8,
    }),
    prisma.analyticsEvent.groupBy({
      by: ["device"],
      where: { type: "PAGE_VIEW", ...range },
      _count: { _all: true },
      orderBy: { _count: { device: "desc" } },
    }),
    prisma.analyticsEvent.findMany({
      where: {
        type: "CLICK",
        path,
        xPct: { not: null },
        yPct: { not: null },
        ...range,
      },
      select: { xPct: true, yPct: true },
    }),
    prisma.analyticsEvent.groupBy({
      by: ["label"],
      where: { type: "CLICK", path, label: { not: null }, ...range },
      _count: { _all: true },
      orderBy: { _count: { label: "desc" } },
      take: 10,
    }),
    prisma.analyticsEvent.groupBy({
      by: ["path"],
      where: { type: { in: ["CLICK", "PAGE_VIEW"] } },
      _count: { _all: true },
      orderBy: { _count: { path: "desc" } },
      take: 100,
    }),
  ]);

  // Günlük seriyi boş günler 0 olacak şekilde JS'te doldur.
  const dailyMap = new Map<
    string,
    { date: string; pageViews: number; productClicks: number; inquiries: number }
  >();
  for (let i = 0; i < days; i += 1) {
    const date = new Date(since.getTime() + i * DAY_MS);
    const key = dayKey(date);
    dailyMap.set(key, { date: key, pageViews: 0, productClicks: 0, inquiries: 0 });
  }
  for (const row of dailyRows) {
    const bucket = dailyMap.get(dayKey(row.createdAt));
    if (!bucket) continue;
    if (row.type === "PAGE_VIEW") bucket.pageViews += 1;
    else if (row.type === "PRODUCT_CLICK") bucket.productClicks += 1;
    else if (row.type === "INQUIRY_CREATED") bucket.inquiries += 1;
  }

  // Isı haritası: 24x14 ızgara, sadece dolu binler.
  const bins = new Map<string, { x: number; y: number; count: number }>();
  for (const row of heatmapRows) {
    if (row.xPct === null || row.yPct === null) continue;
    const x = Math.min(Math.max(Math.floor((row.xPct / 100) * 24), 0), 23);
    const y = Math.min(Math.max(Math.floor((row.yPct / 100) * 14), 0), 13);
    const key = `${x}:${y}`;
    const bin = bins.get(key);
    if (bin) bin.count += 1;
    else bins.set(key, { x, y, count: 1 });
  }

  return NextResponse.json({
    totals: {
      pageViews,
      uniqueSessions: uniqueSessionRows.length,
      clicks,
      productClicks,
      inquiryStarts,
      inquiries,
    },
    daily: Array.from(dailyMap.values()),
    topPages: topPageRows.map((row) => ({
      path: row.path,
      views: row._count._all,
    })),
    topProducts: topProductRows.map((row) => ({
      label: row.label ?? "—",
      clicks: row._count._all,
    })),
    referrers: referrerRows.map((row) => ({
      host: row.referrerHost || "doğrudan",
      views: row._count._all,
    })),
    devices: deviceRows.map((row) => ({
      device: row.device || "Bilinmiyor",
      views: row._count._all,
    })),
    funnel: [
      { step: "Sayfa Görüntüleme", count: pageViews },
      { step: "Ürün İnceleme", count: productClicks },
      { step: "Talep Başlatma", count: inquiryStarts },
      { step: "Talep Oluşturma", count: inquiries },
    ],
    heatmap: Array.from(bins.values()),
    topElements: topElementRows.map((row) => ({
      label: row.label ?? "—",
      count: row._count._all,
    })),
    paths: pathRows.map((row) => row.path),
  });
}
