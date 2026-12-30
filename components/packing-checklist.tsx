"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";

/**
 * La lista de qué llevar, para ir tachando mientras se prepara la mochila. Lo
 * marcado se queda solo en ese celular: nadie más lo ve ni viaja al servidor.
 */
export function PackingChecklist({
  publicCode,
  items,
}: {
  publicCode: string;
  items: string[];
}) {
  const key = `iglesia-mochila-${publicCode}`;
  const [packed, setPacked] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (Array.isArray(saved)) setPacked(saved.filter((i) => items.includes(i)));
    } catch {
      // Sin memoria en el navegador (o dañada) la lista funciona igual.
    }
  }, [key, items]);

  function toggle(item: string) {
    const next = packed.includes(item)
      ? packed.filter((i) => i !== item)
      : [...packed, item];
    setPacked(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Lo mismo: se podrá marcar, pero no se recordará.
    }
  }

  const left = items.length - packed.length;

  return (
    <>
      <ul className="list">
        {items.map((item, index) => {
          const done = packed.includes(item);
          return (
            <li key={`${item}-${index}`}>
              <label className="flex min-h-14 cursor-pointer items-center gap-4 px-4 py-3 transition hover:bg-surface-2 sm:px-5">
                <input
                  type="checkbox"
                  checked={done}
                  onChange={() => toggle(item)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${
                    done
                      ? "border-primary bg-primary text-white"
                      : "border-field-line text-transparent"
                  }`}
                >
                  <Check className="h-4 w-4" strokeWidth={3} />
                </span>
                <span
                  className={`min-w-0 break-words text-lg ${done ? "text-muted line-through" : ""}`}
                >
                  {item}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <p role="status" className="mt-3 text-sm text-muted">
        {left === 0
          ? "¡Mochila lista!"
          : packed.length === 0
            ? "Toca cada cosa cuando la guardes. Se recuerda en este celular."
            : `Te ${left === 1 ? "falta 1 cosa" : `faltan ${left} cosas`}.`}
      </p>
    </>
  );
}
