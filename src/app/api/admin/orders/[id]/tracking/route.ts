import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { CargoProviderError, getTrackingFor } from "@/lib/adapters/cargo";

export const dynamic = "force-dynamic";

/**
 * Sipariş kargo takibi.
 * GET /api/admin/orders/:id/tracking?direction=outbound|inbound
 * direction verilmezse müşteriye giden gönderi, yoksa merkeze gelen sorgulanır.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const directionParam = new URL(req.url).searchParams.get("direction");
  if (directionParam && directionParam !== "outbound" && directionParam !== "inbound") {
    return NextResponse.json(
      { error: "direction yalnızca 'outbound' veya 'inbound' olabilir." },
      { status: 400 }
    );
  }

  const order = await prisma.order.findUnique({
    where: { id },
    select: {
      id: true,
      orderNo: true,
      inboundTrackingNo: true,
      outboundTrackingNo: true,
    },
  });
  if (!order) {
    return NextResponse.json({ error: "Sipariş bulunamadı." }, { status: 404 });
  }

  const direction =
    directionParam ?? (order.outboundTrackingNo ? "outbound" : "inbound");
  const trackingNo =
    direction === "outbound" ? order.outboundTrackingNo : order.inboundTrackingNo;
  if (!trackingNo) {
    return NextResponse.json(
      { error: "Bu sipariş için henüz kargo takip numarası yok." },
      { status: 404 }
    );
  }

  try {
    const tracking = await getTrackingFor(trackingNo);
    return NextResponse.json({ orderNo: order.orderNo, direction, tracking });
  } catch (err) {
    if (err instanceof CargoProviderError) {
      return NextResponse.json({ error: err.message }, { status: 502 });
    }
    console.error("[KARGO] takip sorgusu hatası:", err);
    return NextResponse.json({ error: "Kargo takip bilgisi alınamadı." }, { status: 500 });
  }
}
