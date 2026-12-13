import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { refundOrder } from "@/lib/checkout";

const refundSchema = z
  .object({
    /** Boş bırakılırsa kalan tutarın tamamı iade edilir. */
    amount: z.number().finite().positive("İade tutarı sıfırdan büyük olmalıdır.").optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

/**
 * İade: iyzico modunda gerçek iyzico iade API'si çağrılır (kısmi/tam),
 * test (mock) modunda yalnızca muhasebe kaydı yapılır. Tam iadede sipariş
 * kapatılır ve tedarikçi hakedişinden düşülür. Ayrıntılar: refundOrder().
 */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;

  const text = await req.text().catch(() => "");
  let body: unknown = {};
  if (text.trim()) {
    try {
      body = JSON.parse(text);
    } catch {
      return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
    }
  }
  const parsed = refundSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "İade bilgileri geçersiz." },
      { status: 400 }
    );
  }

  const actorId = auth.user.userId;

  try {
    const result = await refundOrder(id, {
      amount: parsed.data.amount,
      reason: parsed.data.reason,
      actorId,
      ip: req.headers.get("x-forwarded-for")?.split(",")[0].trim() || undefined,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    const { ok, ...rest } = result;
    return NextResponse.json({ ok, ...rest });
  } catch (err) {
    console.error("Refund failed:", err);
    return NextResponse.json({ error: "İade işlemi tamamlanamadı." }, { status: 500 });
  }
}
