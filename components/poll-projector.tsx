"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Expand, Lock, Trophy } from "lucide-react";

import { api } from "@/lib/api-client";
import type { PollResults } from "@/lib/data";

const REFRESH_MS = 4000;

/** Colores del podio, del oro al bronce. */
const PODIUM = ["text-gold", "text-slate-400", "text-amber-700"];

/**
 * Pantalla para proyectar durante el evento: QR grande para que la gente
 * escanee y vote, y el marcador actualizándose en vivo al lado.
 *
 * Se refresca cada pocos segundos para que el público vea subir las barras
 * mientras votan, sin que nadie tenga que tocar nada.
 */
export function PollProjector({
  votingCode,
  qrDataUrl,
  voteUrl,
  initial,
}: {
  votingCode: string;
  qrDataUrl: string;
  voteUrl: string;
  initial: PollResults;
}) {
  const [results, setResults] = useState<PollResults>(initial);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    try {
      setResults(await api<PollResults>(`/api/votar/${votingCode}`));
    } catch {
      // Un fallo puntual de red no debe romper la proyección: se reintenta solo.
    }
  }, [votingCode]);

  useEffect(() => {
    const id = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await rootRef.current?.requestFullscreen();
      }
    } catch {
      // Algunos navegadores lo bloquean; no es crítico.
    }
  }

  const ordered = [...results.options].sort((a, b) => b.votes - a.votes);
  const leader = ordered[0];

  return (
    <div ref={rootRef} className="min-h-dvh bg-bg px-6 py-6 lg:px-10">
      {/* Encabezado: la pregunta, lo más grande posible */}
      <div className="mb-6 flex items-start justify-between gap-6">
        <div className="min-w-0">
          <p className="text-sm font-semibold uppercase tracking-widest text-muted">
            {results.eventName}
          </p>
          <h1 className="mt-1 text-balance text-3xl font-black leading-tight sm:text-4xl lg:text-5xl xl:text-6xl">
            {results.question}
          </h1>
        </div>

        <button
          type="button"
          onClick={toggleFullscreen}
          className="btn-secondary btn-sm shrink-0"
          title={isFullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
        >
          <Expand className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">
            {isFullscreen ? "Salir" : "Pantalla completa"}
          </span>
        </button>
      </div>

      {!results.isActive ? (
        <div className="mb-6 flex items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-5 py-4 text-lg font-bold text-amber-800 dark:text-amber-200">
          <Lock className="h-6 w-6 shrink-0" aria-hidden="true" />
          {results.totalVotes > 0
            ? "Votación cerrada — resultados finales"
            : "La votación todavía no está abierta"}
        </div>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,42%)_minmax(0,1fr)] lg:gap-12">
        {/* --- QR para escanear --- */}
        <div className="flex flex-col items-center">
          {/* Fondo blanco fijo: un QR sobre fondo oscuro no se escanea. */}
          <div className="rounded-3xl bg-white p-4 shadow-xl sm:p-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt="Código QR para votar"
              className="h-auto w-full max-w-[min(60vw,26rem)]"
            />
          </div>

          <p className="mt-5 text-center text-xl font-black tracking-tight sm:text-2xl">
            Escanea para votar
          </p>
          <p className="mt-1 break-all text-center font-mono text-sm text-muted sm:text-base">
            {voteUrl}
          </p>

          <p className="mt-4 rounded-full bg-brand/10 px-5 py-2 text-lg font-bold tabular-nums text-brand sm:text-xl">
            {results.totalVotes} {results.totalVotes === 1 ? "voto" : "votos"}
          </p>
        </div>

        {/* --- Marcador en vivo --- */}
        <div>
          {results.options.length === 0 ? (
            <p className="text-2xl text-muted">
              Este evento todavía no tiene grupos para votar.
            </p>
          ) : (
            <ul className="space-y-5">
              {ordered.map((option, index) => {
                const isLeader =
                  leader && option.votes > 0 && option.votes === leader.votes;
                return (
                  <li key={option.groupId}>
                    <div className="mb-2 flex items-end justify-between gap-4">
                      <span className="flex min-w-0 items-center gap-3 text-2xl font-bold sm:text-3xl lg:text-4xl">
                        {option.votes > 0 && index < 3 ? (
                          <Trophy
                            className={`h-7 w-7 shrink-0 sm:h-9 sm:w-9 ${PODIUM[index]}`}
                            aria-label={`Puesto ${index + 1}`}
                          />
                        ) : null}
                        <span className="truncate">{option.name}</span>
                      </span>
                      <span
                        className={`shrink-0 text-2xl font-black tabular-nums sm:text-3xl lg:text-4xl ${
                          isLeader ? "text-brand" : "text-muted"
                        }`}
                      >
                        {option.percent}%
                      </span>
                    </div>

                    <div className="h-8 w-full overflow-hidden rounded-full bg-line sm:h-10">
                      <div
                        className={`h-full rounded-full transition-[width] duration-700 ease-out ${
                          isLeader ? "bg-brand" : "bg-brand/50"
                        }`}
                        style={{ width: `${option.percent}%` }}
                      />
                    </div>

                    <p className="mt-1 text-base text-muted sm:text-lg">
                      {option.votes} {option.votes === 1 ? "voto" : "votos"}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
