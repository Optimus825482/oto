-- CatalogPart contains/ILIKE aramaları için pg_trgm GIN indexleri.
-- Uygulama: psql "$DATABASE_URL" -f prisma/sql/pg_trgm_indexes.sql
-- Not: CREATE INDEX CONCURRENTLY transaction içinde çalışmaz; büyük tabloda ayrı ayrı çalıştırın.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS "CatalogPart_oemCode_trgm_idx" ON "CatalogPart" USING GIN ("oemCode" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "CatalogPart_normalizedCode_trgm_idx" ON "CatalogPart" USING GIN ("normalizedCode" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "CatalogPart_hwCode_trgm_idx" ON "CatalogPart" USING GIN ("hwCode" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "CatalogPart_swCode_trgm_idx" ON "CatalogPart" USING GIN ("swCode" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "CatalogPart_model_trgm_idx" ON "CatalogPart" USING GIN ("model" gin_trgm_ops);
