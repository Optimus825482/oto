import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getGrowthToolSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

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

const createCompetitorSchema = z.object({
  name: z.string().trim().min(2, "Rakip adı en az 2 karakter olmalıdır."),
  domain: z.string().trim().min(1, "Domain zorunludur."),
  keywords: z.array(z.string()).max(10, "En fazla 10 kelime eklenebilir.").default([]),
  notes: z
    .string()
    .trim()
    .max(500, "Not en fazla 500 karakter olabilir.")
    .optional(),
});

export async function GET() {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const [competitors, settings] = await Promise.all([
    prisma.seoCompetitor.findMany({
      orderBy: [
        { lastCheckedAt: { sort: "desc", nulls: "last" } },
        { createdAt: "desc" },
      ],
    }),
    getGrowthToolSettings(),
  ]);

  return NextResponse.json({
    competitors,
    serpConfigured: Boolean(settings.serpApiKey),
  });
}

export async function POST(req: Request) {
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

  const parsed = createCompetitorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Geçersiz rakip verisi.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const domain = normalizeDomain(parsed.data.domain);
  if (!domain) {
    return NextResponse.json(
      { error: "Geçerli bir domain girin. Örnek: rakip.com" },
      { status: 400 }
    );
  }

  const keywords = Array.from(
    new Set(
      parsed.data.keywords
        .map((keyword) => keyword.trim())
        .filter((keyword) => keyword.length > 0)
    )
  );

  const existing = await prisma.seoCompetitor.findUnique({ where: { domain } });
  if (existing) {
    return NextResponse.json(
      { error: "Bu domain zaten takip ediliyor." },
      { status: 409 }
    );
  }

  const competitor = await prisma.seoCompetitor.create({
    data: {
      name: parsed.data.name,
      domain,
      keywords,
      notes: parsed.data.notes && parsed.data.notes.length > 0 ? parsed.data.notes : null,
    },
  });

  return NextResponse.json({ competitor }, { status: 201 });
}
