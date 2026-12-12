-- ILIKE '%q%' aramaları için trigram indeksleri (9.981+ arşiv kaydı).
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS "CatalogPart_oemCode_trgm" ON "CatalogPart" USING gin ("oemCode" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "CatalogPart_normalizedCode_trgm" ON "CatalogPart" USING gin ("normalizedCode" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "CatalogPart_brand_trgm" ON "CatalogPart" USING gin ("brand" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "CatalogPart_model_trgm" ON "CatalogPart" USING gin ("model" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "CatalogPart_manufacturer_trgm" ON "CatalogPart" USING gin ("manufacturer" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "CatalogPart_engineCode_trgm" ON "CatalogPart" USING gin ("engineCode" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "CatalogPart_hwCode_trgm" ON "CatalogPart" USING gin ("hwCode" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "CatalogPart_swCode_trgm" ON "CatalogPart" USING gin ("swCode" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "Product_name_trgm" ON "Product" USING gin ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Product_oemCode_trgm" ON "Product" USING gin ("oemCode" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Product_brand_trgm" ON "Product" USING gin ("brand" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Product_model_trgm" ON "Product" USING gin ("model" gin_trgm_ops);
