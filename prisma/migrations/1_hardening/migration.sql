-- CreateEnum
CREATE TYPE "PaymentTxnStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'DUPLICATE');

-- AlterTable: sipariş fiyat kırılımı
ALTER TABLE "Order" ADD COLUMN     "discount" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "serviceFee" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable: Payment.status (veri kaybı olmadan String -> enum)
ALTER TABLE "Payment" ADD COLUMN "status_new" "PaymentTxnStatus" NOT NULL DEFAULT 'PENDING';
UPDATE "Payment"
SET "status_new" = CASE
  WHEN upper("status") IN ('SUCCESS', 'FAILED', 'DUPLICATE') THEN upper("status")::"PaymentTxnStatus"
  ELSE 'PENDING'::"PaymentTxnStatus"
END;
ALTER TABLE "Payment" DROP COLUMN "status";
ALTER TABLE "Payment" RENAME COLUMN "status_new" TO "status";

-- CreateIndex
CREATE UNIQUE INDEX "Inquiry_selectedOfferId_key" ON "Inquiry"("selectedOfferId");

-- CreateIndex
CREATE INDEX "SupplierLedgerEntry_orderId_type_idx" ON "SupplierLedgerEntry"("orderId", "type");

-- AddForeignKey
ALTER TABLE "Inquiry" ADD CONSTRAINT "Inquiry_selectedOfferId_fkey" FOREIGN KEY ("selectedOfferId") REFERENCES "SupplierOffer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
