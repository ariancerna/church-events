#!/bin/sh
# Contenedor de un solo uso: deja la base de datos lista y termina.
# docker-compose hace que `app` espere a que este script salga con éxito.
set -e

echo "→ Aplicando migraciones de la base de datos…"
npx prisma migrate deploy

if [ "${RUN_SEED:-false}" = "true" ]; then
  echo "→ Verificando el usuario administrador inicial…"
  node prisma/seed.mjs
fi

echo "✔ Base de datos lista."
