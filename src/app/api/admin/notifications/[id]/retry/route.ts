import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { retryNotification } from "@/lib/adapters/notifications";

export const dynamic = "force-dynamic";

/** POST /api/admin/notifications/:id/retry — başarısız/sandbox SMS veya WhatsApp bildirimini yeniden gönderir. */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await params;
  const result = await retryNotification(id);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  await recordAudit({
    actor: auth.user,
    action: "NOTIFICATION_RETRY",
    entity: "NotificationLog",
    entityId: id,
    before: { status: result.previousStatus },
    after: {
      status: result.notification.status,
      errorMessage: result.notification.errorMessage,
      retryCount: result.notification.retryCount,
    },
    request: req,
  });

  return NextResponse.json({
    notification: result.notification,
    delivered: result.notification.status === "SENT",
  });
}
