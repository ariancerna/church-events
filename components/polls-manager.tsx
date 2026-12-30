"use client";

import { useEffect, useState } from "react";
import {
  Minus,
  MonitorPlay,
  Pencil,
  Play,
  Plus,
  Square,
  Trash2,
  Trophy,
} from "lucide-react";

import { api } from "@/lib/api-client";
import { FormError, Modal } from "@/components/modal";
import { ShareLink } from "@/components/share-link";
import type { PollDTO } from "@/lib/types";
import { useRefreshOnLeave } from "@/lib/use-refresh-on-leave";

/**
 * Encuestas de predicción de un evento. Un evento puede tener varias en
 * paralelo, cada una con su pregunta, su link y su estado abierto/cerrado.
 * Admin y pastor pueden gestionarlas (ver `canManagePolls`).
 *
 * Cada cambio devuelve la encuesta tal y como quedó en el servidor, así que se
 * sustituye esa y no hace falta volver a pedir la página del evento.
 */
export function PollsManager({
  eventId,
  eventName,
  polls: initialPolls,
  canManage,
}: {
  eventId: string;
  eventName: string;
  polls: PollDTO[];
  canManage: boolean;
}) {
  const [polls, setPolls] = useState(initialPolls);
  const markChanged = useRefreshOnLeave();
  useEffect(() => setPolls(initialPolls), [initialPolls]);

  function onSaved(poll: PollDTO) {
    markChanged();
    setPolls((current) =>
      current.some((p) => p.id === poll.id)
        ? current.map((p) => (p.id === poll.id ? poll : p))
        : [...current, poll],
    );
  }

  function onDeleted(id: string) {
    markChanged();
    setPolls((current) => current.filter((p) => p.id !== id));
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">
            Encuestas <span className="text-muted">({polls.length})</span>
          </h2>
          <p className="text-sm text-muted">
            Votaciones para animar el evento. Cada una tiene su propio enlace.
          </p>
        </div>
        {canManage ? (
          <PollDialog eventId={eventId} label="Nueva encuesta" onSaved={onSaved} />
        ) : null}
      </div>

      {polls.length === 0 ? (
        <div className="card px-6 py-10 text-center">
          <p className="font-semibold">Todavía no hay encuestas</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
            {canManage
              ? 'Crea una, por ejemplo "¿Quién crees que gana el campamento?", y compártela por WhatsApp cuando quieras abrirla.'
              : "El pastor o el administrador todavía no ha creado ninguna."}
          </p>
        </div>
      ) : (
        <ul className="space-y-4">
          {polls.map((poll) => (
            <li key={poll.id}>
              <PollCard
                poll={poll}
                eventId={eventId}
                eventName={eventName}
                canManage={canManage}
                onSaved={onSaved}
                onDeleted={onDeleted}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PollCard({
  poll,
  eventId,
  eventName,
  canManage,
  onSaved,
  onDeleted,
}: {
  poll: PollDTO;
  eventId: string;
  eventName: string;
  canManage: boolean;
  onSaved: (poll: PollDTO) => void;
  onDeleted: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [pendingGroup, setPendingGroup] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggleActive() {
    setBusy(true);
    setError(null);
    try {
      const saved = await api<{ poll: PollDTO }>(`/api/polls/${poll.id}`, {
        method: "PATCH",
        body: { isActive: !poll.isActive },
      });
      onSaved(saved.poll);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cambiar el estado.");
    } finally {
      setBusy(false);
    }
  }

  /** Suma (delta > 0) o quita (delta < 0) votos a mano de un grupo. */
  async function adjustVotes(groupId: string, delta: number) {
    setPendingGroup(groupId);
    setError(null);
    try {
      const saved = await api<{ poll: PollDTO }>(`/api/polls/${poll.id}/manual-votes`, {
        method: "POST",
        body: { groupId, delta },
      });
      onSaved(saved.poll);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo registrar el voto.");
    } finally {
      setPendingGroup(null);
    }
  }

  const ordered = [...poll.results].sort((a, b) => b.votes - a.votes);
  // Quien gestiona ve la lista aunque esté a cero: es desde donde suma los
  // votos a mano, así que sin ella no tendría por dónde empezar.
  const showResults = poll.results.length > 0 && (poll.totalVotes > 0 || canManage);

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{poll.question}</h3>
          <p className="mt-0.5 text-sm text-muted">
            {poll.totalVotes} {poll.totalVotes === 1 ? "voto" : "votos"}
          </p>
        </div>
        <span
          className={`chip ${
            poll.isActive
              ? "bg-emerald-500/12 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300"
              : "bg-surface-2 text-muted ring-line"
          }`}
        >
          {poll.isActive ? "Abierta" : "Cerrada"}
        </span>
      </div>

      {showResults ? (
        <ul className="mt-4 space-y-2">
          {ordered.map((r, index) => (
            <li key={r.groupId}>
              <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-1.5">
                  {index === 0 && r.votes > 0 ? (
                    <Trophy className="h-4 w-4 shrink-0 text-gold" aria-label="En cabeza" />
                  ) : null}
                  <span className="truncate">{r.name}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="tabular-nums text-muted">
                    {r.votes} · {r.percent}%
                  </span>
                  {canManage ? (
                    <span className="flex items-center gap-1">
                      <button
                        type="button"
                        className="btn-secondary btn-icon-sm"
                        onClick={() => adjustVotes(r.groupId, -1)}
                        disabled={pendingGroup !== null || r.manualVotes === 0}
                        title={
                          r.manualVotes === 0
                            ? "Solo se pueden quitar votos registrados a mano"
                            : `Quitar un voto a mano de ${r.name}`
                        }
                        aria-label={`Quitar un voto a mano de ${r.name}`}
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn-secondary btn-icon-sm"
                        onClick={() => adjustVotes(r.groupId, 1)}
                        disabled={pendingGroup !== null}
                        title={`Sumar un voto a mano a ${r.name}`}
                        aria-label={`Sumar un voto a mano a ${r.name}`}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  ) : null}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-line">
                <div
                  className="h-full rounded-full bg-brand transition-[width]"
                  style={{ width: `${r.percent}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">
          Sin votos todavía. Los grupos que aparecen como opciones son los de
          este evento y se actualizan solos.
        </p>
      )}

      {canManage && showResults ? (
        <p className="mt-2.5 text-xs text-muted">
          {poll.manualVotes > 0
            ? `${poll.manualVotes} de los ${poll.totalVotes} votos se registraron a mano.`
            : "Con + y − registras a mano los votos de quien no puede votar por el enlace."}
        </p>
      ) : null}

      <div className="mt-4">
        <ShareLink
          path={`/votar/${poll.votingCode}`}
          label="Enlace público para votar"
          message={`${poll.question} — ${eventName}. ¡Vota aquí!`}
        />
      </div>

      {/* Pantalla para el proyector: QR gigante + marcador en vivo. */}
      <a
        href={`/votar/${poll.votingCode}/proyectar`}
        target="_blank"
        rel="noopener noreferrer"
        className="btn-secondary btn-sm mt-3 w-full"
      >
        <MonitorPlay className="h-4 w-4" aria-hidden="true" />
        Proyectar (QR grande + resultados en vivo)
      </a>

      {error ? (
        <p className="mt-3 text-sm font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : null}

      {canManage ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className={poll.isActive ? "btn-secondary btn-sm" : "btn-primary btn-sm"}
            onClick={toggleActive}
            disabled={busy}
          >
            {poll.isActive ? (
              <Square className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
            {busy ? "Guardando…" : poll.isActive ? "Cerrar votación" : "Abrir votación"}
          </button>
          <PollDialog
            eventId={eventId}
            poll={poll}
            label="Editar"
            className="btn-secondary btn-sm"
            onSaved={onSaved}
          />
          <DeletePoll poll={poll} onDeleted={onDeleted} />
        </div>
      ) : null}
    </div>
  );
}

function DeletePoll({
  poll,
  onDeleted,
}: {
  poll: PollDTO;
  onDeleted: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onDelete() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/polls/${poll.id}`, { method: "DELETE" });
      onDeleted(poll.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo eliminar.");
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn-danger btn-sm"
        onClick={() => setOpen(true)}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        Eliminar
      </button>
      {open ? (
        <Modal title="Eliminar encuesta" onClose={() => setOpen(false)}>
          <div className="space-y-4">
            <p className="text-sm text-muted">
              Se eliminará &ldquo;{poll.question}&rdquo; junto con sus{" "}
              {poll.totalVotes} voto(s). El enlace dejará de funcionar.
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
              <button
                type="button"
                className="btn-danger"
                onClick={onDelete}
                disabled={busy}
              >
                {busy ? "Eliminando…" : "Sí, eliminar"}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}

function PollDialog({
  eventId,
  poll,
  label,
  className,
  onSaved,
}: {
  eventId: string;
  poll?: PollDTO;
  label: string;
  className?: string;
  onSaved: (poll: PollDTO) => void;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(formData: FormData) {
    setSaving(true);
    setError(null);
    try {
      const body = {
        question: String(formData.get("question") ?? ""),
        isActive: formData.get("isActive") === "on",
      };
      const saved = poll
        ? await api<{ poll: PollDTO }>(`/api/polls/${poll.id}`, { method: "PATCH", body })
        : await api<{ poll: PollDTO }>("/api/polls", {
            method: "POST",
            body: { ...body, eventId },
          });
      setOpen(false);
      onSaved(saved.poll);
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
        {poll ? (
          <Pencil className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Plus className="h-4 w-4" aria-hidden="true" />
        )}
        {label}
      </button>

      {open ? (
        <Modal
          title={poll ? "Editar encuesta" : "Nueva encuesta"}
          onClose={() => setOpen(false)}
        >
          <form action={onSubmit} className="space-y-4">
            <div>
              <label className="label" htmlFor="poll-question">
                Pregunta
              </label>
              <textarea
                id="poll-question"
                name="question"
                className="input min-h-20 resize-y"
                defaultValue={poll?.question ?? ""}
                placeholder="¿Quién crees que gana el campamento?"
                required
                minLength={5}
                maxLength={200}
                autoFocus
              />
              <p className="mt-1.5 text-xs text-muted">
                Las opciones son los grupos de este evento y se generan solas.
              </p>
            </div>

            <label className="flex items-center gap-2.5 text-sm font-medium">
              <input
                type="checkbox"
                name="isActive"
                defaultChecked={poll?.isActive ?? false}
                className="h-4 w-4 rounded border-line accent-[var(--brand)]"
              />
              Abrir la votación ahora
            </label>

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
                {saving ? "Guardando…" : poll ? "Guardar cambios" : "Crear encuesta"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
