"use client";

import { useState } from "react";
import { Backpack, Plus, X } from "lucide-react";

import { api } from "@/lib/api-client";
import { useRefreshOnLeave } from "@/lib/use-refresh-on-leave";

/** Editor de la lista de "qué llevar" del evento (admin, y pastor si gestiona). */
export function PackingListEditor({
  eventId,
  items,
  canEdit,
}: {
  eventId: string;
  items: string[];
  canEdit: boolean;
}) {
  const markChanged = useRefreshOnLeave();
  const [list, setList] = useState<string[]>(items);
  const [saved, setSaved] = useState<string[]>(items);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const dirty = JSON.stringify(list) !== JSON.stringify(saved);

  function addItem() {
    const value = draft.trim();
    if (!value) return;
    if (list.some((i) => i.toLowerCase() === value.toLowerCase())) {
      setDraft("");
      return;
    }
    setList((l) => [...l, value]);
    setDraft("");
  }

  async function save(next: string[]) {
    setSaving(true);
    setError(null);
    try {
      await api(`/api/events/${eventId}/packing-list`, {
        method: "PUT",
        body: { packingList: next },
      });
      setSaved(next);
      setSavedAt(Date.now());
      markChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar la lista.");
    } finally {
      setSaving(false);
    }
  }

  if (!canEdit) {
    return (
      <div className="card p-5">
        <h3 className="mb-3 flex items-center gap-2 font-semibold">
          <Backpack className="h-4 w-4 text-muted" aria-hidden="true" />
          Qué llevar
        </h3>
        {list.length === 0 ? (
          <p className="text-sm text-muted">Todavía no hay lista.</p>
        ) : (
          <ul className="list-inside list-disc space-y-1 text-sm">
            {list.map((item, i) => (
              <li key={`${item}-${i}`}>{item}</li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="card p-5">
      <h3 className="mb-1 flex items-center gap-2 font-semibold">
        <Backpack className="h-4 w-4 text-muted" aria-hidden="true" />
        Qué llevar
      </h3>
      <p className="mb-4 text-sm text-muted">
        Esta lista es lo que ven los papás en la página pública del evento.
      </p>

      <div className="flex gap-2">
        <input
          className="input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addItem();
            }
          }}
          placeholder="Saco de dormir, linterna, repelente…"
          maxLength={150}
        />
        <button type="button" className="btn-secondary" onClick={addItem}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Agregar
        </button>
      </div>

      {list.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {list.map((item, index) => (
            <li
              key={`${item}-${index}`}
              className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2"
            >
              <span className="flex-1 text-sm">{item}</span>
              <button
                type="button"
                onClick={() => setList((l) => l.filter((_, i) => i !== index))}
                className="flex h-7 w-7 items-center justify-center rounded-md text-muted transition hover:bg-rose-500/10 hover:text-rose-600"
                aria-label={`Quitar ${item}`}
                title="Quitar"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted">
          La lista está vacía. Agrega lo que cada quien debe llevar.
        </p>
      )}

      {error ? (
        <p className="mt-3 text-sm font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : null}

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-xs text-muted">
          {dirty
            ? "Tienes cambios sin guardar."
            : savedAt
              ? "Lista guardada."
              : "Todo guardado."}
        </p>
        <button
          type="button"
          className="btn-primary btn-sm"
          onClick={() => save(list)}
          disabled={!dirty || saving}
        >
          {saving ? "Guardando…" : "Guardar lista"}
        </button>
      </div>
    </div>
  );
}
