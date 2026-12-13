-- AlterTable
ALTER TABLE "SystemSetting"
ADD COLUMN     "oemProvider" TEXT NOT NULL DEFAULT 'local',
ADD COLUMN     "oemApiUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "oemApiKey" TEXT NOT NULL DEFAULT '';
