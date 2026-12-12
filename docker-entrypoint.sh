#!/bin/sh
set -e

echo "[OtoBeyinPazari] Veritabanı migrasyonları uygulanıyor..."
ATTEMPT=0
MAX_ATTEMPTS=10
BASELINE_CHECKED=0
until /app/prisma-cli/node_modules/.bin/prisma migrate deploy --schema=./prisma/schema.prisma; do
  ATTEMPT=$((ATTEMPT + 1))
  if [ "$ATTEMPT" -ge "$MAX_ATTEMPTS" ]; then
    echo "[OtoBeyinPazari] Veritabanı bağlantısı kurulamadı ($MAX_ATTEMPTS deneme sonrası)."
    exit 1
  fi

  # Daha önce `prisma db push` ile oluşturulmuş mevcut şema varsa
  # 0_init'i baseline olarak işaretle ve tekrar dene (tek seferlik).
  if [ "$BASELINE_CHECKED" -eq 0 ]; then
    BASELINE_CHECKED=1
    node -e "const{PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.\$queryRawUnsafe('SELECT to_regclass(\'public.\\\"User\\\"\') AS t').then(r=>p.\$disconnect().then(()=>process.exit(r[0].t?10:0))).catch(()=>process.exit(1));"
    if [ "$?" -eq 10 ]; then
      echo "[OtoBeyinPazari] Mevcut şema tespit edildi; 0_init baseline olarak işaretleniyor..."
      /app/prisma-cli/node_modules/.bin/prisma migrate resolve --applied 0_init --schema=./prisma/schema.prisma || true
    fi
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
