import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const MAX_PAGE_SIZE = 100;

/**
 * GET /api/admin/audit — denetim kaydı listesi (yalnızca ADMIN).
 * Sorgu: page, pageSize, action, entity, entityId, actor (e-posta parçası), q, from, to (ISO tarih)
 */
export async function GET(req: Request) {
  const auth = await requireRole(["ADMIN"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const url = new URL(req.url);
  const sp = url.searchParams;
  const page = Math.max(1, Number.parseInt(sp.get("page") || "1", 10) || 1);
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, Number.parseInt(sp.get("pageSize") || "50", 10) || 50)
  );

  const where: Prisma.AuditLogWhereInput = {};
  const action = sp.get("action")?.trim();
  const entity = sp.get("entity")?.trim();
  const entityId = sp.get("entityId")?.trim();
  const actor = sp.get("actor")?.trim();
  const q = sp.get("q")?.trim();
  const from = sp.get("from");
  const to = sp.get("to");

  if (action) where.action = action;
  if (entity) where.entity = entity;
  if (entityId) where.entityId = entityId;
  if (actor) where.actorEmail = { contains: actor, mode: "insensitive" };
  if (q) {
    where.OR = [
      { action: { contains: q, mode: "insensitive" } },
      { entity: { contains: q, mode: "insensitive" } },
      { entityId: { contains: q, mode: "insensitive" } },
      { actorEmail: { contains: q, mode: "insensitive" } },
      { ip: { contains: q } },
    ];
  }
  const createdAt: Prisma.DateTimeFilter = {};
  const fromDate = from ? new Date(from) : null;
  const toDate = to ? new Date(to) : null;
  if (fromDate && !Number.isNaN(fromDate.getTime())) createdAt.gte = fromDate;
  if (toDate && !Number.isNaN(toDate.getTime())) createdAt.lte = toDate;
  if (createdAt.gte || createdAt.lte) where.createdAt = createdAt;

  const [total, items, actions] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.auditLog.groupBy({
      by: ["action"],
      _count: { _all: true },
      orderBy: { action: "asc" },
    }),
  ]);

  return NextResponse.json({
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    actions: actions.map((a) => ({ action: a.action, count: a._count._all })),
  });
}
