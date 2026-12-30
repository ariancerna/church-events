"use client";

import { useState } from "react";

import { api } from "@/lib/api-client";
import { useRefreshOnLeave } from "@/lib/use-refresh-on-leave";

/**
 * La misión es del grupo completo. El líder puede editarla desde su panel
 * (el backend le permite tocar este campo y ningún otro del grupo).
 */
export function MissionEditor({
  groupId,
  mission,
}: {
  groupId: string;
  mission: string | null;
}) {
  const markChanged = useRefreshOnLeave();
  const [value, setValue] = useState(mission ?? "");
  const [saved, setSaved] = useState<string>(mission ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = value !== saved;

  async function onSave() {
    setSaving(true);
    setError(null);
    try {
      await api(`/api/groups/${groupId}`, {
        method: "PATCH",
        body: { mission: value },
      });
      setSaved(value);
      markChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar la misión.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card p-4">
      <label className="label" htmlFor="mission">
        Misión del grupo
      </label>
      <textarea
        id="mission"
        className="input min-h-20 resize-y"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Encender la fogata, armar las carpas, primeros auxilios…"
        maxLength={500}
      />
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-xs text-muted">
          {dirty ? "Tienes cambios sin guardar." : "Todo guardado."}
        </p>
        <button
          type="button"
          className="btn-primary btn-sm"
          onClick={onSave}
          disabled={!dirty || saving}
        >
          {saving ? "Guardando…" : "Guardar misión"}
        </button>
      </div>
      {error ? (
        <p className="mt-2 text-sm font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}
