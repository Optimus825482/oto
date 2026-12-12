-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "public"."InquiryStatus" AS ENUM ('NEW', 'BROADCASTED', 'QUOTES_RECEIVED', 'OFFER_SENT', 'PAID', 'SUPPLIER_SHIPPED', 'IN_TEST_LAB', 'TEST_PASSED', 'TEST_FAILED', 'SHIPPED_TO_CUSTOMER', 'DELIVERED', 'RETURN_REQUESTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "public"."InvoiceType" AS ENUM ('INDIVIDUAL', 'CORPORATE');

-- CreateEnum
CREATE TYPE "public"."LedgerEntryType" AS ENUM ('CREDIT_EARNED', 'PAYOUT_PAID', 'DEDUCTION_DEFECT');

-- CreateEnum
CREATE TYPE "public"."LedgerStatus" AS ENUM ('PENDING', 'SETTLED');

-- CreateEnum
CREATE TYPE "public"."NotificationChannel" AS ENUM ('SMS', 'WHATSAPP', 'PANEL');

-- CreateEnum
CREATE TYPE "public"."OfferStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "public"."PartCategory" AS ENUM ('ECU', 'TCU', 'ABS', 'BCM', 'SRS', 'SENSOR', 'IMMOBILIZER', 'OTHER');

-- CreateEnum
CREATE TYPE "public"."PaymentStatus" AS ENUM ('PENDING', 'ESCROW_HELD', 'RELEASED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "public"."TestResult" AS ENUM ('PASS', 'FAIL');

-- CreateEnum
CREATE TYPE "public"."UserRole" AS ENUM ('ADMIN', 'OPERATOR', 'TECHNICIAN', 'SUPPLIER', 'CUSTOMER');

-- CreateTable
CREATE TABLE "public"."B2BApplication" (
    "id" TEXT NOT NULL,
    "serviceName" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "city" TEXT NOT NULL,
    "taxNumber" TEXT,
    "monthlyVolume" TEXT,
    "specialtyBrands" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "B2BApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CatalogPart" (
    "id" TEXT NOT NULL,
    "oemCode" TEXT NOT NULL,
    "normalizedCode" TEXT NOT NULL,
    "hwCode" TEXT,
    "swCode" TEXT,
    "crossRefCodes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "category" "public"."PartCategory" NOT NULL DEFAULT 'ECU',
    "brand" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "yearRange" TEXT,
    "engineCode" TEXT,
    "manufacturer" TEXT NOT NULL,
    "condition" TEXT NOT NULL DEFAULT 'İkinci El — Test Garantili',
    "imageUrl" TEXT,
    "referencePrice" DOUBLE PRECISION,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CatalogPart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Inquiry" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "customerName" TEXT,
    "customerPhone" TEXT NOT NULL,
    "customerEmail" TEXT,
    "partCode" TEXT,
    "normalizedPartCode" TEXT,
    "vin" TEXT,
    "decodedVehicleJson" JSONB,
    "category" "public"."PartCategory" NOT NULL DEFAULT 'ECU',
    "brand" TEXT,
    "photoUrl" TEXT,
    "note" TEXT,
    "status" "public"."InquiryStatus" NOT NULL DEFAULT 'NEW',
    "selectedOfferId" TEXT,
    "customerOfferPrice" DOUBLE PRECISION,
    "marginPercent" DOUBLE PRECISION,
    "paymentToken" TEXT,
    "broadcastedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Inquiry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."NotificationLog" (
    "id" TEXT NOT NULL,
    "channel" "public"."NotificationChannel" NOT NULL,
    "recipient" TEXT NOT NULL,
    "template" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SENT',
    "relatedInquiryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Order" (
    "id" TEXT NOT NULL,
    "orderNo" TEXT NOT NULL,
    "inquiryId" TEXT NOT NULL,
    "supplierId" TEXT,
    "customerPrice" DOUBLE PRECISION NOT NULL,
    "purchasePrice" DOUBLE PRECISION NOT NULL,
    "shippingCost" DOUBLE PRECISION NOT NULL DEFAULT 350,
    "netProfit" DOUBLE PRECISION NOT NULL,
    "paymentStatus" "public"."PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "paymentRef" TEXT,
    "inboundCargoCode" TEXT,
    "inboundTrackingNo" TEXT,
    "outboundCargoCode" TEXT,
    "outboundTrackingNo" TEXT,
    "deliveryAddress" TEXT,
    "invoiceNo" TEXT,
    "invoiceType" "public"."InvoiceType" NOT NULL DEFAULT 'INDIVIDUAL',
    "taxInfoJson" JSONB,
    "returnDeadlineAt" TIMESTAMP(3),
    "status" "public"."InquiryStatus" NOT NULL DEFAULT 'PAID',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "coreDepositAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "coreExchangeRequested" BOOLEAN NOT NULL DEFAULT false,
    "vinProgrammingFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "vinProgrammingRequested" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Payment" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "inquiryId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "provider" TEXT NOT NULL,
    "providerRef" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "detailsJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."StockItem" (
    "id" TEXT NOT NULL,
    "oemCode" TEXT NOT NULL,
    "normalizedCode" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "category" "public"."PartCategory" NOT NULL DEFAULT 'ECU',
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "condition" TEXT NOT NULL DEFAULT 'İkinci El — Test Garantili',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SupplierApplication" (
    "id" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "city" TEXT NOT NULL,
    "district" TEXT,
    "specialtyBrands" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "monthlyStock" TEXT,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vehicleTypes" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "SupplierApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SupplierLedgerEntry" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "orderId" TEXT,
    "type" "public"."LedgerEntryType" NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "description" TEXT NOT NULL,
    "status" "public"."LedgerStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupplierLedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SupplierOffer" (
    "id" TEXT NOT NULL,
    "inquiryId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "purchasePrice" DOUBLE PRECISION NOT NULL,
    "shippingDays" INTEGER NOT NULL DEFAULT 1,
    "conditionNote" TEXT NOT NULL,
    "photoUrl" TEXT,
    "status" "public"."OfferStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SupplierProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "district" TEXT,
    "taxNumber" TEXT,
    "iban" TEXT,
    "specialtyBrands" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "rating" DOUBLE PRECISION NOT NULL DEFAULT 5.0,
    "totalDelivered" INTEGER NOT NULL DEFAULT 0,
    "defectCount" INTEGER NOT NULL DEFAULT 0,
    "balance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "isApproved" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SystemSetting" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enableCoreExchange" BOOLEAN NOT NULL DEFAULT true,
    "coreDepositAmount" DOUBLE PRECISION NOT NULL DEFAULT 1500,
    "enableVinProgramming" BOOLEAN NOT NULL DEFAULT true,
    "vinProgrammingFee" DOUBLE PRECISION NOT NULL DEFAULT 1500,
    "enableB2bDealers" BOOLEAN NOT NULL DEFAULT true,
    "b2bDiscountPercent" DOUBLE PRECISION NOT NULL DEFAULT 8,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "companyAddress" TEXT NOT NULL DEFAULT 'İkitelli OSB Test & Operasyon Merkezi / İstanbul',
    "companyEmail" TEXT NOT NULL DEFAULT '',
    "companyName" TEXT NOT NULL DEFAULT 'OtoBeyinPazari.com',
    "companyPhone" TEXT NOT NULL DEFAULT '0850 300 45 00',
    "workingHours" TEXT NOT NULL DEFAULT 'Pzt – Cmt: 08:30 – 18:30',

    CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TestLabRecord" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "technicianId" TEXT,
    "serialNo" TEXT NOT NULL,
    "hologramSealCode" TEXT NOT NULL,
    "physicalCheckOk" BOOLEAN NOT NULL DEFAULT false,
    "pinCheckOk" BOOLEAN NOT NULL DEFAULT false,
    "canObdCheckOk" BOOLEAN NOT NULL DEFAULT false,
    "result" "public"."TestResult" NOT NULL,
    "notes" TEXT,
    "photoUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "certificateCode" TEXT,
    "testedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TestLabRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT,
    "role" "public"."UserRole" NOT NULL DEFAULT 'CUSTOMER',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CatalogPart_brand_category_idx" ON "public"."CatalogPart"("brand" ASC, "category" ASC);

-- CreateIndex
CREATE INDEX "CatalogPart_normalizedCode_idx" ON "public"."CatalogPart"("normalizedCode" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "Inquiry_code_key" ON "public"."Inquiry"("code" ASC);

-- CreateIndex
CREATE INDEX "Inquiry_normalizedPartCode_idx" ON "public"."Inquiry"("normalizedPartCode" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "Inquiry_paymentToken_key" ON "public"."Inquiry"("paymentToken" ASC);

-- CreateIndex
CREATE INDEX "Inquiry_status_createdAt_idx" ON "public"."Inquiry"("status" ASC, "createdAt" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "Order_inquiryId_key" ON "public"."Order"("inquiryId" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "Order_invoiceNo_key" ON "public"."Order"("invoiceNo" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "Order_orderNo_key" ON "public"."Order"("orderNo" ASC);

-- CreateIndex
CREATE INDEX "Order_status_createdAt_idx" ON "public"."Order"("status" ASC, "createdAt" ASC);

-- CreateIndex
CREATE INDEX "Payment_inquiryId_idx" ON "public"."Payment"("inquiryId" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "Payment_token_key" ON "public"."Payment"("token" ASC);

-- CreateIndex
CREATE INDEX "StockItem_normalizedCode_idx" ON "public"."StockItem"("normalizedCode" ASC);

-- CreateIndex
CREATE INDEX "SupplierLedgerEntry_supplierId_createdAt_idx" ON "public"."SupplierLedgerEntry"("supplierId" ASC, "createdAt" ASC);

-- CreateIndex
CREATE INDEX "SupplierOffer_inquiryId_status_idx" ON "public"."SupplierOffer"("inquiryId" ASC, "status" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "SupplierOffer_inquiryId_supplierId_key" ON "public"."SupplierOffer"("inquiryId" ASC, "supplierId" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "SupplierProfile_userId_key" ON "public"."SupplierProfile"("userId" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "TestLabRecord_certificateCode_key" ON "public"."TestLabRecord"("certificateCode" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "TestLabRecord_orderId_key" ON "public"."TestLabRecord"("orderId" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "public"."User"("email" ASC);

-- AddForeignKey
ALTER TABLE "public"."NotificationLog" ADD CONSTRAINT "NotificationLog_relatedInquiryId_fkey" FOREIGN KEY ("relatedInquiryId") REFERENCES "public"."Inquiry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Order" ADD CONSTRAINT "Order_inquiryId_fkey" FOREIGN KEY ("inquiryId") REFERENCES "public"."Inquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Order" ADD CONSTRAINT "Order_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "public"."SupplierProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Payment" ADD CONSTRAINT "Payment_inquiryId_fkey" FOREIGN KEY ("inquiryId") REFERENCES "public"."Inquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SupplierLedgerEntry" ADD CONSTRAINT "SupplierLedgerEntry_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "public"."Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SupplierLedgerEntry" ADD CONSTRAINT "SupplierLedgerEntry_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "public"."SupplierProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SupplierOffer" ADD CONSTRAINT "SupplierOffer_inquiryId_fkey" FOREIGN KEY ("inquiryId") REFERENCES "public"."Inquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SupplierOffer" ADD CONSTRAINT "SupplierOffer_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "public"."SupplierProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SupplierProfile" ADD CONSTRAINT "SupplierProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TestLabRecord" ADD CONSTRAINT "TestLabRecord_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "public"."Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TestLabRecord" ADD CONSTRAINT "TestLabRecord_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

