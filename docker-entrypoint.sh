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

echo "[OtoBeyinPazari] Temel hesaplar ve demo verileri kontrol ediliyor..."
node prisma/dist/seed.cjs

echo "[OtoBeyinPazari] 584+ gerçek OEM/ECU arşivi senkronize ediliyor..."
node prisma/dist/import-archive.cjs

echo "[OtoBeyinPazari] Beyin kataloğu (CSV) senkronize ediliyor..."
node prisma/dist/import-beyin.cjs

echo "[OtoBeyinPazari] Next.js sunucusu başlatılıyor..."
exec node server.js
