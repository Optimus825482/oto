-- AlterTable
ALTER TABLE "SystemSetting"
ADD COLUMN     "einvoiceProvider" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "einvoiceApiUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "einvoiceApiKey" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "einvoiceSeries" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "einvoiceSellerCity" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "einvoiceSellerDistrict" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "parasutClientId" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "parasutClientSecret" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "parasutUsername" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "parasutPassword" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "parasutCompanyId" TEXT NOT NULL DEFAULT '';
