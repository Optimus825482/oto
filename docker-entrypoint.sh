#!/bin/sh
set -eu

PRISMA=/app/prisma-cli/node_modules/.bin/prisma
SCHEMA=./prisma/schema.prisma
MAX_ATTEMPTS=10
ATTEMPT=1
BASELINED=0

echo "[OtoBeyinPazari] Veritabanı migrasyonları uygulanıyor..."

# Şema mevcut ama _prisma_migrations yoksa (eski `db push` kurulumu):
# 1) db push ile şemayı güncel modele hizala (veri kaybı gerekiyorsa komut hata verir),
# 2) tüm migration'ları uygulanmış olarak işaretle.
baseline_existing_schema() {
  echo "[OtoBeyinPazari] Mevcut şema tespit edildi (migration geçmişi yok)."
  echo "[OtoBeyinPazari] Veri koruyan ön hizalama uygulanıyor..."

  if ! "$PRISMA" db execute --stdin --schema="$SCHEMA" < ./prisma/pre-push-fixups.sql; then
    echo "[OtoBeyinPazari] Ön hizalama başarısız; şema beklenen yapıda değil."
    exit 1
  fi

  echo "[OtoBeyinPazari] Şema güncel Prisma modeline hizalanıyor (db push, veri kaybı yok)..."

  if ! "$PRISMA" db push --skip-generate --schema="$SCHEMA"; then
    echo "[OtoBeyinPazari] db push başarısız: şema değişikliği veri kaybı gerektiriyor olabilir."
    echo "[OtoBeyinPazari] Güvenlik için otomatik silme yapılmadı; manuel müdahale gerekli."
    exit 1
  fi

  echo "[OtoBeyinPazari] Migration geçmişi baseline olarak işaretleniyor..."
  for dir in "$(dirname "$SCHEMA")"/migrations/*/; do
    [ -d "$dir" ] || continue
    name=$(basename "$dir")
    "$PRISMA" migrate resolve --applied "$name" --schema="$SCHEMA" || true
  done
}

run_migrations() {
  if OUTPUT=$("$PRISMA" migrate deploy --schema="$SCHEMA" 2>&1); then
    printf '%s\n' "$OUTPUT"
    return 0
  fi

  printf '%s\n' "$OUTPUT"

  case "$OUTPUT" in
    *P3005*)
      if [ "$BASELINED" -eq 1 ]; then
        return 1
      fi
      BASELINED=1
      baseline_existing_schema
      if OUTPUT=$("$PRISMA" migrate deploy --schema="$SCHEMA" 2>&1); then
        printf '%s\n' "$OUTPUT"
        return 0
      fi
      printf '%s\n' "$OUTPUT"
      return 1
      ;;
  esac

  return 1
}

while :; do
  if run_migrations; then
    break
  fi

  if [ "$BASELINED" -eq 1 ]; then
    echo "[OtoBeyinPazari] Baseline sonrası migrasyonlar uygulanamadı; şema ile migration geçmişi uyuşmuyor."
    exit 1
  fi

  ATTEMPT=$((ATTEMPT + 1))
  if [ "$ATTEMPT" -gt "$MAX_ATTEMPTS" ]; then
    echo "[OtoBeyinPazari] Veritabanı hazırlanamadı ($MAX_ATTEMPTS deneme sonrası)."
    exit 1
  fi

  echo "[OtoBeyinPazari] PostgreSQL bekleniyor... ($ATTEMPT/$MAX_ATTEMPTS)"
  sleep 3
done

# Seed idempotenttir: yalnızca eksik temel hesapları oluşturur, mevcut satırları güncellemez.
# Demo verisi (sahte tedarikçi/bakiye, ürün, talep) üretimde yalnızca SEED_DEMO_DATA=true ile gelir.
echo "[OtoBeyinPazari] Temel hesaplar kontrol ediliyor..."
node prisma/dist/seed.cjs

# Katalog importu (CATALOG_IMPORT_ON_START):
#   auto   (varsayılan) her arşiv sürümü yalnızca BİR KEZ aktarılır; sonraki açılışlarda atlanır.
#   always her açılışta çalışır (yine yalnızca eksik kayıtları ekler).
#   never  hiç çalışmaz.
# Hiçbir modda mevcut katalog satırları ezilmez; ezmek için ayrıca
# CATALOG_IMPORT_OVERWRITE=true gerekir (admin düzenlemelerini siler, önerilmez).
case "${CATALOG_IMPORT_ON_START:-auto}" in
  never|off|false|0)
    echo "[OtoBeyinPazari] Katalog importu kapalı (CATALOG_IMPORT_ON_START=never)."
    ;;
  always)
    echo "[OtoBeyinPazari] OEM/ECU arşivi ve beyin kataloğu aktarılıyor (always)..."
    node prisma/dist/import-archive.cjs
    node prisma/dist/import-beyin.cjs
    ;;
  *)
    echo "[OtoBeyinPazari] OEM/ECU arşivi ve beyin kataloğu kontrol ediliyor (tek seferlik)..."
    node prisma/dist/import-archive.cjs --once
    node prisma/dist/import-beyin.cjs --once
    ;;
esac

echo "[OtoBeyinPazari] Next.js sunucusu başlatılıyor..."
exec node server.js
