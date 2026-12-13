import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import {
  CLEANUP_KEYS,
  CONFIRM_PHRASE,
  getCleanupPreview,
  runCleanup,
} from "@/lib/test-data-cleanup";

export const dynamic = "force-dynamic";

/** GET — silinecek kayıtların önizlemesi (yalnızca ADMIN). */
export async function GET() {
  const auth = await requireRole(["ADMIN"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  return NextResponse.json({
    preview: await getCleanupPreview(),
    confirmPhrase: CONFIRM_PHRASE,
  });
}

const bodySchema = z.object({
  categories: z.array(z.enum(CLEANUP_KEYS as [string, ...string[]])).min(1, "En az bir kategori seçin."),
  confirm: z.string(),
  acknowledgeReal: z.boolean().optional(),
});

/** POST — temizliği çalıştırır. Geri dönüşü yoktur. */
export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Geçersiz istek." },
      { status: 400 }
    );
  }
  if (parsed.data.confirm.trim() !== CONFIRM_PHRASE) {
    return NextResponse.json(
      { error: `Onay için "${CONFIRM_PHRASE}" yazmalısınız.` },
      { status: 400 }
    );
  }
  const keys = parsed.data.categories as (typeof CLEANUP_KEYS)[number][];

  const before = await getCleanupPreview();
  if (
    keys.includes("inquiries") &&
    (before.real.payments > 0 || before.real.invoices > 0) &&
    !parsed.data.acknowledgeReal
  ) {
    return NextResponse.json(
      {
        error: `Gerçek ödeme (${before.real.payments}) veya canlı e-fatura (${before.real.invoices}) kaydı var. Silmek için ayrıca onaylamalısınız.`,
        needsRealAck: true,
      },
      { status: 409 }
    );
  }

  let deleted: Record<string, number>;
  try {
    deleted = await runCleanup(keys);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Temizlik başarısız oldu; hiçbir kayıt silinmedi." },
      { status: 400 }
    );
  }

  await recordAudit({
    actor: auth.user,
    action: "TEST_DATA_CLEANUP",
    entity: "System",
    after: { categories: keys, deleted, realAcknowledged: !!parsed.data.acknowledgeReal },
    request: req,
  });

  return NextResponse.json({ ok: true, deleted });
}
