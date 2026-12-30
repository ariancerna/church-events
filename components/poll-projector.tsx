"use client";

import { useEffect, useRef, useState } from "react";
import { Expand, Lock, Trophy } from "lucide-react";

import type { PollResults } from "@/lib/data";
import { useLiveResults } from "@/lib/use-live-results";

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
  const { results } = useLiveResults(votingCode, initial, { activeMs: 4000 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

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
    // Siempre en azul oscuro, esté el tema que esté: en una sala a oscuras una
    // pantalla blanca deslumbra y el QR se distingue peor.
    <div ref={rootRef} className="frame flex min-h-dvh flex-col px-6 py-6 lg:px-12 lg:py-10">
      <div className="mb-8 flex items-start justify-between gap-6">
        <div className="min-w-0">
          <p className="on-frame text-base font-semibold sm:text-xl">{results.eventName}</p>
          <h1 className="mt-2 text-balance break-words text-4xl font-extrabold leading-[1.02] tracking-[-0.04em] sm:text-5xl lg:text-6xl xl:text-7xl">
            {results.question}
          </h1>
        </div>

        <button
          type="button"
          onClick={toggleFullscreen}
          className="btn-glass btn-sm shrink-0"
          aria-label={isFullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
        >
          <Expand className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">
            {isFullscreen ? "Salir" : "Pantalla completa"}
          </span>
        </button>
      </div>

      {!results.isActive ? (
        <p className="mb-8 flex w-fit items-center gap-3 rounded-full bg-white px-6 py-3 text-lg font-bold text-[#141a29] sm:text-xl">
          <Lock className="h-6 w-6 shrink-0" aria-hidden="true" />
          {results.totalVotes > 0
            ? "Votación cerrada: resultados finales"
            : "La votación todavía no está abierta"}
        </p>
      ) : null}

      <div className="grid flex-1 items-center gap-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-16">
        {/* --- QR para escanear --- */}
        <div className="flex flex-col items-center text-center">
          {/* Fondo blanco fijo: un QR sobre fondo oscuro no se escanea. */}
          <div className="relative">
            <span className="ripples" aria-hidden="true" />
            <div className="rounded-3xl bg-white p-4 sm:p-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrDataUrl}
                alt="Código QR para votar"
                className="h-auto w-full max-w-[min(60vw,24rem)]"
              />
            </div>
          </div>
          <p className="mt-6 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            Escanea para votar
          </p>
          <p className="on-frame mt-2 break-all text-sm sm:text-base">{voteUrl}</p>
        </div>

        {/* --- Marcador en vivo --- */}
        <div>
          <p className="mb-5 font-display text-2xl font-bold sm:text-3xl">
            {results.totalVotes} {results.totalVotes === 1 ? "voto" : "votos"}
          </p>
          {results.options.length === 0 ? (
            <p className="on-frame text-2xl">
              Este evento todavía no tiene grupos para votar.
            </p>
          ) : (
            <ul className="space-y-3 sm:space-y-4">
              {ordered.map((option) => {
                const isLeader = option.votes > 0 && option.votes === leader.votes;
                return (
                  <li
                    key={option.groupId}
                    className="relative isolate overflow-hidden rounded-3xl bg-white/10"
                  >
                    <div
                      aria-hidden="true"
                      className={`absolute inset-y-0 left-0 -z-10 transition-[width] duration-700 ease-out ${
                        isLeader ? "bg-[#357abd]" : "bg-white/15"
                      }`}
                      style={{ width: `${option.percent}%` }}
                    />
                    <div className="flex items-center gap-4 px-5 py-4 sm:px-7 sm:py-5">
                      {isLeader ? (
                        <Trophy
                          className="h-7 w-7 shrink-0 sm:h-9 sm:w-9"
                          aria-label="En cabeza"
                        />
                      ) : null}
                      <span className="min-w-0 flex-1 truncate font-display text-2xl font-bold leading-snug sm:text-3xl lg:text-4xl">
                        {option.name}
                      </span>
                      <span className="hidden shrink-0 text-xl sm:block">
                        {option.votes} {option.votes === 1 ? "voto" : "votos"}
                      </span>
                      <span className="shrink-0 font-display text-3xl font-extrabold sm:text-4xl lg:text-5xl">
                        {option.percent}%
                      </span>
                    </div>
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
