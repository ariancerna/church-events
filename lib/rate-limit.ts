import { HttpError } from "@/lib/http";

/**
 * Limitador de peticiones en memoria, pensado para las páginas públicas
 * (subir fotos y votar) y para el login, donde conviene frenar los intentos
 * antes de llegar a bcrypt.
 *
 * Es suficiente para una app de una iglesia con un solo contenedor. Si algún
 * día se corre en varias réplicas, habría que moverlo a Redis para compartir
 * el contador entre ellas.
 */
const buckets = new Map<string, number[]>();

export function enforceRateLimit(
  key: string,
  { limit, windowMs, message }: { limit: number; windowMs: number; message: string },
) {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);

  if (hits.length >= limit) {
    throw new HttpError(429, message);
  }

  hits.push(now);
  buckets.set(key, hits);

  // Limpieza ocasional para que el Map no crezca sin control.
  if (buckets.size > 5000) {
    for (const [k, times] of buckets) {
      if (times.every((t) => now - t >= windowMs)) buckets.delete(k);
    }
  }
}

/**
 * IP del visitante, tal y como la ve nginx.
 *
 * El orden importa y es al revés de lo que parece intuitivo:
 *
 *  - `X-Real-IP` la pone nginx con `$remote_addr` (ver `nginx/conf.d/`), que
 *    SOBRESCRIBE lo que mande el cliente. No se puede falsear desde fuera.
 *  - `X-Forwarded-For` se construye con `$proxy_add_x_forwarded_for`, que
 *    AÑADE al valor que traía la petición. Su primera entrada es, por tanto,
 *    texto que eligió quien llama: leerla permitiría inventarse una IP nueva en
 *    cada petición y saltarse el limitador entero. De ahí se toma la ÚLTIMA
 *    entrada, que es la que puso el proxy.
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
