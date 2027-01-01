#!/usr/bin/env bash
#
# Respaldo CIFRADO de la base. Lo corre .github/workflows/backup.yml.
#
#   BACKUP_DATABASE_URL=... BACKUP_PUBLIC_KEY=age1... scripts/backup.sh carpeta
#
# Con --revisar en vez de la carpeta solo comprueba esas dos variables. Es lo
# primero que hace la tarea: si algo está mal escrito, se dice qué es antes de
# intentar conectar.
#
# El repositorio es público: cualquiera con cuenta de GitHub puede leer el
# registro de esta tarea y descargar lo que guarda. Por eso:
#
#  - A la carpeta de salida solo llega el archivo ya cifrado. La copia sin cifrar
#    vive en memoria (/dev/shm) y se borra al terminar, también si algo falla.
#  - Aquí solo se conoce la clave PÚBLICA, que sirve para cifrar y no para abrir.
#  - No se imprime ningún dato de la base, ni siquiera cuántas personas hay.
#
# Ante cualquier duda, falla: un respaldo que parece bueno y no sirve es peor que
# un correo de aviso.
set -euo pipefail

fail() {
  echo "::error title=No hay respaldo::$1"
  exit 1
}

out_dir="${1:?Falta la carpeta de salida, o --revisar}"
url="${BACKUP_DATABASE_URL:-}"
key="${BACKUP_PUBLIC_KEY:-}"

# --- Configuración -----------------------------------------------------------
# Se revisa antes de usarla porque los mensajes de error de Postgres pueden
# repetir la dirección, y la dirección lleva la contraseña.

[ -n "$url" ] || fail "Falta el secreto BACKUP_DATABASE_URL en GitHub."
[ -n "$key" ] || fail "Falta la variable BACKUP_PUBLIC_KEY en GitHub."

if [ "${GITHUB_ACTIONS:-}" = "true" ]; then
  login="${url#*://}"
  login="${login%@*}"
  echo "::add-mask::${login%%:*}"
  echo "::add-mask::${login#*:}"
fi

case "$url" in
  *[[:space:]]*) fail "BACKUP_DATABASE_URL tiene espacios o saltos de línea." ;;
  *:6543/*) fail "BACKUP_DATABASE_URL es la del puerto 6543. Usa la de 'Session pooler', puerto 5432." ;;
  *@db.*.supabase.co*) fail "BACKUP_DATABASE_URL es la 'Direct connection', que es IPv6 y GitHub no la alcanza. Usa la de 'Session pooler'." ;;
  postgres://*@* | postgresql://*@*) ;;
  *) fail "BACKUP_DATABASE_URL no parece una dirección de PostgreSQL." ;;
esac

case "$key" in
  *AGE-SECRET-KEY*) fail "BACKUP_PUBLIC_KEY tiene la clave PRIVADA. Bórrala de GitHub, genera un par nuevo y pon aquí la que empieza por age1." ;;
esac
# Las que genera el age actual tienen casi 2000 letras, y las de antes 62. Sirven
# las dos; si está cortada o mal copiada, lo nota age al cifrar.
[[ "$key" =~ ^age1[a-z0-9]{58,}$ ]] ||
  fail "BACKUP_PUBLIC_KEY no es una clave pública de age (empieza por age1)."

[ "$out_dir" != "--revisar" ] || exit 0

# La contraseña y los datos viajan por internet.
export PGSSLMODE="${PGSSLMODE:-require}"
export PGCONNECT_TIMEOUT=20

# --- Copia -------------------------------------------------------------------

work="$(mktemp -d /dev/shm/respaldo.XXXXXX 2> /dev/null || mktemp -d)"
trap 'rm -rf "$work"' EXIT

pg_dump "$url" \
  --format=custom --schema=public --no-owner --no-privileges \
  --file="$work/base.dump" || fail "pg_dump no pudo copiar la base."

# --- Comprobación ------------------------------------------------------------
# Que el archivo se pueda leer entero, que traiga lo importante y que no sea una
# base vacía, que es lo que saldría si la dirección apuntara a otro proyecto.

pg_restore --file=- "$work/base.dump" > /dev/null || fail "El respaldo salió dañado."
pg_restore --list "$work/base.dump" > "$work/contenido.txt"
for table in User Event Group Member PaymentLog UserLog _prisma_migrations; do
  grep -q "TABLE DATA public $table " "$work/contenido.txt" ||
    fail "Al respaldo le falta la tabla $table."
done

accounts="$(psql "$url" -XAtc 'SELECT count(*) > 0 FROM "User"')" ||
  fail "No se pudo consultar la base."
[ "$accounts" = "t" ] || fail "La base no tiene ninguna cuenta. ¿Es el proyecto correcto?"

# --- Cifrado -----------------------------------------------------------------

mkdir -p "$out_dir"
file="$out_dir/respaldo-$(date -u +%Y-%m-%d-%H%M).dump.age"
age --encrypt --recipient "$key" --output "$file" "$work/base.dump" ||
  fail "No se pudo cifrar. Revisa que BACKUP_PUBLIC_KEY esté copiada entera."
[ "$(head -c 21 "$file")" = "age-encryption.org/v1" ] ||
  fail "El archivo de salida no está cifrado."

echo "Respaldo cifrado: $(basename "$file") ($(wc -c < "$file" | tr -d ' ') bytes)"
