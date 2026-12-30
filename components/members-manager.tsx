"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PaymentStatus } from "@prisma/client";
import {
  Check,
  LoaderCircle,
  Plus,
  RotateCw,
  Trash2,
  TriangleAlert,
} from "lucide-react";

import type { Confirmed } from "@/components/group-workspace";
import { FormError, Modal } from "@/components/modal";
import { EmptyState, MemberPaymentProgress, PaymentChip } from "@/components/ui";
import { ApiError, api } from "@/lib/api-client";
import { PAYMENT_LABEL, formatCurrency } from "@/lib/format";
import { parseAmount, statusForAmount } from "@/lib/payment-rules";
import { SaveQueue } from "@/lib/save-queue";
import type { MemberDTO, Stats } from "@/lib/types";
import { useRefreshOnLeave } from "@/lib/use-refresh-on-leave";

type SaveState = "idle" | "saving" | "saved" | "error";

type TextField =
  | "name"
  | "phone"
  | "emergencyContactName"
  | "emergencyContactPhone"
  | "notes";
type Field = TextField | "amountPaid";
type MemberPatch = Partial<Pick<MemberDTO, TextField | "amountPaid" | "paymentStatus">>;

/** Lo escrito en las casillas de una persona que aún no está confirmado. */
type Draft = Partial<Record<Field, string>>;

type Props = {
  groupId: string;
  /** Solo lo que el servidor ha confirmado (ver `GroupWorkspace`). */
  members: MemberDTO[];
  feeAmount: number | null;
  /** false = vista de solo lectura (pastor). */
  canEdit: boolean;
  onConfirmed: (confirmed: Confirmed) => void;
  onAdded: (confirmed: Confirmed) => void;
  onRemoved: (id: string, stats: Stats) => void;
};

const DEBOUNCE_MS = 700;

// El pago y los datos de cada persona se guardan por separado: un nombre vacío
// que el servidor rechace no puede arrastrar consigo un pago que sí es válido.
const paymentKey = (id: string) => `${id}:pago`;
const detailsKey = (id: string) => `${id}:datos`;
const deleteKey = (id: string) => `${id}:borrar`;
const keyFor = (id: string, field: Field) =>
  field === "amountPaid" ? paymentKey(id) : detailsKey(id);
const memberIdOf = (key: string) => key.split(":")[0];

