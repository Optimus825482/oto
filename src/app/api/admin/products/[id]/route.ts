import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { roundMoney } from "@/lib/money";
import { normalizePartCode } from "@/lib/vin";
import { saveImagesFromDataUrls } from "@/lib/images";
import { productUpdateSchema } from "@/lib/products";

const MAX_PRODUCT_IMAGES = 4;

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Ürün bulunamadı." }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = productUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Geçersiz güncelleme verisi." },
      { status: 400 }
    );
  }

  const raw = body as {
    imageDataUrls?: unknown;
    keepImageUrls?: unknown;
  } | null;

  const keepImageUrls = Array.isArray(raw?.keepImageUrls)
    ? (raw!.keepImageUrls as string[]).filter(
        (url) =>
          typeof url === "string" &&
          url.startsWith("/uploads/product/") &&
          existing.imageUrls.includes(url)
        )
    : existing.imageUrls;

  const imageDataUrls = Array.isArray(raw?.imageDataUrls)
    ? (raw!.imageDataUrls as string[])
    : [];

  if (keepImageUrls.length + imageDataUrls.length > MAX_PRODUCT_IMAGES) {
    return NextResponse.json(
      { error: `En fazla ${MAX_PRODUCT_IMAGES} görsel yükleyebilirsiniz.` },
      { status: 400 }
    );
  }

  let newImages: string[] = [];
  if (imageDataUrls.length > 0) {
    try {
      newImages = await saveImagesFromDataUrls(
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

  const product = await prisma.product.update({
    where: { id },
    data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.oemCode !== undefined
        ? {
            oemCode: data.oemCode || null,
            normalizedCode: data.oemCode ? normalizePartCode(data.oemCode) || null : null,
          }
        : {}),
      ...(data.brand !== undefined ? { brand: data.brand } : {}),
      ...(data.model !== undefined ? { model: data.model || null } : {}),
      ...(data.category !== undefined ? { category: data.category } : {}),
      ...(data.description !== undefined
        ? { description: data.description || null }
        : {}),
      ...(data.price !== undefined ? { price: roundMoney(data.price) } : {}),
      ...(data.comparePrice !== undefined
        ? {
            comparePrice:
              data.comparePrice != null ? roundMoney(data.comparePrice) : null,
          }
        : {}),
      ...(data.stockQty !== undefined ? { stockQty: data.stockQty } : {}),
      ...(data.condition !== undefined ? { condition: data.condition } : {}),
      ...(data.isFeatured !== undefined
        ? { isFeatured: data.isFeatured }
        : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
      imageUrls: [...keepImageUrls, ...newImages],
    },
  });

  return NextResponse.json({ product });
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
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Ürün bulunamadı." }, { status: 404 });
  }

  await prisma.product.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
