import { NextResponse } from "next/server";
import { ALL_ROLES, SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recordAudit } from "@/lib/audit";

/** Tüm cihazlardaki oturumları kapatır (tokenVersion artırılır) ve bu çerezi siler. */
export async function POST(req: Request) {
  const auth = await requireRole(ALL_ROLES);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  await prisma.user.update({
    where: { id: auth.user.userId },
    data: { tokenVersion: { increment: 1 } },
  });
  await recordAudit({
    actor: { userId: auth.user.userId, email: auth.user.email, role: auth.user.role },
    action: "LOGOUT_ALL_SESSIONS",
    entity: "User",
    entityId: auth.user.userId,
    request: req,
  });

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", { ...SESSION_COOKIE_OPTIONS, maxAge: 0 });
  return response;
}
