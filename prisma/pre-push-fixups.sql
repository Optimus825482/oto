-- P3005 / eski db push şeması için veri koruyan ön hizalama.
-- Bu dosya yalnızca migration geçmişi olmayan mevcut şemada çalıştırılır.
-- Amaç: `prisma db push` komutunun veri kaybı uyarısı vermesini engellemek.

-- 1) Payment.status: String -> PaymentTxnStatus (1_hardening ile aynı dönüşüm)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PaymentTxnStatus') THEN
    CREATE TYPE "PaymentTxnStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'DUPLICATE');
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'Payment'
      AND column_name = 'status'
      AND udt_name <> 'PaymentTxnStatus'
  ) THEN
    EXECUTE 'ALTER TABLE "Payment" ADD COLUMN "status_obp_new" "PaymentTxnStatus" NOT NULL DEFAULT ''PENDING''';
    EXECUTE 'UPDATE "Payment" SET "status_obp_new" = CASE
      WHEN upper("status"::text) IN (''SUCCESS'', ''FAILED'', ''DUPLICATE'')
        THEN upper("status"::text)::"PaymentTxnStatus"
      ELSE ''PENDING''::"PaymentTxnStatus"
    END';
    EXECUTE 'ALTER TABLE "Payment" DROP COLUMN "status"';
    EXECUTE 'ALTER TABLE "Payment" RENAME COLUMN "status_obp_new" TO "status"';
  END IF;
END $$;

-- 2) Aynı selectedOfferId birden fazla Inquiry'de seçiliyse unique index öncesi
--    en güncel kayıt dışındakileri NULL'a çek (veri silinmez, yalnız seçim işareti kaldırılır).
WITH ranked AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY "selectedOfferId"
      ORDER BY "updatedAt" DESC NULLS LAST, id
    ) AS rn
  FROM "Inquiry"
  WHERE "selectedOfferId" IS NOT NULL
)
UPDATE "Inquiry" AS i
SET "selectedOfferId" = NULL
FROM ranked AS r
WHERE i.id = r.id AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS "Inquiry_selectedOfferId_key"
  ON "Inquiry" ("selectedOfferId");
