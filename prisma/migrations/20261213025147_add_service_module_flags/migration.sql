-- AlterTable
ALTER TABLE "Inquiry" ADD COLUMN     "coreExchange" BOOLEAN,
ADD COLUMN     "coreExchangeDeposit" DOUBLE PRECISION,
ADD COLUMN     "vinProgramming" BOOLEAN,
ADD COLUMN     "vinProgrammingFee" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "SystemSetting" ADD COLUMN     "coreExchangeAskInInquiry" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "coreExchangeDescription" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "vinProgrammingAskInInquiry" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "vinProgrammingDescription" TEXT NOT NULL DEFAULT '';
