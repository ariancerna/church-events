"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";

const OPTIONS = [
  { value: "light", label: "Claro", Icon: Sun },
  { value: "dark", label: "Oscuro", Icon: Moon },
  { value: "system", label: "Automático", Icon: Monitor },
] as const;

/** El botón de las cabeceras: cambia entre claro y oscuro de un toque. */
export function ThemeButton({ onFrame = false }: { onFrame?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();

  // La barra del navegador del celular sigue al sistema, pero aquí se puede
  // elegir otra tonalidad: sin esto quedaría blanca sobre la app en oscuro.
  useEffect(() => {
    if (!resolvedTheme) return;
    for (const meta of document.querySelectorAll<HTMLMetaElement>(
      'meta[name="theme-color"]',
    )) {
      meta.dataset.scheme ??= meta.getAttribute("media")?.includes("dark") ? "dark" : "light";
      meta.setAttribute("media", meta.dataset.scheme === resolvedTheme ? "all" : "not all");
    }
  }, [resolvedTheme]);

  return (
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      aria-label="Cambiar entre claro y oscuro"
      title="Cambiar entre claro y oscuro"
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border transition ${
        onFrame
          ? "border-white/25 bg-white/10 text-white hover:bg-white/20"
          : "border-line-strong bg-surface text-fg hover:bg-surface-2"
      }`}
    >
      {/* Los dos iconos van en el HTML y decide el CSS: el servidor no sabe el
          tema de cada quien. */}
      <Moon className="h-[1.125rem] w-[1.125rem] dark:hidden" aria-hidden="true" />
      <Sun className="hidden h-[1.125rem] w-[1.125rem] dark:block" aria-hidden="true" />
    </button>
  );
}

/** Las tres opciones, con su nombre: claro, oscuro o el del dispositivo. */
export function ThemePicker() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // El tema elegido solo se conoce en el navegador; hasta entonces no se marca
  // ninguno, para que el servidor y el cliente pinten lo mismo.
  useEffect(() => setMounted(true), []);

  return (
    <div
      role="group"
      aria-label="Tonalidad de la aplicación"
      className="grid grid-cols-3 gap-1 rounded-2xl bg-surface-2 p-1"
    >
      {OPTIONS.map(({ value, label, Icon }) => {
        const active = mounted && theme === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => setTheme(value)}
            aria-pressed={active}
            className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold transition ${
              active ? "bg-primary text-white" : "text-muted hover:text-fg"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
