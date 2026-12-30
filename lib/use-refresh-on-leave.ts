"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";

// Lo que falta por terminar en los componentes que se están cerrando a la vez.
// Es de todo el módulo para que, salgan los que salgan, haya un solo refresco.
let waiting: Promise<void>[] | null = null;

/**
 * Para las pantallas que guardan sin volver a pedir la página en cada cambio.
 *
 * Next guarda en memoria las páginas ya visitadas y el botón "atrás" las enseña
 * tal cual: sin esto, al volver del grupo al evento se verían los totales de
 * antes de cobrar. Llama a la función que devuelve cuando cambies algo y, al
 * salir de la pantalla, esa memoria se descarta una sola vez.
 *
 * `beforeRefresh` permite esperar a que termine lo que quedó a medio enviar.
 */
export function useRefreshOnLeave(beforeRefresh?: () => Promise<void>) {
  const router = useRouter();
  const changed = useRef(false);
  const before = useRef(beforeRefresh);
  before.current = beforeRefresh;

  useEffect(
    () => () => {
      if (!changed.current) return;
      const first = waiting === null;
      waiting ??= [];
      if (before.current) waiting.push(before.current());
      if (!first) return;

      setTimeout(() => {
        const pending = waiting ?? [];
        waiting = null;
        void Promise.allSettled(pending).then(() => router.refresh());
      }, 0);
    },
    [router],
  );

  return useCallback(() => {
    changed.current = true;
  }, []);
}
