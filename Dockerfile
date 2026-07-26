# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# 1) Dependencias
# ---------------------------------------------------------------------------
FROM node:22-alpine AS deps
WORKDIR /app
# openssl lo necesita el motor de Prisma; libc6-compat evita fallos en Alpine.
RUN apk add --no-cache libc6-compat openssl
COPY package.json package-lock.json* ./
RUN npm ci

# ---------------------------------------------------------------------------
# 2) Build
# ---------------------------------------------------------------------------
FROM node:22-alpine AS builder
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
# Activa el build "standalone" (ver next.config.ts).
ENV BUILD_STANDALONE=1
# Valores ficticios: en el build no se consulta la base de datos ni se firman
# sesiones, pero Prisma y Auth.js quieren ver las variables definidas.
# No quedan en la imagen final: esta etapa se descarta.
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build?schema=public"
ENV AUTH_SECRET="build-only-secret"
RUN npm run build

# ---------------------------------------------------------------------------
# 3) Migrador: contenedor de un solo uso que prepara la base de datos.
#    Conserva node_modules completo porque la CLI de Prisma lo necesita;
#    corre antes que la app y termina.
# ---------------------------------------------------------------------------
FROM builder AS migrator
WORKDIR /app
RUN chmod +x ./docker/migrate.sh
CMD ["./docker/migrate.sh"]

# ---------------------------------------------------------------------------
# 4) Imagen final de la app: solo lo necesario para servir.
# ---------------------------------------------------------------------------
FROM node:22-alpine AS runner
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

# Salida "standalone": trae solo lo imprescindible para correr la app.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# El motor de consultas de Prisma, por si el rastreo de Next no lo incluyó.
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/.prisma ./node_modules/.prisma

# sharp genera las miniaturas de la galería. Es un módulo nativo y Next lo trata
# como paquete externo, así que tiene que existir en node_modules al arrancar:
# se copia a mano por la misma razón que el motor de Prisma. @img/* son los
# binarios precompilados (en esta imagen, los de linux-musl).
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/sharp ./node_modules/sharp
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@img ./node_modules/@img

# Carpeta de las fotos cuando no se usa un bucket S3. docker-compose monta aquí
# un volumen para que sobrevivan a los despliegues.
RUN mkdir -p /app/uploads && chown -R nextjs:nodejs /app/uploads
ENV UPLOADS_DIR=/app/uploads

USER nextjs
EXPOSE 3000

CMD ["node", "server.js"]
