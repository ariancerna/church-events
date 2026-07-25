"use client";

/**
 * Envoltura de fetch para las APIs internas: manda/recibe JSON y convierte
 * los errores del servidor en un Error con el mensaje ya en español.
 */
export async function api<T = unknown>(
  url: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const response = await fetch(url, {
    method: options.method ?? "GET",
    headers: { "Content-Type": "application/json" },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
  } & Record<string, unknown>;

  if (!response.ok) {
    throw new Error(data.error ?? "No se pudo completar la operación.");
  }

  return data as T;
}
