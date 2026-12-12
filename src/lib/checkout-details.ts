import { z } from "zod";

/**
 * Ödeme başlatılırken Payment.detailsJson içine sabitlenen sipariş bilgileri.
 * Ödeme sayfasından sonra bu veriye güvenmek zorundayız; bu yüzden sipariş
 * oluşmadan önce Zod ile tekrar doğrulanır.
 */
export const checkoutDetailsSchema = z.object({
  /** null = kendi stoğumuzdan satış */
  supplierId: z.string().trim().min(1).nullable(),
  purchasePrice: z.number().finite().min(0, "Satın alma fiyatı negatif olamaz."),
  deliveryAddress: z
    .string()
    .trim()
    .min(10, "Teslimat adresi en az 10 karakter olmalıdır."),
  invoiceType: z.enum(["INDIVIDUAL", "CORPORATE"]),
  taxInfo: z.record(z.unknown()).optional(),
  coreExchangeRequested: z.boolean(),
  coreDepositAmount: z.number().finite().min(0, "Çekirdek bedeli negatif olamaz."),
  vinProgrammingRequested: z.boolean(),
  vinProgrammingFee: z.number().finite().min(0, "VIN programlama ücreti negatif olamaz."),
});

export type CheckoutDetails = z.infer<typeof checkoutDetailsSchema>;
