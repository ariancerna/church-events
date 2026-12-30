"use client";

/**
 * Error de una llamada a la API, con el código HTTP a mano. El código importa
 * cuando la respuesta no es un fallo sino una pregunta: el 409 al agregar un
 * integrante repetido se muestra como "¿lo agrego igual?", no como error.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * Envoltura de fetch para las APIs internas: manda/recibe JSON y convierte
 * los errores del servidor en un Error con el mensaje ya en español.
 */
export async function api<T = unknown>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    /** Que el envío termine aunque se cierre la página mientras tanto. */
    keepalive?: boolean;
  } = {},
): Promise<T> {
  const response = await fetch(url, {
    method: options.method ?? "GET",
    headers: { "Content-Type": "application/json" },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    keepalive: options.keepalive,
  });

  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
  } & Record<string, unknown>;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      data.error ?? "No se pudo completar la operación.",
    );
  }

  return data as T;
}
