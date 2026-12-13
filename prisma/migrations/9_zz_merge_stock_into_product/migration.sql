-- Beyin Stoğu (StockItem) ile Ürün & Stok (Product) birleştirilir. Veri kaybı yok:
-- StockItem tablosu silinmez, kayıtlar Product'a kopyalanır (pasif = vitrinde değil, yalnız stok).
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "normalizedCode" TEXT;

UPDATE "Product"
SET "normalizedCode" = NULLIF(regexp_replace(upper("oemCode"), '[^A-Z0-9]', '', 'g'), '')
WHERE "oemCode" IS NOT NULL AND "normalizedCode" IS NULL;

CREATE INDEX IF NOT EXISTS "Product_normalizedCode_idx" ON "Product"("normalizedCode");

INSERT INTO "Product"
  ("id","name","slug","oemCode","normalizedCode","brand","category","description","price","stockQty","condition","imageUrls","isFeatured","isActive","sortOrder","createdAt","updatedAt")
SELECT
  'stk_' || s."id",
  s."brand" || ' ' || s."oemCode",
  'stok-' || lower(s."id"),
  s."oemCode",
  s."normalizedCode",
  s."brand",
  s."category",
  s."notes",
  0,
  s."quantity",
  s."condition",
  ARRAY[]::TEXT[],
  false,
  false,
  0,
  s."createdAt",
  s."updatedAt"
FROM "StockItem" s
ON CONFLICT ("id") DO NOTHING;
