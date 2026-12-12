import { PartCategory } from "@prisma/client";
import { z } from "zod";

/**
 * Ürün Kataloğu doğrulama şemaları ve yardımcılar.
 * Parça Arşivi (CatalogPart) yalnızca OEM/şase arama referansıdır;
 * satışa sunulan ürünler Product modelinde tutulur.
 */

const TURKISH_MAP: Record<string, string> = {
  ç: "c",
  Ç: "c",
  ğ: "g",
  Ğ: "g",
  ı: "i",
  I: "i",
  İ: "i",
  i: "i",
  ö: "o",
  Ö: "o",
  ş: "s",
  Ş: "s",
  ü: "u",
  Ü: "u",
};

export function slugify(input: string): string {
  return input
    .split("")
    .map((char) => TURKISH_MAP[char] ?? char)
    .join("")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export const productCreateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Ürün adı en az 3 karakter olmalıdır.")
    .max(120, "Ürün adı en fazla 120 karakter olabilir."),
  oemCode: z.string().trim().max(80).optional(),
  brand: z.string().trim().min(1, "Marka zorunludur.").max(60),
  model: z.string().trim().max(120).optional(),
  category: z.nativeEnum(PartCategory).default("ECU"),
  description: z.string().trim().max(2000).optional(),
  price: z.coerce
    .number({ invalid_type_error: "Fiyat sayı olmalıdır." })
    .finite("Fiyat geçerli bir sayı olmalıdır.")
    .min(0, "Fiyat 0'dan küçük olamaz.")
    .max(10_000_000, "Fiyat en fazla 10.000.000 olabilir."),
  comparePrice: z
    .preprocess(
      (val) => (val === "" || val === null ? null : val),
      z.coerce
        .number()
        .finite()
        .positive("Referans fiyat pozitif olmalıdır.")
        .max(10_000_000)
        .nullable()
    )
    .optional(),
  stockQty: z.coerce
    .number({ invalid_type_error: "Stok adedi sayı olmalıdır." })
    .int("Stok adedi tam sayı olmalıdır.")
    .min(0, "Stok 0'dan küçük olamaz.")
    .max(100_000)
    .default(0),
  condition: z.string().trim().max(80).optional(),
  isFeatured: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(100_000).optional(),
});

export const productUpdateSchema = productCreateSchema.partial();

export type ProductCreateInput = z.infer<typeof productCreateSchema>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
