-- AlterTable
ALTER TABLE "SystemSetting" ADD COLUMN     "analyticsRetentionDays" INTEGER NOT NULL DEFAULT 90,
ADD COLUMN     "clarityProjectId" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "pagespeedApiKey" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "serpApiKey" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "AnalyticsEvent" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "label" TEXT,
    "sessionId" TEXT NOT NULL,
    "referrerHost" TEXT,
    "device" TEXT,
    "xPct" DOUBLE PRECISION,
    "yPct" DOUBLE PRECISION,
    "viewportW" INTEGER,
    "viewportH" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalyticsEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoCompetitor" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "lastCheckedAt" TIMESTAMP(3),
    "lastSnapshot" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoCompetitor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AnalyticsEvent_type_createdAt_idx" ON "AnalyticsEvent"("type", "createdAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_path_type_createdAt_idx" ON "AnalyticsEvent"("path", "type", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SeoCompetitor_domain_key" ON "SeoCompetitor"("domain");

