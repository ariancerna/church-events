"use client";

import { useSearchParams } from "next/navigation";
import { useId, useRef, useState } from "react";

export type TabItem = {
  id: string;
  label: string;
  count?: number;
  content: React.ReactNode;
};

/**
 * Pestañas dentro de una pantalla. La elegida queda en la dirección (`?ver=`)
 * para que sobreviva al botón "atrás" y se pueda enlazar una concreta.
 *
 * Todas siguen montadas y solo se esconden: en la de integrantes puede haber un
 * pago a medio guardar, y desmontarla sería perderlo de vista.
 */
export function Tabs({
  label,
  items,
  onSelect,
}: {
  label: string;
  items: TabItem[];
  onSelect?: (id: string) => void;
}) {
  const baseId = useId();
  const wanted = useSearchParams().get("ver");
  const [chosen, setChosen] = useState(wanted);
  const top = useRef<HTMLDivElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());

  const active = items.find((item) => item.id === chosen) ?? items[0];

  function select(id: string) {
    setChosen(id);
    onSelect?.(id);

    const url = new URL(window.location.href);
    if (id === items[0].id) url.searchParams.delete("ver");
    else url.searchParams.set("ver", id);
    window.history.replaceState(null, "", url);

    // Con la barra pegada arriba, la pestaña nueva se abriría por la mitad.
    if (top.current && top.current.getBoundingClientRect().top < 0) {
      top.current.scrollIntoView();
    }
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = items.findIndex((item) => item.id === active.id);
    const next = items[(index + step + items.length) % items.length];
    select(next.id);
    buttons.current.get(next.id)?.focus();
  }

  return (
    <>
      <div ref={top} />
      <div className="sticky top-0 z-20 -mx-4 mb-5 bg-bg/90 px-4 py-2 backdrop-blur-md sm:-mx-8 sm:px-8">
        <div
          role="tablist"
          aria-label={label}
          onKeyDown={onKeyDown}
          className="no-scrollbar flex gap-1 overflow-x-auto rounded-full bg-surface-2 p-1 sm:w-fit"
        >
          {items.map((item) => {
            const selected = item.id === active.id;
            return (
              <button
                key={item.id}
                ref={(node) => {
                  if (node) buttons.current.set(item.id, node);
                }}
                type="button"
                role="tab"
                id={`${baseId}-tab-${item.id}`}
                aria-controls={`${baseId}-panel-${item.id}`}
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => select(item.id)}
                className={`flex min-h-10 flex-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-semibold transition sm:px-5 sm:text-sm ${
                  selected ? "bg-primary text-white" : "text-muted hover:text-fg"
                }`}
              >
                {item.label}
                {item.count !== undefined ? (
                  <span className="tabular-nums">{item.count}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {items.map((item) => (
        <div
          key={item.id}
          role="tabpanel"
          id={`${baseId}-panel-${item.id}`}
          aria-labelledby={`${baseId}-tab-${item.id}`}
          hidden={item.id !== active.id}
        >
          {item.content}
        </div>
      ))}
    </>
  );
}
