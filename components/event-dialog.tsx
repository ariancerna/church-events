"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";

import { api } from "@/lib/api-client";
import { toDateInputValue } from "@/lib/format";
import { FormError, Modal } from "@/components/modal";
import type { EventSummary } from "@/lib/types";

type Props = {
  /** Si viene, el formulario edita ese evento; si no, crea uno nuevo. */
  event?: EventSummary;
  label: string;
  className?: string;
};

export function EventDialog({ event, label, className }: Props) {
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
        description: String(formData.get("description") ?? ""),
        eventType: String(formData.get("eventType") ?? ""),
        date: String(formData.get("date") ?? "") || null,
        feeAmount: String(formData.get("feeAmount") ?? ""),
      };

      if (event) {
        await api(`/api/events/${event.id}`, { method: "PATCH", body });
      } else {
        await api("/api/events", { method: "POST", body });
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
        {event ? (
          <Pencil className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Plus className="h-4 w-4" aria-hidden="true" />
        )}
        {label}
      </button>

      {open ? (
        <Modal
          title={event ? "Editar evento" : "Nuevo evento"}
          onClose={() => setOpen(false)}
        >
          <form action={onSubmit} className="space-y-4">
            <div>
              <label className="label" htmlFor="event-name">
                Nombre del evento
              </label>
              <input
                id="event-name"
                name="name"
                className="input"
                defaultValue={event?.name ?? ""}
                placeholder="Campamento Boy Scout"
                required
                maxLength={120}
                autoFocus
              />
            </div>

            <div>
              <label className="label" htmlFor="event-type">
                Tipo de evento{" "}
                <span className="font-normal text-muted">(opcional)</span>
              </label>
              <input
                id="event-type"
                name="eventType"
                className="input"
                defaultValue={event?.eventType ?? ""}
                placeholder="Campamento, Retiro, Grupo pequeño, Colecta…"
                maxLength={60}
                list="tipos-de-evento"
              />
              <datalist id="tipos-de-evento">
                <option value="Campamento" />
                <option value="Retiro" />
                <option value="Grupo pequeño" />
                <option value="Colecta" />
                <option value="Conferencia" />
                <option value="Paseo" />
              </datalist>
              <p className="mt-1.5 text-xs text-muted">
                Solo sirve para organizar y filtrar. La app funciona igual con
                cualquier tipo de evento.
              </p>
            </div>

            <div>
              <label className="label" htmlFor="event-description">
                Descripción <span className="font-normal text-muted">(opcional)</span>
              </label>
              <textarea
                id="event-description"
                name="description"
                className="input min-h-20 resize-y"
                defaultValue={event?.description ?? ""}
                placeholder="Detalles, lugar, horarios…"
                maxLength={1000}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="event-date">
                  Fecha <span className="font-normal text-muted">(opcional)</span>
                </label>
                <input
                  id="event-date"
                  name="date"
                  type="date"
                  className="input"
                  defaultValue={toDateInputValue(event?.date ?? null)}
                />
              </div>
              <div>
                <label className="label" htmlFor="event-fee">
                  Costo por persona{" "}
                  <span className="font-normal text-muted">(S/, opcional)</span>
                </label>
                <input
                  id="event-fee"
                  name="feeAmount"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  className="input"
                  defaultValue={event?.feeAmount ?? ""}
                  placeholder="80.00"
                />
              </div>
            </div>

            <p className="text-xs text-muted">
              El costo por persona sirve para calcular cuánto falta por recaudar.
              Si lo dejas vacío, solo se muestra lo recaudado.
            </p>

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
                {saving ? "Guardando…" : event ? "Guardar cambios" : "Crear evento"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
