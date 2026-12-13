-- AlterTable
ALTER TABLE "SystemSetting" ADD COLUMN "companyLegalTitle" TEXT NOT NULL DEFAULT '',
ADD COLUMN "companyTaxOffice" TEXT NOT NULL DEFAULT '',
ADD COLUMN "companyTaxNumber" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Order" ADD COLUMN "invoiceIsSandbox" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "invoiceIssuedAt" TIMESTAMP(3),
ADD COLUMN "invoiceProviderRef" TEXT;

-- CreateTable
CREATE TABLE "InvoiceSequence" (
    "id" TEXT NOT NULL,
    "lastValue" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InvoiceSequence_pkey" PRIMARY KEY ("id")
);
