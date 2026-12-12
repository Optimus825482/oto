import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSeoSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const updateAnalyticsSchema = z.object({
  seoTitle: z
    .string()
    .trim()
    .max(70, "Meta başlık en fazla 70 karakter olabilir.")
    .optional(),
  seoDescription: z
    .string()
    .trim()
    .max(160, "Meta açıklama en fazla 160 karakter olabilir.")
    .optional(),
  seoKeywords: z
    .string()
    .trim()
    .max(250, "Anahtar kelimeler en fazla 250 karakter olabilir.")
    .optional(),
  gaMeasurementId: z
    .string()
    .trim()
    .regex(
      /^$|^G-[A-Z0-9]{6,}$/i,
      "GA4 Measurement ID G-XXXXXXX biçiminde olmalıdır."
    )
    .optional(),
  searchConsoleVerification: z
    .string()
    .trim()
    .max(200, "Search Console doğrulama kodu en fazla 200 karakter olabilir.")
    .optional(),
});

export async function GET() {
  const auth = await requireRole(["ADMIN"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const [seo, products, activeProducts, inquiries, orders, deliveredOrders] =
    await Promise.all([
      getSeoSettings(),
      prisma.product.count(),
      prisma.product.count({ where: { isActive: true } }),
      prisma.inquiry.count(),
      prisma.order.count(),
      prisma.order.count({ where: { status: "DELIVERED" } }),
    ]);

  return NextResponse.json({
    seo,
    summary: { products, activeProducts, inquiries, orders, deliveredOrders },
  });
}

export async function PATCH(req: Request) {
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

  const parsed = updateAnalyticsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Geçersiz SEO ayarı.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  try {
    await prisma.systemSetting.upsert({
      where: { id: "default" },
      create: { id: "default", ...parsed.data },
      update: parsed.data,
    });
  } catch {
    return NextResponse.json(
      { error: "SEO ayarları kaydedilemedi. Lütfen tekrar deneyin." },
      { status: 500 }
    );
  }

  const seo = await getSeoSettings();
  return NextResponse.json({ seo });
}
