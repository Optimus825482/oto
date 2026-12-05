import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { normalizePartCode } from "@/lib/vin";
import { stockItemSchema } from "../schema";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, context: Context) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const parsed = stockItemSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }
  const { id } = await context.params;
  const { count } = await prisma.stockItem.updateMany({
    where: { id },
    data: {
      ...parsed.data,
      notes: parsed.data.notes || null,
      normalizedCode: normalizePartCode(parsed.data.oemCode),
    },
  });
  if (!count) return NextResponse.json({ error: "Stok kaydı bulunamadı." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, context: Context) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { id } = await context.params;
  const { count } = await prisma.stockItem.deleteMany({ where: { id } });
  if (!count) return NextResponse.json({ error: "Stok kaydı bulunamadı." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
