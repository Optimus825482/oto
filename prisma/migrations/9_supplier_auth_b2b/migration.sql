-- Tedarikçi paneli / auth / B2B turu.
-- Not: Veri DEĞİŞTİRMEZ. Mevcut tedarikçilerin isApproved değerleri olduğu gibi kalır;
-- yalnızca bundan sonra oluşturulan profiller varsayılan olarak onaysız (false) başlar.

-- AlterTable: oturum iptali için token sürümü (mevcut kullanıcılar 0 ile başlar, oturumları geçerli kalır)
ALTER TABLE "User" ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;

-- AlterTable: yeni tedarikçi profilleri admin onayı bekler
ALTER TABLE "SupplierProfile" ALTER COLUMN "isApproved" SET DEFAULT false;

-- AlterTable: B2B bayi başvurusu notu
ALTER TABLE "B2BApplication" ADD COLUMN "note" TEXT;

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PasswordResetToken_userId_createdAt_idx" ON "PasswordResetToken"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "PasswordResetToken_expiresAt_idx" ON "PasswordResetToken"("expiresAt");

-- AddForeignKey
ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
