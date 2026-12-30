"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { TriangleAlert, X } from "lucide-react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex="0"]';

/** Ventana encima de la página. En el celular sube desde abajo. */
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  // Se anota al pintar: después, el foco ya puede estar en la primera casilla.
  const opener = useRef(document.activeElement);
  const close = useRef(onClose);
  close.current = onClose;

  // Cerrar con Escape, bloquear el scroll del fondo y que el tabulador no se
  // salga de la ventana. Al cerrar, el foco vuelve a donde estaba.
  useEffect(() => {
    const openedFrom = opener.current;
    const box = dialog.current;
    if (box && !box.contains(document.activeElement)) box.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab" || !box) return;
      const items = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const [first, last] = [items[0], items.at(-1)];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === box)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
      if (openedFrom instanceof HTMLElement) openedFrom.focus();
    };
  }, []);

  // Fuera del árbol de la página: se abre desde la portada azul, desde una
  // pestaña o desde el menú, y no debe heredar nada de ninguno.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0a0e1a]/60 text-fg backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="sheet-in max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-surface pb-[env(safe-area-inset-bottom)] shadow-2xl outline-none sm:rounded-3xl"
      >
        <div className="sticky top-0 z-10 bg-surface px-5 pb-3 pt-2.5 sm:px-7 sm:pt-6">
          <div
            aria-hidden="true"
            className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-line-strong sm:hidden"
          />
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-2xl font-bold">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="-mr-1 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2 text-muted transition hover:text-fg"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="px-5 pb-6 pt-2 sm:px-7 sm:pb-7">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-xl bg-red-500/10 px-3.5 py-3 text-sm font-medium text-bad"
    >
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      {message}
    </p>
  );
}
