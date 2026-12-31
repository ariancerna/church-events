import { createHmac } from "crypto";

import { HttpError } from "@/lib/http";
import { prisma } from "@/lib/prisma";

/**
 * Tope de peticiones para el login y las páginas públicas (subir fotos, votar).
 *
 * La cuenta se lleva en Postgres (tabla `RateLimit`). En Vercel cada petición
 * puede caer en una copia distinta de la app, así que una cuenta en memoria se
 * repartiría entre todas y el tope real sería mucho más alto que el escrito.
 *
 * Sumar y leer es UNA sola instrucción. Leer primero y sumar después dejaría un
 * hueco: varios intentos a la vez leerían todos el mismo número y pasarían
 * todos. Así Postgres los pone en fila y cada uno recibe el suyo.
 *
 * La ventana empieza en el primer uso y no se alarga con los intentos
 * rechazados: insistir no castiga más a quien solo se equivocó de contraseña.
 */
export async function enforceRateLimit(
  key: string,
  { limit, windowMs, message }: { limit: number; windowMs: number; message: string },
) {
  const id = storedKey(key);

  const [row] = await prisma.$queryRaw<{ hits: number }[]>`
    INSERT INTO "RateLimit" AS actual ("key", "hits", "expiresAt")
    VALUES (${id}, 1, now() + ${windowMs}::int * interval '1 millisecond')
    ON CONFLICT ("key") DO UPDATE SET
      "hits" = CASE
        WHEN actual."expiresAt" <= now() THEN 1
        ELSE LEAST(actual."hits", ${limit}::int) + 1
      END,
      "expiresAt" = CASE
        WHEN actual."expiresAt" <= now() THEN EXCLUDED."expiresAt"
        ELSE actual."expiresAt"
      END
    RETURNING "hits"`;

  if (row.hits > limit) throw new HttpError(429, message);

  // Solo al abrir una cuenta nueva, que es cuando la tabla puede crecer.
  if (row.hits === 1) await forgetExpired();
}

/**
 * Borra las cuentas vencidas, por tandas. `SKIP LOCKED` hace que dos limpiezas a
 * la vez se repartan las filas en vez de esperarse una a la otra.
 */
async function forgetExpired() {
  await prisma.$executeRaw`
    DELETE FROM "RateLimit" WHERE "key" IN (
      SELECT "key" FROM "RateLimit"
      WHERE "expiresAt" <= now()
      LIMIT 200
      FOR UPDATE SKIP LOCKED
    )`;
}

/**
 * Lo que se guarda en vez de la clave: "login:" y un resumen irreversible del
 * resto. La clave lleva la IP y lo que la persona escribió en el campo de
 * usuario, que a veces es su contraseña por error, y nada de eso debe quedar en
 * la base ni en los respaldos.
 */
function storedKey(key: string): string {
  const scope = key.slice(0, key.indexOf(":") + 1);
  const digest = createHmac("sha256", process.env.AUTH_SECRET ?? "")
    .update(key)
    .digest("base64url");
  return scope + digest;
}

/**
 * IP del visitante, tal y como la ve quien está delante de la app.
 *
 * En Vercel, `X-Real-IP` y `X-Forwarded-For` traen lo mismo y Vercel las
 * SOBRESCRIBE siempre, así que quien llama no puede inventárselas. Ojo: si
 * algún día se pone otro proxy delante (la nube naranja de Cloudflare), Vercel
 * verá la IP de ese proxy y todos los visitantes compartirán el mismo tope.
 *
 * Fuera de Vercel el orden importa. Muchos proxies AÑADEN su dato al
 * `X-Forwarded-For` que traía la petición: la primera entrada es texto que
 * eligió quien llama, y leerla permitiría estrenar cuenta en cada intento. Por
 * eso se prefiere `X-Real-IP` y, si no está, la ÚLTIMA entrada de la otra.
 *
 * Recibe `Headers` y no `Request` para poder usarse también desde una Server
 * Action, donde no hay objeto Request a mano.
 */
export function clientIp(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;

  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }

  return "desconocida";
}
