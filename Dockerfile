# Multi-stage Next.js 15 standalone build for Coolify.
# Açılışta (docker-entrypoint.sh): prisma migrate deploy -> idempotent seed -> tek seferlik katalog importu.
#
# BUILD anında gereken değişkenler (build arg; compose `build.args` ile verilir):
#   NEXT_PUBLIC_APP_URL             Next.js NEXT_PUBLIC_* değerlerini build sırasında koda gömer;
#                                   statik üretilen robots.txt, sitemap.xml ve metadataBase bu
#                                   değerle donar. Verilmezse http://localhost:3000 yazılır.
#   NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS  Giriş sayfası istemci bileşeninde gömülür (varsayılan false).
# Diğer her şey (DATABASE_URL, JWT_SECRET, OTP_SECRET, PASSWORD_RESET_SECRET,
# SETTINGS_ENCRYPTION_KEY, CRON_SECRET, IYZICO_*, NETGSM_*, EINVOICE_*, TRUSTED_PROXY_HOPS ...)
# yalnızca RUNTIME'da okunur; imaja build arg/ENV olarak KONMAZ, sırlar imaj katmanına girmez.
FROM node:22-alpine AS base
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl

FROM base AS deps
# Lockfile zorunlu: package-lock.json yoksa veya package.json ile uyumsuzsa build durur.
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS=false
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS=$NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS
RUN npx prisma generate
RUN npm run build
# Runtime Prisma CLI, lockfile'daki prisma sürümüyle aynı olsun (client ile uyum).
RUN node -p "require('./node_modules/prisma/package.json').version" > prisma/.prisma-cli-version
RUN mkdir -p prisma/dist \
  && npx esbuild prisma/seed.ts --bundle --platform=node --external:@prisma/client --outfile=prisma/dist/seed.cjs \
  && npx esbuild prisma/import-archive.ts --bundle --platform=node --external:@prisma/client --outfile=prisma/dist/import-archive.cjs \
  && npx esbuild prisma/import-beyin-csv.ts --bundle --platform=node --external:@prisma/client --outfile=prisma/dist/import-beyin.cjs

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV HOME=/tmp

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Runtime'da yüklenen parça fotoğrafları için yazılabilir dizin
# (kalıcılık için /app/public/uploads bir volume olarak bağlanmalıdır)
RUN mkdir -p /app/public/uploads \
  && chown -R nextjs:nodejs /app/public/uploads

# Runtime Prisma Client, schema, JSON OEM archive & pre-bundled seed scripts
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma

# Isolated Prisma CLI with all transitive dependencies (effect, @prisma/config, engines, wasm).
# Sürüm, builder aşamasında lockfile'dan okunan değere sabitlenir (kayan "prisma@6" yerine).
RUN mkdir -p /app/prisma-cli \
  && npm install --prefix /app/prisma-cli --no-audit --no-fund "prisma@$(cat /app/prisma/.prisma-cli-version)"

COPY docker-entrypoint.sh /app/docker-entrypoint.sh
RUN sed -i 's/\r$//' /app/docker-entrypoint.sh && chmod +x /app/docker-entrypoint.sh

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

ENTRYPOINT ["/app/docker-entrypoint.sh"]
