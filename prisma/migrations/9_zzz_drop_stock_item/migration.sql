-- Eski Beyin Stoğu kayıtları kullanılmayacak: StockItem'dan taşınan ürünler ve eski tablo silinir.
-- GERİ DÖNÜŞÜ YOKTUR. Yalnız taşıma sırasında üretilen 'stk_' önekli kayıtlar etkilenir.
DELETE FROM "Product" WHERE starts_with("id", 'stk_');

DROP TABLE IF EXISTS "StockItem";
