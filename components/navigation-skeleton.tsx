"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { PanelSkeleton } from "@/components/skeletons";

/** Si la página llega antes, no hay silueta: un parpadeo molesta más que ayuda. */
const SHOW_AFTER_MS = 120;
/** Por si la navegación acaba en la misma dirección y no hay nada que detectar. */
const GIVE_UP_MS = 10_000;

/**
 * La silueta que se ve desde que se toca un enlace hasta que llega la página.
 *
 * Es lo que haría `loading.tsx`, y a propósito no se usa: con Next 15.5, dentro
 * de ese límite un `router.refresh()` descarga los datos nuevos pero muchas
 * veces no los pinta hasta que se toca otra cosa. En el detalle de un evento
 * pasaba siempre, así que tras crear un grupo o cobrar se seguía viendo lo de
 * antes. Si algún día se prueba otra versión de Next, eso es lo que hay que
 * comprobar antes de volver a `loading.tsx`.
 *
 * Va encima de la página, sin quitarla, para no perder la posición a la que se
 * vuelve con el botón "atrás". Deja a la vista el menú.
 */
export function NavigationSkeleton() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let timers: ReturnType<typeof setTimeout>[] = [];
    const clear = () => timers.forEach(clearTimeout);

    const onClick = (event: MouseEvent) => {
      // `Link` cancela el clic cuando se encarga él de navegar. Si no está
      // cancelado es una descarga, otra pestaña o un enlace normal.
      const link = event.target instanceof Element && event.target.closest("a[href]");
      if (!event.defaultPrevented || !(link instanceof HTMLAnchorElement)) return;
      if (link.pathname === window.location.pathname) return;

      clear();
      timers = [
        setTimeout(() => setVisible(true), SHOW_AFTER_MS),
        setTimeout(() => setVisible(false), GIVE_UP_MS),
      ];
    };

    document.addEventListener("click", onClick);
    // Al cambiar de dirección ya llegó la página: este efecto se rehace.
    return () => {
      document.removeEventListener("click", onClick);
      clear();
      setVisible(false);
    };
  }, [pathname]);

  if (!visible) return null;
  return (
    <div className="frame fixed inset-0 z-30 flex flex-col overflow-hidden md:left-64 print:hidden">
      <span aria-hidden="true" className="absolute right-14 top-12 md:right-28 md:top-20">
        <span className="ripples" />
      </span>
      <PanelSkeleton />
    </div>
  );
}
