"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CircleCheck, Lock, Trophy } from "lucide-react";

import { api } from "@/lib/api-client";
import type { PollResults } from "@/lib/data";

const REFRESH_MS = 6000;

/** Colores del podio, del oro al bronce. */
const PODIUM = ["text-gold", "text-slate-400", "text-amber-700"];

export function VotingBoard({
  votingCode,
  initial,
}: {
  votingCode: string;
  initial: PollResults;
}) {
  const [results, setResults] = useState<PollResults>(initial);
  const [myGroupId, setMyGroupId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [voterName, setVoterName] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const tokenRef = useRef<string>("");

  // Identificador de este navegador. Es un control básico contra el voto
  // repetido, no una autenticación: quien quiera puede borrarlo o cambiar de
  // dispositivo. Suficiente para algo lúdico de la iglesia.
  useEffect(() => {
    const KEY = "iglesia-voter-token";
    let token = localStorage.getItem(KEY);
    if (!token) {
      token = crypto.randomUUID() + crypto.randomUUID().slice(0, 8);
      localStorage.setItem(KEY, token);
    }
    tokenRef.current = token;
    setMyGroupId(localStorage.getItem(`iglesia-voto-${votingCode}`));
    setReady(true);
  }, [votingCode]);

  const refresh = useCallback(async () => {
    try {
      const fresh = await api<PollResults>(`/api/votar/${votingCode}`);
      setResults(fresh);
    } catch {
      // Un fallo de red puntual no debe romper la página: se reintenta solo.
    }
  }, [votingCode]);

  // Marcador en vivo.
  useEffect(() => {
    const id = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(id);
  }, [refresh]);

  async function onVote() {
    if (!selected) {
      setError("Elige un grupo antes de votar.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      const data = await api<PollResults & { myGroupId: string }>(
        `/api/votar/${votingCode}`,
        {
          method: "POST",
          body: {
            groupId: selected,
            voterName: voterName.trim(),
            voterToken: tokenRef.current,
          },
        },
      );
      setResults(data);
      setMyGroupId(data.myGroupId);
      localStorage.setItem(`iglesia-voto-${votingCode}`, data.myGroupId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo registrar tu voto.");
    } finally {
      setSending(false);
    }
  }

  const hasVoted = Boolean(myGroupId);
  const canVote = results.isActive && !hasVoted;

  // Ranking solo para las medallas; la lista se muestra ordenada por votos.
  const ordered = [...results.options].sort((a, b) => b.votes - a.votes);

  return (
    <div className="space-y-6">
      {!results.isActive ? (
        <div className="card flex items-start gap-2.5 border-amber-500/40 bg-amber-500/10 p-4 text-sm font-medium text-amber-800 dark:text-amber-200">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {results.totalVotes > 0
            ? "La votación está cerrada. Estos son los resultados finales."
            : "La votación aún no está abierta. Vuelve a entrar más tarde."}
        </div>
      ) : hasVoted ? (
        <div className="card flex items-start gap-2.5 border-emerald-500/40 bg-emerald-500/10 p-4 text-sm font-medium text-emerald-800 dark:text-emerald-200">
          <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ¡Gracias por votar! Ya no puedes votar de nuevo desde este dispositivo.
        </div>
      ) : null}

      {/* --- Formulario de voto --- */}
      {ready && canVote ? (
        <div className="card p-5">
          <fieldset>
            <legend className="label">Elige un grupo</legend>
            <div className="space-y-2">
              {results.options.map((option) => (
                <label
                  key={option.groupId}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3.5 transition ${
                    selected === option.groupId
                      ? "border-brand bg-brand/10"
                      : "border-line hover:bg-surface-2"
                  }`}
                >
                  <input
                    type="radio"
                    name="grupo"
                    value={option.groupId}
                    checked={selected === option.groupId}
                    onChange={() => setSelected(option.groupId)}
                    className="h-4 w-4 accent-[var(--brand)]"
                  />
                  <span className="font-medium">{option.name}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {results.options.length === 0 ? (
            <p className="text-sm text-muted">
              Este evento todavía no tiene grupos para votar.
            </p>
          ) : null}

          <div className="mt-4">
            <label className="label" htmlFor="voter-name">
              Tu nombre <span className="font-normal text-muted">(opcional)</span>
            </label>
            <input
              id="voter-name"
              className="input"
              value={voterName}
              onChange={(e) => setVoterName(e.target.value)}
              placeholder="¿Quién vota?"
              maxLength={80}
            />
          </div>

          {error ? (
            <p
              role="alert"
              className="mt-3 rounded-lg bg-rose-500/10 px-3 py-2.5 text-sm font-medium text-rose-700 ring-1 ring-inset ring-rose-500/30 dark:text-rose-300"
            >
              {error}
            </p>
          ) : null}

          <button
            type="button"
            className="btn-primary mt-4 w-full"
            onClick={onVote}
            disabled={sending || results.options.length === 0}
          >
            {sending ? "Enviando…" : "Votar"}
          </button>
        </div>
      ) : null}

      {/* --- Marcador --- */}
      <section className="card p-5">
        <div className="mb-4 flex items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Resultados</h2>
          <span className="text-sm text-muted">
            {results.totalVotes} {results.totalVotes === 1 ? "voto" : "votos"}
          </span>
        </div>

        {results.options.length === 0 ? (
          <p className="text-sm text-muted">Todavía no hay grupos en este evento.</p>
        ) : (
          <ul className="space-y-4">
            {ordered.map((option, index) => (
              <li key={option.groupId}>
                <div className="mb-1 flex items-baseline justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-medium">
                    {option.votes > 0 && index < 3 ? (
                      <Trophy
                        className={`h-4 w-4 shrink-0 ${PODIUM[index]}`}
                        aria-label={`Puesto ${index + 1}`}
                      />
                    ) : null}
                    {option.name}
                    {myGroupId === option.groupId ? (
                      <span className="text-xs font-semibold text-brand">
                        · tu voto
                      </span>
                    ) : null}
                  </span>
                  <span className="text-sm tabular-nums text-muted">
                    {option.votes} · {option.percent}%
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-line">
                  <div
                    className={`h-full rounded-full transition-[width] duration-500 ${
                      myGroupId === option.groupId ? "bg-brand" : "bg-brand/55"
                    }`}
                    style={{ width: `${option.percent}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-4 text-center text-xs text-muted">
          El marcador se actualiza solo cada pocos segundos.
        </p>
      </section>
    </div>
  );
}
