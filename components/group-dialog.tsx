"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";

import { api } from "@/lib/api-client";
import { FormError, Modal } from "@/components/modal";
import type { GroupSummary, LeaderOption } from "@/lib/types";

type Props = {
  eventId: string;
  leaders: LeaderOption[];
  /** Si viene, edita ese grupo; si no, crea uno nuevo dentro del evento. */
  group?: GroupSummary;
  label: string;
  className?: string;
};

export function GroupDialog({
  eventId,
  leaders,
  group,
  label,
  className,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(formData: FormData) {
    setSaving(true);
    setError(null);
    try {
      const body = {
        name: String(formData.get("name") ?? ""),
        mission: String(formData.get("mission") ?? ""),
        leaderId: String(formData.get("leaderId") ?? "") || null,
      };

      if (group) {
        await api(`/api/groups/${group.id}`, { method: "PATCH", body });
      } else {
        await api("/api/groups", { method: "POST", body: { ...body, eventId } });
      }

      setOpen(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error inesperado.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={className ?? "btn-primary"}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        {group ? (
          <Pencil className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Plus className="h-4 w-4" aria-hidden="true" />
        )}
        {label}
      </button>

      {open ? (
        <Modal
          title={group ? "Editar grupo" : "Nuevo grupo"}
          onClose={() => setOpen(false)}
        >
          <form action={onSubmit} className="space-y-4">
            <div>
              <label className="label" htmlFor="group-name">
                Nombre del grupo
              </label>
              <input
                id="group-name"
                name="name"
                className="input"
                defaultValue={group?.name ?? ""}
                placeholder="Grupo Águilas"
                required
                maxLength={120}
                autoFocus
              />
            </div>

            <div>
              <label className="label" htmlFor="group-leader">
                Líder asignado
              </label>
              <select
                id="group-leader"
                name="leaderId"
                className="input"
                defaultValue={group?.leaderId ?? ""}
              >
                <option value="">Sin líder por ahora</option>
                {leaders.map((leader) => (
                  <option key={leader.id} value={leader.id}>
                    {leader.name} ({leader.username})
                  </option>
                ))}
              </select>
              {leaders.length === 0 ? (
                <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">
                  Todavía no hay usuarios con rol de líder. Créalos en la sección
                  Usuarios.
                </p>
              ) : null}
            </div>

            <div>
              <label className="label" htmlFor="group-mission">
                Misión del grupo{" "}
                <span className="font-normal text-muted">(opcional)</span>
              </label>
              <textarea
                id="group-mission"
                name="mission"
                className="input min-h-20 resize-y"
                defaultValue={group?.mission ?? ""}
                placeholder="Encender la fogata, armar las carpas…"
                maxLength={500}
              />
              <p className="mt-1.5 text-xs text-muted">
                La misión es del grupo completo. El líder también puede editarla
                desde su panel.
              </p>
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
                {saving ? "Guardando…" : group ? "Guardar cambios" : "Crear grupo"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
