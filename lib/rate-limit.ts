import { HttpError } from "@/lib/http";

/**
 * Limitador de peticiones en memoria, pensado para las páginas públicas
 * (subir fotos y votar), donde no hay sesión que identifique a nadie.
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

/** IP del visitante. Detrás de nginx viene en X-Forwarded-For. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "desconocida";
}