export function MembersManager({
  groupId,
  members,
  feeAmount,
  canEdit,
  onConfirmed,
  onAdded,
  onRemoved,
}: Props) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [state, setState] = useState<Record<string, SaveState>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");

  /** La casilla donde está el cursor: no se le cambia el texto a nadie en la mano. */
  const focused = useRef<string | null>(null);
  const mounted = useRef(true);

  const setKeyState = (key: string, value: SaveState) =>
    setState((s) => ({ ...s, [key]: value }));
  const setError = (key: string, message: string | null) =>
    setErrors((e) => {
      const next = { ...e };
      if (message) next[key] = message;
      else delete next[key];
      return next;
    });

  /** La casilla vuelve a enseñar lo que hay guardado. */
  function dropDraft(id: string, fields: Field[]) {
    setDrafts((d) => {
      const next = { ...d[id] };
      for (const field of fields) delete next[field];
      return { ...d, [id]: next };
    });
  }

  function onSaved(key: string, patch: MemberPatch, confirmed: Confirmed) {
    const id = memberIdOf(key);
    onConfirmed(confirmed);
    dropDraft(
      id,
      (Object.keys(patch) as (keyof MemberPatch)[]).filter(
        (field): field is Field =>
          field !== "paymentStatus" &&
          focused.current !== `${id}:${field}` &&
          !queue.holds(key, field),
      ),
    );
    setError(key, null);
    setKeyState(key, "saved");
    setTimeout(
      () => setState((s) => (s[key] === "saved" ? { ...s, [key]: "idle" } : s)),
      2000,
    );
  }

  /** Qué es lo que no se guardó, dicho para quien lo escribió. */
  function describeFailure(key: string, patch: MemberPatch) {
    return key === paymentKey(memberIdOf(key))
      ? `No se guardó el pago (${describePayment(patch)}); sigue como estaba.`
      : "No se guardaron los datos.";
  }

  /**
   * Avisa cuando la fila ya no está en pantalla para enseñarlo ahí. Es una
   * ventana del navegador, fea pero imposible de no ver: un pago perdido en
   * silencio es justo lo que hay que evitar.
   */
  function alertFailures(failures: [key: string, patch: MemberPatch][]) {
    if (failures.length === 0) return;
    const lines = failures.map(([key, patch]) => {
      const name = members.find((m) => m.id === memberIdOf(key))?.name ?? "Integrante";
      return `${name}: ${describeFailure(key, patch)}`;
    });
    window.alert([...lines, "Vuelve al grupo e inténtalo de nuevo."].join("\n"));
  }

  function onFailed(key: string, patch: MemberPatch, error: unknown) {
    const id = memberIdOf(key);
    if (!mounted.current) {
      alertFailures([[key, patch]]);
      return;
    }

    // El monto vuelve al guardado. Los textos se quedan: son para corregirlos.
    if (key === paymentKey(id)) dropDraft(id, ["amountPaid"]);
    const reason =
      error instanceof ApiError
        ? error.message
        : "No hay conexión con el servidor. Revisa tu internet.";
    setKeyState(key, "error");
    setError(key, `${describeFailure(key, patch)} ${reason}`);
  }

  // La cola vive tanto como la pantalla, pero tiene que llamar siempre a las
  // funciones del último render.
  const handlers = useRef({ onSaved, onFailed, alertFailures });
  handlers.current = { onSaved, onFailed, alertFailures };

  const [queue] = useState(
    () =>
      new SaveQueue<MemberPatch, Confirmed>({
        delayMs: DEBOUNCE_MS,
        send: (key, body) =>
          api<Confirmed>(`/api/members/${memberIdOf(key)}`, {
            method: "PATCH",
            body,
            keepalive: true,
          }),
        onSending: (key) => setKeyState(key, "saving"),
        onSaved: (key, patch, result) => handlers.current.onSaved(key, patch, result),
        onFailed: (key, patch, error) => handlers.current.onFailed(key, patch, error),
      }),
  );

  const markChanged = useRefreshOnLeave(() => queue.idle());

  function push(key: string, patch: MemberPatch, now = false) {
    markChanged();
    setError(key, null);
    setKeyState(key, "saving");
    queue.push(key, patch, {
      now,
      // De un pago que falló ya se avisó y la casilla volvió atrás: no puede
      // reaparecer mezclado con el siguiente cambio.
      replaceFailed: key === paymentKey(memberIdOf(key)),
    });
  }

  useEffect(() => {
    mounted.current = true;

    // Cerrar la pestaña: se manda lo que falte y, como no se podrá ver si
    // llegó, el navegador pregunta antes de salir.
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!queue.isBusy() && queue.failures().length === 0) return;
      queue.flush();
      e.preventDefault();
    };
    // En el celular lo normal no es cerrar sino cambiar de app, y desde ahí el
    // sistema puede matar la página sin avisar.
    const onHide = () => {
      if (document.visibilityState === "hidden") queue.flush();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("visibilitychange", onHide);

    return () => {
      mounted.current = false;
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("visibilitychange", onHide);
      queue.flush();

      // Lo que ya había fallado: quizá justo al salir, sin tiempo de leerlo.
      const failures = queue.failures();
      setTimeout(() => handlers.current.alertFailures(failures), 0);
    };
  }, [queue]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => m.name.toLowerCase().includes(q));
  }, [members, query]);

  function onText(id: string, field: Field, text: string) {
    setDrafts((d) => ({ ...d, [id]: { ...d[id], [field]: text } }));

    if (field !== "amountPaid") {
      push(detailsKey(id), { [field]: text });
      return;
    }

    const amountPaid = parseAmount(text);
    if (amountPaid === null) {
      // Está borrando para escribir otro monto: todavía no hay nada que guardar.
      queue.cancel(paymentKey(id));
      setKeyState(paymentKey(id), "idle");
      return;
    }
    // El estado se deduce del monto. El select sigue disponible por si hay un
    // caso especial (por ejemplo, una beca).
    const paymentStatus = statusForAmount(amountPaid, feeAmount);
    push(paymentKey(id), { amountPaid, ...(paymentStatus && { paymentStatus }) });
  }

  function onStatusChange(member: MemberDTO, paymentStatus: PaymentStatus) {
    const typed = parseAmount(drafts[member.id]?.amountPaid ?? "");
    const patch: MemberPatch = { paymentStatus };
    // Atajo cómodo: marcar "Pagado" con monto todavía en 0 y costo definido
    // rellena el monto completo. Siempre se puede corregir a mano.
    if (
      paymentStatus === "PAID" &&
      feeAmount != null &&
      (typed ?? member.amountPaid) === 0
    ) {
      patch.amountPaid = feeAmount;
    }
    if (paymentStatus === "UNPAID") patch.amountPaid = 0;

    if (patch.amountPaid !== undefined) dropDraft(member.id, ["amountPaid"]);
    push(paymentKey(member.id), patch, true);
  }

  function onBlur(id: string, field: Field) {
    focused.current = null;
    // Al salir de la casilla del monto no hace falta esperar a que siga.
    if (field === "amountPaid") queue.flush();
    // Si no queda nada por guardar (o se dejó vacía), se ve lo guardado.
    if (!queue.holds(keyFor(id, field), field)) dropDraft(id, [field]);
  }

  async function onDelete(id: string) {
    try {
      const { stats } = await api<{ stats: Stats }>(`/api/members/${id}`, {
        method: "DELETE",
      });
      queue.forget(paymentKey(id));
      queue.forget(detailsKey(id));
      onRemoved(id, stats);
    } catch (error) {
      setError(
        deleteKey(id),
        error instanceof Error ? error.message : "No se pudo eliminar.",
      );
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          Integrantes{" "}
          <span className="text-muted">({members.length})</span>
        </h2>
        {canEdit ? <AddMemberButton groupId={groupId} onCreated={onAdded} /> : null}
      </div>

      {members.length > 6 ? (
        <input
          type="search"
          className="input"
          placeholder="Buscar por nombre…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Buscar integrante"
        />
      ) : null}

      {members.length === 0 ? (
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
          {visible.map((member) => {
            const keys = [paymentKey(member.id), detailsKey(member.id)];
            return (
              <li key={member.id} className="card p-4">
                {canEdit ? (
                  <EditableRow
                    member={member}
                    draft={drafts[member.id] ?? {}}
                    saveState={combineStates(keys.map((k) => state[k] ?? "idle"))}
                    savingPayment={state[keys[0]] === "saving"}
                    errors={[
                      ...keys
                        .filter((k) => errors[k])
                        .map((k) => ({ message: errors[k], retry: () => queue.retry(k) })),
                      ...(errors[deleteKey(member.id)]
                        ? [{ message: errors[deleteKey(member.id)] }]
                        : []),
                    ]}
                    expanded={!!expanded[member.id]}
                    feeAmount={feeAmount}
                    onToggleExpanded={() =>
                      setExpanded((e) => ({ ...e, [member.id]: !e[member.id] }))
                    }
                    onText={(field, text) => onText(member.id, field, text)}
                    onFocusField={(field) =>
                      (focused.current = `${member.id}:${field}`)
                    }
                    onBlurField={(field) => onBlur(member.id, field)}
                    onStatus={(status) => onStatusChange(member, status)}
                    onDelete={() => onDelete(member.id)}
                  />
                ) : (
                  <ReadOnlyRow row={member} feeAmount={feeAmount} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

/** Lo más importante de los dos guardados de una fila: el error, luego lo que falta. */
function combineStates(states: SaveState[]): SaveState {
  return (
    (["error", "saving", "saved"] as const).find((s) => states.includes(s)) ?? "idle"
  );
}

function describePayment({ amountPaid, paymentStatus }: MemberPatch): string {
  return [
    amountPaid !== undefined ? formatCurrency(amountPaid) : null,
    paymentStatus ? PAYMENT_LABEL[paymentStatus] : null,
  ]
    .filter(Boolean)
    .join(", ");
}

function EditableRow({
  member,
  draft,
  saveState,
  savingPayment,
  errors,
  expanded,
  feeAmount,
  onToggleExpanded,
  onText,
  onFocusField,
  onBlurField,
  onStatus,
  onDelete,
}: {
  member: MemberDTO;
  draft: Draft;
  saveState: SaveState;
  savingPayment: boolean;
  errors: { message: string; retry?: () => void }[];
  expanded: boolean;
  feeAmount: number | null;
  onToggleExpanded: () => void;
  onText: (field: Field, text: string) => void;
  onFocusField: (field: Field) => void;
  onBlurField: (field: Field) => void;
  onStatus: (status: PaymentStatus) => void;
  onDelete: () => void;
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  /** Lo que se está escribiendo o, si no hay nada a medias, lo guardado. */
  const field = (name: Field) => ({
    value: draft[name] ?? String(member[name] ?? ""),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onText(name, e.target.value),
    onFocus: () => onFocusField(name),
    onBlur: () => onBlurField(name),
  });

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <label className="sr-only" htmlFor={`name-${member.id}`}>
            Nombre del integrante
          </label>
          <input
            id={`name-${member.id}`}
            className="input font-semibold"
            {...field("name")}
            maxLength={120}
          />
        </div>
        <SaveIndicator state={saveState} />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="label text-xs" htmlFor={`status-${member.id}`}>
            Estado de pago
          </label>
          <select
            id={`status-${member.id}`}
            // Enseña lo guardado, no lo elegido: cambia cuando el servidor lo
            // confirma. Mientras tanto se ve apagado y arriba pone "Guardando…".
            className={`input ${savingPayment ? "opacity-60" : ""}`}
            aria-busy={savingPayment}
            value={member.paymentStatus}
            onChange={(e) => onStatus(e.target.value as PaymentStatus)}
          >
            <option value="PAID">{PAYMENT_LABEL.PAID}</option>
            <option value="PARTIAL">{PAYMENT_LABEL.PARTIAL}</option>
            <option value="UNPAID">{PAYMENT_LABEL.UNPAID}</option>
          </select>
        </div>

        <div>
          <label className="label text-xs" htmlFor={`amount-${member.id}`}>
            Monto pagado (S/)
          </label>
          <input
            id={`amount-${member.id}`}
            className="input tabular-nums"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            {...field("amountPaid")}
            onFocus={(e) => {
              onFocusField("amountPaid");
              e.target.select();
            }}
          />
        </div>

        <div>
          <label className="label text-xs" htmlFor={`phone-${member.id}`}>
            Teléfono
          </label>
          <input
            id={`phone-${member.id}`}
            className="input"
            type="tel"
            inputMode="tel"
            placeholder="987 654 321"
            {...field("phone")}
            maxLength={40}
          />
        </div>
      </div>

      {/* Barra de avance del pago: solo se mueve cuando el pago está guardado. */}
      <MemberPaymentProgress amountPaid={member.amountPaid} feeAmount={feeAmount} />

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
              <label className="label text-xs" htmlFor={`ec-name-${member.id}`}>
                Contacto de emergencia
              </label>
              <input
                id={`ec-name-${member.id}`}
                className="input"
                placeholder="Nombre de la persona"
                {...field("emergencyContactName")}
                maxLength={120}
              />
            </div>
            <div>
              <label className="label text-xs" htmlFor={`ec-phone-${member.id}`}>
                Teléfono de emergencia
              </label>
              <input
                id={`ec-phone-${member.id}`}
                className="input"
                type="tel"
                inputMode="tel"
                placeholder="987 654 321"
                {...field("emergencyContactPhone")}
                maxLength={40}
              />
            </div>
          </div>

          <div>
            <label className="label text-xs" htmlFor={`notes-${member.id}`}>
              Notas
            </label>
            <textarea
              id={`notes-${member.id}`}
              className="input min-h-16 resize-y"
              placeholder="Alergias, observaciones, acuerdos de pago…"
              {...field("notes")}
              maxLength={1000}
            />
          </div>

          <div className="flex justify-end">
            {confirmingDelete ? (
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted">¿Eliminar a {member.name}?</span>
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

      {errors.map(({ message, retry }) => (
        <div
          key={message}
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-700 dark:text-rose-300"
        >
          <span className="min-w-0 flex-1 basis-56">{message}</span>
          {retry ? (
            <button type="button" className="btn-secondary btn-sm" onClick={retry}>
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              Reintentar
            </button>
          ) : null}
        </div>
      ))}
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
  onCreated: (confirmed: Confirmed) => void;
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
      onCreated(await api<Confirmed>("/api/members", { method: "POST", body }));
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
