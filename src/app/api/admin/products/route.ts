import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { PartCategory, type Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { roundMoney } from "@/lib/money";
import { normalizePartCode } from "@/lib/vin";
import { saveImagesFromDataUrls } from "@/lib/images";
import {
  productCreateSchema,
  slugify,
} from "@/lib/products";

const VALID_CATEGORIES = new Set<string>(Object.values(PartCategory));
const MAX_PRODUCT_IMAGES = 4;

/** Sayaçlar 10 sn önbelleklenir (her sayfa geçişinde 4 tam tablo taraması yerine). */
let statsCache: {
  data: {
    totalAll: number;
    activeCount: number;
    featuredCount: number;
    outOfStock: number;
  };
  expiresAt: number;
} | null = null;

async function getProductStats() {
  if (statsCache && statsCache.expiresAt > Date.now()) return statsCache.data;
  const [totalAll, activeCount, featuredCount, outOfStock] = await Promise.all([
    prisma.product.count(),
    prisma.product.count({ where: { isActive: true } }),
    prisma.product.count({ where: { isFeatured: true } }),
    prisma.product.count({ where: { stockQty: 0 } }),
  ]);
  const data = { totalAll, activeCount, featuredCount, outOfStock };
  statsCache = { data, expiresAt: Date.now() + 10_000 };
  return data;
}

export async function GET(req: Request) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const category = searchParams.get("category")?.trim().toUpperCase() || "";
  const status = searchParams.get("status")?.trim().toLowerCase() || "all";
  const featuredOnly = searchParams.get("featured") === "true";

  const page = Math.max(
    1,
    Number.parseInt(searchParams.get("page") ?? "", 10) || 1
  );
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(searchParams.get("limit") ?? "", 10) || 25)
  );

  const where: Prisma.ProductWhereInput = {};

  if (status === "active") where.isActive = true;
  if (status === "inactive") where.isActive = false;
  if (category && category !== "ALL" && VALID_CATEGORIES.has(category)) {
    where.category = category as PartCategory;
  }
  if (featuredOnly) where.isFeatured = true;
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { oemCode: { contains: q, mode: "insensitive" } },
      { brand: { contains: q, mode: "insensitive" } },
    ];
  }

  const [items, total, stats] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.product.count({ where }),
    getProductStats(),
  ]);

  return NextResponse.json({
    items,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    stats,
  });
}

async function uniqueSlug(base: string): Promise<string> {
  const root = slugify(base) || "urun";
  let candidate = root;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const exists = await prisma.product.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!exists) return candidate;
    candidate = `${root}-${crypto.randomBytes(3).toString("hex")}`;
  }
  return `${root}-${crypto.randomBytes(6).toString("hex")}`;
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => null);
  const parsed = productCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Geçersiz ürün verisi." },
      { status: 400 }
    );
  }

  const raw = body as { imageDataUrls?: unknown } | null;
  const imageDataUrls = Array.isArray(raw?.imageDataUrls)
    ? (raw!.imageDataUrls as string[])
    : [];

  if (imageDataUrls.length > MAX_PRODUCT_IMAGES) {
    return NextResponse.json(
      { error: `En fazla ${MAX_PRODUCT_IMAGES} görsel yükleyebilirsiniz.` },
      { status: 400 }
    );
  }

  let imageUrls: string[] = [];
  if (imageDataUrls.length > 0) {
    try {
      imageUrls = await saveImagesFromDataUrls(
        imageDataUrls,
        "product",
        MAX_PRODUCT_IMAGES
      );
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Görseller yüklenemedi. Lütfen farklı fotoğraflar deneyin.",
        },
        { status: 400 }
      );
    }
  }

  const data = parsed.data;
  const product = await prisma.product.create({
    data: {
      name: data.name,
      slug: await uniqueSlug(data.name),
      oemCode: data.oemCode || null,
      normalizedCode: data.oemCode ? normalizePartCode(data.oemCode) || null : null,
      brand: data.brand,
      model: data.model || null,
      category: data.category,
      description: data.description || null,
      price: roundMoney(data.price),
      comparePrice:
        data.comparePrice != null ? roundMoney(data.comparePrice) : null,
      stockQty: data.stockQty,
      condition: data.condition || "Test Garantili",
      imageUrls,
      isFeatured: data.isFeatured ?? false,
      isActive: data.isActive ?? true,
      sortOrder: data.sortOrder ?? 0,
    },
  });

  return NextResponse.json({ product }, { status: 201 });
}
