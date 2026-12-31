"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore } from "lucide-react";

import { api } from "@/lib/api-client";

/**
 * Archiva o desarchiva un evento. Archivar no borra nada: solo lo saca del
 * listado principal para que no estorbe cuando ya pasó.
 *
 * Va en la portada del evento, sobre el marco azul.
 */
export function ArchiveButton({
  eventId,
  isArchived,
}: {
  eventId: string;
  isArchived: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/events/${eventId}`, {
        method: "PATCH",
        body: { isArchived: !isArchived },
      });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo archivar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn-secondary btn-sm"
        onClick={toggle}
        disabled={busy}
        title={
          isArchived
            ? "Vuelve a mostrarlo en el listado principal"
            : "Lo oculta del listado principal sin borrar nada"
        }
      >
        {isArchived ? (
          <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Archive className="h-4 w-4" aria-hidden="true" />
        )}
        {busy ? "Guardando…" : isArchived ? "Desarchivar" : "Archivar"}
      </button>
      {error ? (
        <span
          role="alert"
          className="basis-full rounded-xl bg-surface px-3.5 py-2.5 text-sm font-medium text-bad"
        >
          {error}
        </span>
      ) : null}
    </>
  );
}
