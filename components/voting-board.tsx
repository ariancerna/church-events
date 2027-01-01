"use client";

import { useEffect, useRef, useState } from "react";
import { CircleCheck, Lock, Trophy } from "lucide-react";

import { FormError } from "@/components/modal";
import { api } from "@/lib/api-client";
import type { PollResults } from "@/lib/data";
import { useLiveResults } from "@/lib/use-live-results";

export function VotingBoard({
  votingCode,
  initial,
}: {
  votingCode: string;
  initial: PollResults;
}) {
  const { results, confirmResults } = useLiveResults(votingCode, initial);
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
      confirmResults(data);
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

  const ordered = [...results.options].sort((a, b) => b.votes - a.votes);

  return (
    <div className="space-y-10">
      {!results.isActive ? (
        <p className="flex items-start gap-2.5 rounded-2xl bg-amber-500/12 p-4 font-medium text-warn">
          <Lock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          {results.totalVotes > 0
            ? "La votación está cerrada. Estos son los resultados finales."
            : "La votación aún no está abierta. Vuelve a entrar más tarde."}
        </p>
      ) : hasVoted ? (
        <p className="flex items-start gap-2.5 rounded-2xl bg-emerald-500/12 p-4 font-medium text-ok">
          <CircleCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          ¡Gracias por votar! Ya no puedes votar de nuevo desde este dispositivo.
        </p>
      ) : null}

      {/* --- Formulario de voto --- */}
      {ready && canVote ? (
        <div>
          <fieldset>
            <legend className="mb-4 font-display text-2xl font-bold">Elige un grupo</legend>
            <div className="space-y-2.5">
              {results.options.map((option) => {
                const active = selected === option.groupId;
                return (
                  <label
                    key={option.groupId}
                    className={`flex min-h-16 cursor-pointer items-center gap-4 rounded-2xl border-2 px-5 py-3 transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${
                      active
                        ? "border-primary bg-primary text-white"
                        : "border-line bg-surface hover:border-line-strong"
                    }`}
                  >
                    <input
                      type="radio"
                      name="grupo"
                      value={option.groupId}
                      checked={active}
                      onChange={() => setSelected(option.groupId)}
                      className="sr-only"
                    />
                    <span className="min-w-0 flex-1 break-words font-display text-xl font-bold leading-tight">
                      {option.name}
                    </span>
                    <CircleCheck
                      className={`h-6 w-6 shrink-0 transition ${active ? "" : "opacity-0"}`}
                      aria-hidden="true"
                    />
                  </label>
                );
              })}
            </div>
          </fieldset>

          {results.options.length === 0 ? (
            <p className="text-muted">Este evento todavía no tiene grupos para votar.</p>
          ) : null}

          <div className="mt-5">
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

          <div className="mt-4 space-y-4">
            <FormError message={error} />
            <button
              type="button"
              className="btn-primary min-h-14 w-full text-lg"
              onClick={onVote}
              disabled={sending || results.options.length === 0}
            >
              {sending ? "Enviando…" : "Votar"}
            </button>
          </div>
        </div>
      ) : null}

      {/* --- Marcador --- */}
      <section>
        <div className="mb-4 flex items-baseline justify-between gap-2">
          <h2 className="text-2xl font-bold">Resultados</h2>
          <span className="text-muted">
            {results.totalVotes} {results.totalVotes === 1 ? "voto" : "votos"}
          </span>
        </div>

        {results.options.length === 0 ? (
          <p className="text-muted">Todavía no hay grupos en este evento.</p>
        ) : (
          <ul className="space-y-2.5">
            {ordered.map((option, index) => (
              <li
                key={option.groupId}
                className="relative isolate overflow-hidden rounded-2xl border border-line bg-surface"
              >
                {/* La barra es el fondo de la fila: crece con cada voto. */}
                <div
                  aria-hidden="true"
                  className={`absolute inset-y-0 left-0 -z-10 transition-[width] duration-700 ${
                    index === 0 && option.votes > 0 ? "bg-accent/30" : "bg-accent/12"
                  }`}
                  style={{ width: `${option.percent}%` }}
                />
                <div className="flex min-h-16 items-center gap-3 px-4 py-3 sm:px-5">
                  {option.votes > 0 && index === 0 ? (
                    <Trophy
                      className="h-5 w-5 shrink-0 text-brand"
                      aria-label="En cabeza"
                    />
                  ) : null}
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-display text-lg font-bold leading-tight">
                      {option.name}
                    </span>
                    <span className="text-sm text-muted">
                      {option.votes} {option.votes === 1 ? "voto" : "votos"}
                      {myGroupId === option.groupId ? (
                        <strong className="text-fg"> · tu voto</strong>
                      ) : null}
                    </span>
                  </span>
                  <span className="font-display text-2xl font-extrabold">
                    {option.percent}%
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-4 text-sm text-muted">
          El marcador se actualiza solo cada pocos segundos.
        </p>
      </section>
    </div>
  );
}
