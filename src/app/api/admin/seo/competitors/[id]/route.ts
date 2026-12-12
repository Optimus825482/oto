import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";

const updateCompetitorSchema = z.object({
  name: z.string().trim().min(2, "Rakip adı en az 2 karakter olmalıdır.").optional(),
  domain: z.string().trim().min(1, "Domain zorunludur.").optional(),
  keywords: z
    .array(z.string())
    .max(10, "En fazla 10 kelime eklenebilir.")
    .optional(),
  notes: z
    .string()
    .trim()
    .max(500, "Not en fazla 500 karakter olabilir.")
    .nullable()
    .optional(),
});

function normalizeDomain(input: string): string {
  const raw = input.trim().toLowerCase();
  if (!raw) return "";
  const withProtocol = /^https?:\/\//.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withProtocol);
    if (!url.hostname.includes(".")) return "";
    return `${url.protocol}//${url.host}`;
  } catch {
    return "";
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }

  const parsed = updateCompetitorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Geçersiz güncelleme verisi.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  const existing = await prisma.seoCompetitor.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Rakip bulunamadı." }, { status: 404 });
  }

  const data = parsed.data;
  const updateData: Prisma.SeoCompetitorUpdateInput = {};

  if (data.name !== undefined) updateData.name = data.name;

  if (data.domain !== undefined) {
    const domain = normalizeDomain(data.domain);
    if (!domain) {
      return NextResponse.json(
        { error: "Geçerli bir domain girin. Örnek: rakip.com" },
        { status: 400 }
      );
    }
    const duplicate = await prisma.seoCompetitor.findUnique({ where: { domain } });
    if (duplicate && duplicate.id !== id) {
      return NextResponse.json(
        { error: "Bu domain zaten takip ediliyor." },
        { status: 409 }
      );
    }
    updateData.domain = domain;
  }

  if (data.keywords !== undefined) {
    updateData.keywords = Array.from(
      new Set(
        data.keywords
          .map((keyword) => keyword.trim())
          .filter((keyword) => keyword.length > 0)
      )
    );
  }

  if (data.notes !== undefined) {
    updateData.notes =
      data.notes && data.notes.length > 0 ? data.notes : null;
  }

  if (Object.keys(updateData).length === 0) {
    return NextResponse.json(
      { error: "Güncellenecek alan belirtilmedi." },
      { status: 400 }
    );
  }

  try {
    const competitor = await prisma.seoCompetitor.update({
      where: { id },
      data: updateData,
    });
    return NextResponse.json({ competitor });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Bu domain zaten takip ediliyor." },
        { status: 409 }
      );
    }
    throw err;
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const existing = await prisma.seoCompetitor.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Rakip bulunamadı." }, { status: 404 });
  }

  await prisma.seoCompetitor.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
