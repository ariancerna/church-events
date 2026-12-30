"use client";

import { useState } from "react";
import { Flag, Pencil } from "lucide-react";

import { FormError, Modal } from "@/components/modal";
import { api } from "@/lib/api-client";
import { useRefreshOnLeave } from "@/lib/use-refresh-on-leave";

/**
 * La misión del grupo, en su portada. El líder puede cambiarla (el backend le
 * permite tocar este campo y ningún otro del grupo).
 */
export function GroupMission({
  groupId,
  mission,
  canEdit,
}: {
  groupId: string;
  mission: string | null;
  canEdit: boolean;
}) {
  const markChanged = useRefreshOnLeave();
  const [saved, setSaved] = useState(mission ?? "");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(formData: FormData) {
    const value = String(formData.get("mission") ?? "").trim();
    setSaving(true);
    setError(null);
    try {
      await api(`/api/groups/${groupId}`, {
        method: "PATCH",
        body: { mission: value },
      });
      setSaved(value);
      setOpen(false);
      markChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar la misión.");
    } finally {
      setSaving(false);
    }
  }

  if (!saved && !canEdit) return null;

  return (
    <div className="mt-6 flex max-w-xl items-center gap-3 rounded-2xl bg-white/10 py-2.5 pl-4 pr-2.5">
      <Flag className="on-frame h-5 w-5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 whitespace-pre-line break-words text-[15px] leading-snug">
        <span className="on-frame">Misión: </span>
        <strong className="font-semibold">{saved || "todavía sin escribir"}</strong>
      </p>
      {canEdit ? (
        <button
          type="button"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10 transition hover:bg-white/20"
          title={saved ? "Cambiar la misión" : "Escribir la misión"}
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
          aria-label={saved ? "Cambiar la misión" : "Escribir la misión"}
        >
          <Pencil className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}

      {open ? (
        <Modal title="Misión del grupo" onClose={() => setOpen(false)}>
          <form action={onSubmit} className="space-y-4">
            <div>
              <label className="label" htmlFor="mission">
                ¿Qué le toca hacer a este grupo?
              </label>
              <textarea
                id="mission"
                name="mission"
                className="input min-h-28 resize-y"
                defaultValue={saved}
                placeholder="Encender la fogata, armar las carpas, primeros auxilios…"
                maxLength={500}
                autoFocus
              />
            </div>
            <FormError message={error} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setOpen(false)}
              >
                Cancelar
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? "Guardando…" : "Guardar misión"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
