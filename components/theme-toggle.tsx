"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";

const OPTIONS = [
  { value: "light", label: "Claro", Icon: Sun },
  { value: "dark", label: "Oscuro", Icon: Moon },
  { value: "system", label: "Auto", Icon: Monitor },
] as const;

/** Selector de tonalidad: Claro / Oscuro / Automático (el del dispositivo). */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // El tema real solo se conoce en el cliente; hasta entonces pintamos el
  // contenedor vacío para que el servidor y el cliente coincidan.
  useEffect(() => setMounted(true), []);

  return (
    <div
      className="flex items-center gap-0.5 rounded-full border border-line bg-surface p-0.5"
      role="group"
      aria-label="Tonalidad de la aplicación"
    >
      {OPTIONS.map(({ value, label, Icon }) => {
        const active = mounted && theme === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => setTheme(value)}
            aria-label={`Tonalidad ${label.toLowerCase()}`}
            aria-pressed={active}
            title={label}
            className={`flex h-8 w-9 items-center justify-center rounded-full transition ${
              active
                ? "bg-line-strong text-fg"
                : "text-muted hover:bg-surface-2 hover:text-fg"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
