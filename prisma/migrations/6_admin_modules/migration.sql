-- AlterTable
ALTER TABLE "SystemSetting" ADD COLUMN     "cargoApiKey" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "cargoApiSecret" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "cargoProvider" TEXT NOT NULL DEFAULT 'sandbox',
ADD COLUMN     "gaMeasurementId" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "netgsmHeader" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "netgsmPassword" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "netgsmUserCode" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "searchConsoleVerification" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "seoDescription" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "seoKeywords" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "seoTitle" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "smsProvider" TEXT NOT NULL DEFAULT 'sandbox',
ADD COLUMN     "vinApiKey" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "vinApiUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "whatsappApiToken" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "whatsappApiUrl" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "SiteContent" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteContent_pkey" PRIMARY KEY ("key")
);

