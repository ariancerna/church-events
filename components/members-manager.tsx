"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PaymentStatus } from "@prisma/client";
import { Check, LoaderCircle, Plus, Trash2, TriangleAlert } from "lucide-react";

import { ApiError, api } from "@/lib/api-client";
import { PAYMENT_LABEL } from "@/lib/format";
import { FormError, Modal } from "@/components/modal";
import { EmptyState, MemberPaymentProgress, PaymentChip } from "@/components/ui";
import type { MemberDTO } from "@/lib/types";

type SaveState = "idle" | "saving" | "saved" | "error";

type Props = {
  groupId: string;
  initialMembers: MemberDTO[];
  feeAmount: number | null;
  /** false = vista de solo lectura (pastor). */
  canEdit: boolean;
};

const DEBOUNCE_MS = 700;

export function MembersManager({
  groupId,
  initialMembers,
  feeAmount,
  canEdit,
}: Props) {
  const router = useRouter();
  const [rows, setRows] = useState<MemberDTO[]>(initialMembers);
  const [amountText, setAmountText] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialMembers.map((m) => [m.id, String(m.amountPaid)])),
  );
  const [state, setState] = useState<Record<string, SaveState>>({});
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");

  // Cambios escritos pero aún no enviados, agrupados por integrante.
  const pending = useRef(new Map<string, Partial<MemberDTO>>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const flush = useCallback(
    async (id: string) => {
      const body = pending.current.get(id);
      timers.current.delete(id);
      if (!body) return;
      pending.current.delete(id);

      setState((s) => ({ ...s, [id]: "saving" }));
      try {
        await api(`/api/members/${id}`, { method: "PATCH", body });
        setState((s) => ({ ...s, [id]: "saved" }));
        setRowError((e) => {
          const next = { ...e };
          delete next[id];
          return next;
        });
        // Refresca las estadísticas del encabezado con los datos del servidor.
        router.refresh();
        setTimeout(
          () => setState((s) => (s[id] === "saved" ? { ...s, [id]: "idle" } : s)),
          2000,
        );
      } catch (error) {
        setState((s) => ({ ...s, [id]: "error" }));
        setRowError((e) => ({
          ...e,
          [id]: error instanceof Error ? error.message : "No se pudo guardar.",
        }));
      }
    },
    [router],
  );

  /** Aplica el cambio en pantalla al instante y programa el guardado. */
  const update = useCallback(
    (id: string, patch: Partial<MemberDTO>) => {
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
      pending.current.set(id, { ...(pending.current.get(id) ?? {}), ...patch });

      const existing = timers.current.get(id);
      if (existing) clearTimeout(existing);
      timers.current.set(id, setTimeout(() => void flush(id), DEBOUNCE_MS));
      setState((s) => ({ ...s, [id]: "saving" }));
    },
    [flush],
  );

  // Si el usuario cierra la pestaña con cambios sin guardar, avisamos y hacemos
  // un último intento de envío (keepalive sobrevive al cierre de la página).
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pending.current.size === 0) return;
      for (const [id, body] of pending.current) {
        void fetch(`/api/members/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          keepalive: true,
        });
      }
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  // Al salir de la pantalla, enviamos de inmediato lo que quedó pendiente.
  useEffect(() => {
    const timersMap = timers.current;
    const pendingMap = pending.current;
    return () => {
      for (const t of timersMap.values()) clearTimeout(t);
      for (const [id, body] of pendingMap) {
        void fetch(`/api/members/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          keepalive: true,
        });
      }
      pendingMap.clear();
    };
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.name.toLowerCase().includes(q));
  }, [rows, query]);

  function onStatusChange(row: MemberDTO, status: PaymentStatus) {
    const patch: Partial<MemberDTO> = { paymentStatus: status };
    // Atajo cómodo: marcar "Pagado" con monto todavía en 0 y costo definido
    // rellena el monto completo. Siempre se puede corregir a mano.
    if (status === "PAID" && feeAmount != null && row.amountPaid === 0) {
      patch.amountPaid = feeAmount;
      setAmountText((t) => ({ ...t, [row.id]: String(feeAmount) }));
    }
    if (status === "UNPAID") {
      patch.amountPaid = 0;
      setAmountText((t) => ({ ...t, [row.id]: "0" }));
    }
    update(row.id, patch);
  }

  function onAmountChange(id: string, text: string) {
    setAmountText((t) => ({ ...t, [id]: text }));
    const parsed = Number(text.replace(",", "."));
    const amountPaid = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;

    const patch: Partial<MemberDTO> = { amountPaid };
    // Con un costo por persona definido, el estado se deduce solo del monto:
    // 80 de 80 -> Pagado, 40 -> Parcial, 0 -> No pagó. El select sigue
    // disponible por si hay un caso especial (por ejemplo, una beca).
    if (feeAmount != null && feeAmount > 0) {
      patch.paymentStatus =
        amountPaid >= feeAmount ? "PAID" : amountPaid > 0 ? "PARTIAL" : "UNPAID";
    }
    update(id, patch);
  }

  function onMemberCreated(member: MemberDTO) {
    setRows((prev) => [...prev, member].sort((a, b) => a.name.localeCompare(b.name)));
    setAmountText((t) => ({ ...t, [member.id]: String(member.amountPaid) }));
    router.refresh();
  }

  async function onDelete(id: string) {
    try {
      await api(`/api/members/${id}`, { method: "DELETE" });
      setRows((prev) => prev.filter((r) => r.id !== id));
      router.refresh();
    } catch (error) {
      setRowError((e) => ({
        ...e,
        [id]: error instanceof Error ? error.message : "No se pudo eliminar.",
      }));
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          Integrantes{" "}
          <span className="text-muted">({rows.length})</span>
        </h2>
        {canEdit ? <AddMemberButton groupId={groupId} onCreated={onMemberCreated} /> : null}
      </div>

      {rows.length > 6 ? (
        <input
          type="search"
          className="input"
          placeholder="Buscar por nombre…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Buscar integrante"
        />
      ) : null}

      {rows.length === 0 ? (
        <EmptyState
          title="Todavía no hay integrantes"
          description={
            canEdit
              ? 'Usa el botón "Agregar integrante" para empezar a inscribir a tu gente.'
              : "El líder de este grupo aún no ha inscrito a nadie."
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState title="Ningún integrante coincide con la búsqueda" />
      ) : (
        <ul className="space-y-3">
          {visible.map((row) => (
            <li key={row.id} className="card p-4">
              {canEdit ? (
                <EditableRow
                  row={row}
                  amountText={amountText[row.id] ?? String(row.amountPaid)}
                  saveState={state[row.id] ?? "idle"}
                  error={rowError[row.id]}
                  expanded={!!expanded[row.id]}
                  feeAmount={feeAmount}
                  onToggleExpanded={() =>
                    setExpanded((e) => ({ ...e, [row.id]: !e[row.id] }))
                  }
                  onField={(patch) => update(row.id, patch)}
                  onStatus={(s) => onStatusChange(row, s)}
                  onAmount={(text) => onAmountChange(row.id, text)}
                  onDelete={() => onDelete(row.id)}
                />
              ) : (
                <ReadOnlyRow row={row} feeAmount={feeAmount} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

function EditableRow({
  row,
  amountText,
  saveState,
  error,
  expanded,
  feeAmount,
  onToggleExpanded,
  onField,
  onStatus,
  onAmount,
  onDelete,
}: {
  row: MemberDTO;
  amountText: string;
  saveState: SaveState;
  error?: string;
  expanded: boolean;
  feeAmount: number | null;
  onToggleExpanded: () => void;
  onField: (patch: Partial<MemberDTO>) => void;
  onStatus: (status: PaymentStatus) => void;
  onAmount: (text: string) => void;
  onDelete: () => void;
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <label className="sr-only" htmlFor={`name-${row.id}`}>
            Nombre del integrante
          </label>
          <input
            id={`name-${row.id}`}
            className="input font-semibold"
            value={row.name}
            onChange={(e) => onField({ name: e.target.value })}
            maxLength={120}
          />
        </div>
        <SaveIndicator state={saveState} />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="label text-xs" htmlFor={`status-${row.id}`}>
            Estado de pago
          </label>
          <select
            id={`status-${row.id}`}
            className="input"
            value={row.paymentStatus}
            onChange={(e) => onStatus(e.target.value as PaymentStatus)}
          >
            <option value="PAID">{PAYMENT_LABEL.PAID}</option>
            <option value="PARTIAL">{PAYMENT_LABEL.PARTIAL}</option>
            <option value="UNPAID">{PAYMENT_LABEL.UNPAID}</option>
          </select>
        </div>

        <div>
          <label className="label text-xs" htmlFor={`amount-${row.id}`}>
            Monto pagado (S/)
          </label>
          <input
            id={`amount-${row.id}`}
            className="input tabular-nums"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={amountText}
            onChange={(e) => onAmount(e.target.value)}
            onFocus={(e) => e.target.select()}
          />
        </div>

        <div>
          <label className="label text-xs" htmlFor={`phone-${row.id}`}>
            Teléfono
          </label>
          <input
            id={`phone-${row.id}`}
            className="input"
            type="tel"
            inputMode="tel"
            placeholder="987 654 321"
            value={row.phone ?? ""}
            onChange={(e) => onField({ phone: e.target.value })}
            maxLength={40}
          />
        </div>
      </div>

      {/* Barra de avance del pago de esta persona, se mueve al escribir. */}
      <MemberPaymentProgress amountPaid={row.amountPaid} feeAmount={feeAmount} />

      <button
        type="button"
        onClick={onToggleExpanded}
        className="text-sm font-medium text-brand"
        aria-expanded={expanded}
      >
        {expanded ? "Ocultar" : "Contacto de emergencia y notas"}
      </button>

      {expanded ? (
        <div className="space-y-3 border-t border-line pt-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label text-xs" htmlFor={`ec-name-${row.id}`}>
                Contacto de emergencia
              </label>
              <input
                id={`ec-name-${row.id}`}
                className="input"
                placeholder="Nombre de la persona"
                value={row.emergencyContactName ?? ""}
                onChange={(e) => onField({ emergencyContactName: e.target.value })}
                maxLength={120}
              />
            </div>
            <div>
              <label className="label text-xs" htmlFor={`ec-phone-${row.id}`}>
                Teléfono de emergencia
              </label>
              <input
                id={`ec-phone-${row.id}`}
                className="input"
                type="tel"
                inputMode="tel"
                placeholder="987 654 321"
                value={row.emergencyContactPhone ?? ""}
                onChange={(e) => onField({ emergencyContactPhone: e.target.value })}
                maxLength={40}
              />
            </div>
          </div>

          <div>
            <label className="label text-xs" htmlFor={`notes-${row.id}`}>
              Notas
            </label>
            <textarea
              id={`notes-${row.id}`}
              className="input min-h-16 resize-y"
              placeholder="Alergias, observaciones, acuerdos de pago…"
              value={row.notes ?? ""}
              onChange={(e) => onField({ notes: e.target.value })}
              maxLength={1000}
            />
          </div>

          <div className="flex justify-end">
            {confirmingDelete ? (
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted">¿Eliminar a {row.name}?</span>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => setConfirmingDelete(false)}
                >
                  No
                </button>
                <button type="button" className="btn-danger btn-sm" onClick={onDelete}>
                  Sí, eliminar
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn-danger btn-sm"
                onClick={() => setConfirmingDelete(true)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Eliminar integrante
              </button>
            )}
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
      ) : null}
    </div>
  );
}

function ReadOnlyRow({
  row,
  feeAmount,
}: {
  row: MemberDTO;
  feeAmount: number | null;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{row.name}</p>
          <div className="mt-1 space-y-0.5 text-sm text-muted">
            {row.phone ? <p>Tel: {row.phone}</p> : null}
            {row.emergencyContactName || row.emergencyContactPhone ? (
              <p>
                Emergencia: {row.emergencyContactName ?? "—"}
                {row.emergencyContactPhone ? ` · ${row.emergencyContactPhone}` : ""}
              </p>
            ) : null}
            {row.notes ? <p className="italic">{row.notes}</p> : null}
          </div>
        </div>
        <PaymentChip status={row.paymentStatus} />
      </div>

      <MemberPaymentProgress amountPaid={row.amountPaid} feeAmount={feeAmount} />
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  if (state === "idle") return <span className="w-24" aria-hidden="true" />;

  const map = {
    saving: {
      text: "Guardando…",
      className: "text-muted",
      Icon: LoaderCircle,
      spin: true,
    },
    saved: {
      text: "Guardado",
      className: "text-emerald-600 dark:text-emerald-400",
      Icon: Check,
      spin: false,
    },
    error: {
      text: "Error",
      className: "text-rose-600 dark:text-rose-400",
      Icon: TriangleAlert,
      spin: false,
    },
  } as const;

  const { text, className, Icon, spin } = map[state];
  return (
    <span
      role="status"
      className={`flex w-24 shrink-0 items-center justify-end gap-1 pt-3 text-xs font-semibold ${className}`}
    >
      <Icon
        className={`h-3.5 w-3.5 ${spin ? "animate-spin" : ""}`}
        aria-hidden="true"
      />
      {text}
    </span>
  );
}

// ---------------------------------------------------------------------------

function AddMemberButton({
  groupId,
  onCreated,
}: {
  groupId: string;
  onCreated: (member: MemberDTO) => void;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Aviso de nombre repetido: guarda lo que se escribió para poder reenviarlo
  // tal cual si la persona confirma que sí son dos personas distintas.
  const [duplicate, setDuplicate] = useState<{
    message: string;
    body: Record<string, string>;
  } | null>(null);

  function close() {
    setOpen(false);
    setDuplicate(null);
    setError(null);
  }

  async function send(body: Record<string, unknown>) {
    setSaving(true);
    setError(null);
    try {
      const { member } = await api<{ member: MemberDTO }>("/api/members", {
        method: "POST",
        body,
      });
      onCreated(member);
      close();
    } catch (e) {
      // 409 = ya hay alguien con ese nombre. No es un error: es una pregunta.
      if (e instanceof ApiError && e.status === 409) {
        setDuplicate({ message: e.message, body: body as Record<string, string> });
      } else {
        setError(e instanceof Error ? e.message : "Error inesperado.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function onSubmit(formData: FormData) {
    await send({
      groupId,
      name: String(formData.get("name") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      emergencyContactName: String(formData.get("emergencyContactName") ?? ""),
      emergencyContactPhone: String(formData.get("emergencyContactPhone") ?? ""),
    });
  }

  return (
    <>
      <button type="button" className="btn-primary" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        Agregar integrante
      </button>

      {open && duplicate ? (
        <Modal title="¿Es la misma persona?" onClose={close}>
          <div className="space-y-4">
            <p className="flex gap-3 text-sm">
              <TriangleAlert
                className="mt-0.5 h-5 w-5 shrink-0 text-amber-500"
                aria-hidden="true"
              />
              <span>{duplicate.message}</span>
            </p>

            <FormError message={error} />

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn-secondary" onClick={close}>
                No agregar
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={saving}
                onClick={() => void send({ ...duplicate.body, force: true })}
              >
                {saving ? "Agregando…" : "Sí, agregar igual"}
              </button>
            </div>
          </div>
        </Modal>
      ) : open ? (
        <Modal title="Agregar integrante" onClose={close}>
          <form action={onSubmit} className="space-y-4">
            <div>
              <label className="label" htmlFor="member-name">
                Nombre completo
              </label>
              <input
                id="member-name"
                name="name"
                className="input"
                placeholder="Juan Pérez"
                required
                maxLength={120}
                autoFocus
              />
            </div>

            <div>
              <label className="label" htmlFor="member-phone">
                Teléfono <span className="font-normal text-muted">(opcional)</span>
              </label>
              <input
                id="member-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                className="input"
                placeholder="987 654 321"
                maxLength={40}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="member-ec-name">
                  Contacto de emergencia
                </label>
                <input
                  id="member-ec-name"
                  name="emergencyContactName"
                  className="input"
                  placeholder="Nombre"
                  maxLength={120}
                />
              </div>
              <div>
                <label className="label" htmlFor="member-ec-phone">
                  Teléfono de emergencia
                </label>
                <input
                  id="member-ec-phone"
                  name="emergencyContactPhone"
                  type="tel"
                  inputMode="tel"
                  className="input"
                  placeholder="987 654 321"
                  maxLength={40}
                />
              </div>
            </div>

            <FormError message={error} />

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn-secondary" onClick={close}>
                Cancelar
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? "Agregando…" : "Agregar"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
