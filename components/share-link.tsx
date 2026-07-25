"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";

import { WhatsAppIcon } from "@/components/brand-icons";

/**
 * Muestra un link público con botones para copiarlo y para compartirlo por
 * WhatsApp. La URL se arma en el navegador para que salga con el dominio real
 * desde el que se está usando la app.
 */
export function ShareLink({
  path,
  label,
  message,
}: {
  /** Ruta relativa, ej: `/galeria/abc123`. */
  path: string;
  label: string;
  /** Texto que acompaña al link al compartirlo. */
  message: string;
}) {
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setUrl(`${window.location.origin}${path}`);
  }, [path]);

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Safari sin permisos de portapapeles: al menos se puede seleccionar.
      window.prompt("Copia el enlace:", url);
    }
  }

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${message}\n${url}`)}`;

  return (
    <div className="rounded-lg border border-line bg-surface-2 p-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
        {label}
      </p>
      <p className="mb-3 break-all font-mono text-xs text-muted">
        {url || `…${path}`}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary btn-sm" onClick={onCopy}>
          {copied ? (
            <>
              <Check
                className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              Copiado
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" aria-hidden="true" />
              Copiar enlace
            </>
          )}
        </button>
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-secondary btn-sm"
        >
          <WhatsAppIcon className="h-4 w-4 text-[#25D366]" />
          WhatsApp
        </a>
        <a
          href={url || path}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-secondary btn-sm"
        >
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
          Abrir
        </a>
      </div>
    </div>
  );
}
