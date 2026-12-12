-- AlterTable
ALTER TABLE "Inquiry" ADD COLUMN     "photoUrls" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "SupplierOffer" ADD COLUMN     "photoUrls" TEXT[] DEFAULT ARRAY[]::TEXT[];

