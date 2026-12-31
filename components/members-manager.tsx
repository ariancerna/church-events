"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PaymentStatus } from "@prisma/client";
import {
  Check,
  ChevronDown,
  LoaderCircle,
  RotateCw,
  Search,
  Trash2,
  TriangleAlert,
  UserPlus,
} from "lucide-react";

import { Avatar } from "@/components/avatar";
import type { Confirmed } from "@/components/group-workspace";
import { FormError, Modal } from "@/components/modal";
import { SectionHeader } from "@/components/page";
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

const STATUSES = ["UNPAID", "PARTIAL", "PAID"] as const;

const FILTERS = [
  { id: "todos", label: "Todos", matches: () => true },
  { id: "deben", label: "Deben", matches: (m: MemberDTO) => m.paymentStatus !== "PAID" },
  { id: "pagaron", label: "Pagaron", matches: (m: MemberDTO) => m.paymentStatus === "PAID" },
] as const;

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
  const [filterId, setFilterId] = useState<(typeof FILTERS)[number]["id"]>("todos");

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
    const { matches } = FILTERS.find((f) => f.id === filterId)!;
    return members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) &&
        // A quien se tiene abierto no se le esconde al cobrarle: hay que poder
        // ver que el pago quedó guardado.
        (matches(m) || expanded[m.id]),
    );
  }, [members, query, filterId, expanded]);

  function toggle(id: string) {
    // Al cerrar la ficha se quitan sus casillas, y en el iPhone eso ocurre sin
    // que la que tenía el cursor avise de que lo perdió.
    const [focusedId, field] = focused.current?.split(":") ?? [];
    if (expanded[id] && focusedId === id) onBlur(id, field as Field);
    setExpanded((e) => ({ ...e, [id]: !e[id] }));
  }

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
    <section>
      <SectionHeader
        title="Integrantes"
        count={members.length}
        action={canEdit ? <AddMemberButton groupId={groupId} onCreated={onAdded} /> : null}
      />

      {members.length > 0 ? (
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar integrantes">
            {FILTERS.map((filter) => (
              <button
                key={filter.id}
                type="button"
                aria-pressed={filterId === filter.id}
                onClick={() => setFilterId(filter.id)}
                className={`pill ${filterId === filter.id ? "pill-active" : ""}`}
              >
                {filter.label}
                <span className="tabular-nums">{members.filter(filter.matches).length}</span>
              </button>
            ))}
          </div>
          {members.length > 6 ? (
            <div className="relative flex-1 sm:max-w-xs sm:ml-auto">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                className="input pl-10"
                placeholder="Buscar por nombre"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Buscar integrante"
              />
            </div>
          ) : null}
        </div>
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
        <EmptyState
          title={
            query.trim()
              ? "Nadie coincide con la búsqueda"
              : filterId === "deben"
                ? "Nadie debe nada"
                : "Todavía nadie ha pagado"
          }
        />
      ) : (
        <ul className="list list-2">
          {visible.map((member) => {
            const keys = [paymentKey(member.id), detailsKey(member.id)];
            const open = !!expanded[member.id];
            return (
              <li key={member.id}>
                <MemberRow
                  member={member}
                  feeAmount={feeAmount}
                  saveState={combineStates(keys.map((k) => state[k] ?? "idle"))}
                  open={open}
                  onToggle={() => toggle(member.id)}
                />

                {/* Se ve aunque la ficha esté cerrada: un pago que no se guardó
                    no puede quedar escondido. */}
                {keys
                  .filter((k) => errors[k])
                  .map((k) => (
                    <RowError key={k} message={errors[k]} onRetry={() => queue.retry(k)} />
                  ))}

                {open ? (
                  <div className="px-4 pb-5 sm:pl-[4.75rem] sm:pr-5">
                    {canEdit ? (
                      <MemberEditor
                        member={member}
                        draft={drafts[member.id] ?? {}}
                        savingPayment={state[keys[0]] === "saving"}
                        deleteError={errors[deleteKey(member.id)]}
                        feeAmount={feeAmount}
                        onText={(field, text) => onText(member.id, field, text)}
                        onFocusField={(field) =>
                          (focused.current = `${member.id}:${field}`)
                        }
                        onBlurField={(field) => onBlur(member.id, field)}
                        onStatus={(status) => onStatusChange(member, status)}
                        onDelete={() => onDelete(member.id)}
                      />
                    ) : (
                      <MemberDetails member={member} feeAmount={feeAmount} />
                    )}
                  </div>
                ) : null}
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

const AVATAR_TONE = { PAID: "ok", PARTIAL: "warn", UNPAID: "neutral" } as const;

/** La fila cerrada: quién es, cuánto lleva pagado y si se está guardando algo. */
function MemberRow({
  member,
  feeAmount,
  saveState,
  open,
  onToggle,
}: {
  member: MemberDTO;
  feeAmount: number | null;
  saveState: SaveState;
  open: boolean;
  onToggle: () => void;
}) {
  const saving = SAVE_TEXT[saveState];
  return (
    <>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-surface-2 sm:gap-4 sm:px-5"
      >
        <Avatar name={member.name} tone={AVATAR_TONE[member.paymentStatus]} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 break-words font-semibold leading-snug">
            {member.name}
          </span>
          <span className="mt-0.5 block text-sm tabular-nums text-muted">
            {saving ? (
              <span className={`inline-flex items-center gap-1 font-semibold ${saving.className}`}>
                <saving.Icon
                  className={`h-3.5 w-3.5 ${saveState === "saving" ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                {saving.text}
              </span>
            ) : (
              <>
                {formatCurrency(member.amountPaid)}
                {feeAmount ? ` de ${formatCurrency(feeAmount)}` : ""}
              </>
            )}
          </span>
        </span>
        <PaymentChip status={member.paymentStatus} />
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-muted transition ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>
      {/* Lo mismo, para lectores de pantalla: dentro del botón no se anuncia. */}
      <span role="status" className="sr-only">
        {saving ? `${member.name}: ${saving.text}` : ""}
      </span>
    </>
  );
}

const SAVE_TEXT = {
  idle: null,
  saving: { text: "Guardando…", className: "text-muted", Icon: LoaderCircle },
  saved: { text: "Guardado", className: "text-ok", Icon: Check },
  error: { text: "No se guardó", className: "text-bad", Icon: TriangleAlert },
} as const;

function RowError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="mx-4 mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-500/10 px-3.5 py-2.5 text-sm font-medium text-bad"
    >
      <span className="min-w-0 flex-1 basis-56">{message}</span>
      {onRetry ? (
        <button type="button" className="btn-secondary btn-sm" onClick={onRetry}>
          <RotateCw className="h-4 w-4" aria-hidden="true" />
          Reintentar
        </button>
      ) : null}
    </div>
  );
}

/** La ficha abierta: primero el pago, que es a lo que se viene; luego los datos. */
function MemberEditor({
  member,
  draft,
  savingPayment,
  deleteError,
  feeAmount,
  onText,
  onFocusField,
  onBlurField,
  onStatus,
  onDelete,
}: {
  member: MemberDTO;
  draft: Draft;
  savingPayment: boolean;
  deleteError?: string;
  feeAmount: number | null;
  onText: (field: Field, text: string) => void;
  onFocusField: (field: Field) => void;
  onBlurField: (field: Field) => void;
  onStatus: (status: PaymentStatus) => void;
  onDelete: () => void;
}) {
  const [confirming, setConfirming] = useState<"unpaid" | "delete" | null>(null);

  /** Lo que se está escribiendo o, si no hay nada a medias, lo guardado. */
  const field = (name: Field) => ({
    value: draft[name] ?? String(member[name] ?? ""),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onText(name, e.target.value),
    onFocus: () => onFocusField(name),
    onBlur: () => onBlurField(name),
  });

  function choose(status: PaymentStatus) {
    // "No pagó" borra el monto, y aquí se toca sin querer más fácil que en una
    // lista desplegable. Si hay dinero anotado, se pregunta.
    if (status === "UNPAID" && member.amountPaid > 0) {
      setConfirming("unpaid");
      return;
    }
    setConfirming(null);
    if (status !== member.paymentStatus) onStatus(status);
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <div>
          <p className="label" id={`status-label-${member.id}`}>
            Estado de pago
          </p>
          {/* Marca lo guardado, no lo tocado: cambia cuando el servidor lo
              confirma. Mientras tanto se ve apagado y arriba dice "Guardando…". */}
          <div
            id={`status-${member.id}`}
            role="group"
            aria-labelledby={`status-label-${member.id}`}
            aria-busy={savingPayment}
            className={`grid grid-cols-3 gap-1 rounded-2xl bg-surface-2 p-1 transition ${
              savingPayment ? "opacity-60" : ""
            }`}
          >
            {STATUSES.map((status) => {
              const active = member.paymentStatus === status;
              return (
                <button
                  key={status}
                  type="button"
                  aria-pressed={active}
                  onClick={() => choose(status)}
                  className={`min-h-10 rounded-xl px-1 text-sm font-semibold transition ${
                    active ? "bg-primary text-white" : "text-muted hover:text-fg"
                  }`}
                >
                  {PAYMENT_LABEL[status]}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="label" htmlFor={`amount-${member.id}`}>
            Monto pagado (S/)
          </label>
          <input
            id={`amount-${member.id}`}
            className="input font-display text-xl font-bold"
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
      </div>

      {confirming === "unpaid" ? (
        <Confirm
          question={`Se borrarán los ${formatCurrency(member.amountPaid)} anotados.`}
          yes="Sí, borrar el pago"
          onNo={() => setConfirming(null)}
          onYes={() => {
            setConfirming(null);
            onStatus("UNPAID");
          }}
        />
      ) : null}

      {/* Solo se mueve cuando el pago está guardado. */}
      <MemberPaymentProgress amountPaid={member.amountPaid} feeAmount={feeAmount} />

      <details className="group rounded-2xl border border-line">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          Nombre, contacto y notas
          <ChevronDown
            className="h-4 w-4 text-muted transition group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>

        <div className="space-y-4 border-t border-line p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor={`name-${member.id}`}>
                Nombre completo
              </label>
              <input
                id={`name-${member.id}`}
                className="input"
                {...field("name")}
                maxLength={120}
              />
            </div>
            <div>
              <label className="label" htmlFor={`phone-${member.id}`}>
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
            <div>
              <label className="label" htmlFor={`ec-name-${member.id}`}>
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
              <label className="label" htmlFor={`ec-phone-${member.id}`}>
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
            <label className="label" htmlFor={`notes-${member.id}`}>
              Notas
            </label>
            <textarea
              id={`notes-${member.id}`}
              className="input min-h-20 resize-y"
              placeholder="Alergias, observaciones, acuerdos de pago…"
              {...field("notes")}
              maxLength={1000}
            />
          </div>

          {confirming === "delete" ? (
            <Confirm
              question={`¿Eliminar a ${member.name}?`}
              yes="Sí, eliminar"
              onNo={() => setConfirming(null)}
              onYes={onDelete}
            />
          ) : (
            <button
              type="button"
              className="btn-danger btn-sm"
              onClick={() => setConfirming("delete")}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Eliminar integrante
            </button>
          )}
          <FormError message={deleteError ?? null} />
        </div>
      </details>
    </div>
  );
}

/** Una pregunta en el mismo sitio, sin abrir otra ventana. */
function Confirm({
  question,
  yes,
  onYes,
  onNo,
}: {
  question: string;
  yes: string;
  onYes: () => void;
  onNo: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-500/10 px-3.5 py-2.5"
    >
      <span className="min-w-0 flex-1 basis-48 text-sm font-medium">{question}</span>
      <span className="flex gap-2">
        <button type="button" className="btn-secondary btn-sm" onClick={onNo}>
          No
        </button>
        <button type="button" className="btn-danger-solid btn-sm" onClick={onYes}>
          {yes}
        </button>
      </span>
    </div>
  );
}

/** La ficha para quien solo mira. */
function MemberDetails({
  member,
  feeAmount,
}: {
  member: MemberDTO;
  feeAmount: number | null;
}) {
  const emergency = [member.emergencyContactName, member.emergencyContactPhone]
    .filter(Boolean)
    .join(" · ");
  const rows = [
    { label: "Teléfono", value: member.phone },
    { label: "Emergencia", value: emergency },
    { label: "Notas", value: member.notes },
  ].filter((row) => row.value);

  return (
    <div className="space-y-4">
      <MemberPaymentProgress amountPaid={member.amountPaid} feeAmount={feeAmount} />
      {rows.length > 0 ? (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
          {rows.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-muted">{row.label}</dt>
              <dd className="whitespace-pre-line break-words">{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-muted">No tiene datos de contacto anotados.</p>
      )}
    </div>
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
        <UserPlus className="h-4 w-4" aria-hidden="true" />
        Agregar integrante
      </button>

      {open && duplicate ? (
        <Modal title="¿Es la misma persona?" onClose={close}>
          <div className="space-y-4">
            <p className="flex gap-3 text-sm">
              <TriangleAlert
                className="mt-0.5 h-5 w-5 shrink-0 text-warn"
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
