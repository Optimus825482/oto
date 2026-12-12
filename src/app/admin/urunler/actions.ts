"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";

type ProductFlagField = "isActive" | "isFeatured";

export async function setProductFlag(
  productId: string,
  field: ProductFlagField,
  value: boolean
): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return { ok: false, error: auth.error };
  }

  if (
    !productId ||
    typeof value !== "boolean" ||
    (field !== "isActive" && field !== "isFeatured")
  ) {
    return { ok: false, error: "Geçersiz ürün güncellemesi." };
  }

  try {
    await prisma.product.update({
      where: { id: productId },
      data:
        field === "isActive"
          ? { isActive: value }
          : { isFeatured: value },
    });
    revalidatePath("/admin/urunler");
    return { ok: true };
  } catch {
    return { ok: false, error: "Ürün durumu güncellenemedi." };
  }
}
