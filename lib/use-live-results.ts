"use client";

import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/api-client";
import type { PollResults } from "@/lib/data";

/** Encuesta abierta: se nota el "en vivo" mientras la gente vota. */
const ACTIVE_MS = 6000;
/** Encuesta cerrada: el marcador ya no cambia, solo se vigila que no reabra. */
const CLOSED_MS = 30_000;

/**
 * Marcador de una encuesta, refrescándose solo.
 *
 * Lo comparten la página de votar y la de proyectar. El sondeo se para en dos
 * situaciones, que juntas son la mayor parte del tiempo:
 *
 *  - **Pestaña en segundo plano.** Quien vota se guarda el móvil en el bolsillo
 *    y ahí se queda; sin esto seguiría pidiendo el marcador toda la noche. Al
 *    volver se pone al día de inmediato, así que no se nota.
 *  - **Encuesta cerrada.** Los resultados están congelados. No se para del todo
 *    porque el pastor puede reabrirla, pero pasa a mirar cada 30 s.
 *
 * Importa porque son cientos de móviles a la vez contra una sola base: cada petición
 * son tres consultas, y antes cada teléfono pedía 10 por minuto para siempre.
 */
export function useLiveResults(
  votingCode: string,
  initial: PollResults,
  /**
   * El proyector va algo más rápido que los móviles: es UNA pantalla, así que
   * no pesa, y es donde de verdad se disfruta ver subir las barras.
   */
  { activeMs = ACTIVE_MS }: { activeMs?: number } = {},
) {
  const [results, setResults] = useState<PollResults>(initial);

  const refresh = useCallback(async () => {
    try {
      setResults(await api<PollResults>(`/api/votar/${votingCode}`));
    } catch {
      // Un fallo de red puntual no debe romper la página: se reintenta solo.
    }
  }, [votingCode]);

  const everyMs = results.isActive ? activeMs : CLOSED_MS;

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;

    const start = () => {
      if (timer === null) timer = setInterval(refresh, everyMs);
    };
    const stop = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        stop();
      } else {
        void refresh(); // Al volver, primero ponerse al día.
        start();
      }
    };

    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [refresh, everyMs]);

  return { results, setResults, refresh };
}
