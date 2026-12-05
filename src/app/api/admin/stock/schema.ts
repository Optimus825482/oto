import { PartCategory } from "@prisma/client";
import { z } from "zod";

export const stockItemSchema = z.object({
  oemCode: z.string().trim().min(3, "OEM kodu en az 3 karakter olmalıdır."),
  brand: z.string().trim().min(1, "Marka zorunludur."),
  category: z.nativeEnum(PartCategory),
  quantity: z.coerce.number().int().min(0, "Adet 0 veya daha büyük olmalıdır."),
  condition: z.string().trim().min(1, "Durum zorunludur."),
  notes: z.string().trim().optional(),
});
