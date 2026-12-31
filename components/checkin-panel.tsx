"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CircleCheck, Printer, QrCode, TriangleAlert, X } from "lucide-react";

import { Avatar } from "@/components/avatar";
import type { Confirmed } from "@/components/group-workspace";
import { EmptyState } from "@/components/ui";
import { api } from "@/lib/api-client";
import { formatTime, percent } from "@/lib/format";
import type { MemberDTO } from "@/lib/types";

type ScanFeedback = {
  tone: "ok" | "repeat" | "error";
  message: string;
} | null;

type CheckInResponse = Confirmed & {
  groupId: string;
  wasAlreadyCheckedIn: boolean;
};

/**
 * Check-in del día del evento: escáner de QR con la cámara + respaldo manual
 * tocando el nombre, con contador de llegados.
 */
export function CheckInPanel({
  groupId,
  members,
  canCheckIn,
  qrSheetHref,
  visible,
  onConfirmed,
}: {
  groupId: string;
  members: MemberDTO[];
  canCheckIn: boolean;
  qrSheetHref: string;
  /** false = se pasó a otra pestaña: hay que apagar la cámara. */
  visible: boolean;
  onConfirmed: (confirmed: Confirmed) => void;
}) {
  const [scanning, setScanning] = useState(false);
  const [feedback, setFeedback] = useState<ScanFeedback>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const arrived = members.filter((m) => m.checkedIn).length;
  const total = members.length;

  useEffect(() => {
    if (!visible) setScanning(false);
  }, [visible]);

  const applyResult = useCallback(
    (data: CheckInResponse) => {
      // El admin y el pastor pueden escanear a alguien de otro grupo: la llegada
      // queda marcada, pero esa persona no pinta nada en esta lista.
      if (data.groupId === groupId) onConfirmed(data);
    },
    [groupId, onConfirmed],
  );

  async function toggleManual(member: MemberDTO) {
    setBusyId(member.id);
    setFeedback(null);
    try {
      const data = await api<CheckInResponse>("/api/checkin", {
        method: "POST",
        body: { memberId: member.id, checkedIn: !member.checkedIn },
      });
      applyResult(data);
    } catch (e) {
      setFeedback({
        tone: "error",
        message: e instanceof Error ? e.message : "No se pudo marcar la llegada.",
      });
    } finally {
      setBusyId(null);
    }
  }

  const onScan = useCallback(
    async (qrToken: string) => {
      try {
        const data = await api<CheckInResponse>("/api/checkin", {
          method: "POST",
          body: { qrToken, checkedIn: true },
        });
        applyResult(data);
        setFeedback(
          data.wasAlreadyCheckedIn
            ? { tone: "repeat", message: `${data.member.name} ya había llegado.` }
            : {
                tone: "ok",
                message: `${data.member.name} — ${data.stats.checkedIn}/${data.stats.totalMembers} llegaron`,
              },
        );
      } catch (e) {
        setFeedback({
          tone: "error",
          message: e instanceof Error ? e.message : "Código no reconocido.",
        });
      }
    },
    [applyResult],
  );

  if (total === 0) {
    return (
      <EmptyState
        title="Todavía no hay a quién esperar"
        description="Cuando el grupo tenga integrantes, aquí se marca quién va llegando."
      />
    );
  }

  return (
    <section className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <h2 className="sr-only">Llegada al evento</h2>

      <div className="space-y-4 lg:sticky lg:top-20">
        <div className="card p-5">
          <p className="font-display text-5xl font-extrabold tracking-tight">
            <span className="sr-only">Llegaron </span>
            {arrived}
            <span className="text-2xl font-bold text-muted"> de {total}</span>
          </p>
          <div
            aria-hidden="true"
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-line"
          >
            <div
              className="h-full rounded-full bg-emerald-500 transition-[width]"
              style={{ width: `${percent(arrived, total)}%` }}
            />
          </div>
          <div className="mt-4">
            <p className="font-display text-xl font-bold leading-tight">
              {arrived === total
                ? "¡Ya están todos!"
                : arrived === 0
                  ? "Aún no llega nadie"
                  : `Faltan ${total - arrived}`}
            </p>
            <p className="mt-1 text-sm text-muted">
              {canCheckIn
                ? "Escanea el código de cada persona o márcala en la lista."
                : "Se actualiza cuando el líder marca la llegada."}
            </p>
          </div>
        </div>

        {canCheckIn ? (
          scanning ? (
            <QrScanner onScan={onScan} onClose={() => setScanning(false)} />
          ) : (
            <button
              type="button"
              className="btn-primary min-h-14 w-full text-base"
              onClick={() => {
                setFeedback(null);
                setScanning(true);
              }}
            >
              <QrCode className="h-5 w-5" aria-hidden="true" />
              Escanear códigos QR
            </button>
          )
        ) : null}

        <Link href={qrSheetHref} className="btn-secondary w-full">
          <Printer className="h-4 w-4" aria-hidden="true" />
          Ver e imprimir los QR
        </Link>

        {feedback ? (
          <p
            role="status"
            className={`flex items-center gap-2.5 rounded-xl px-3.5 py-3 text-sm font-semibold ${
              feedback.tone === "ok"
                ? "bg-emerald-500/12 text-ok"
                : feedback.tone === "repeat"
                  ? "bg-amber-500/12 text-warn"
                  : "bg-red-500/10 text-bad"
            }`}
          >
            {feedback.tone === "ok" ? (
              <CircleCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
            ) : (
              <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
            )}
            {feedback.message}
          </p>
        ) : null}
      </div>

      {/* La lista no se reordena al marcar: la persona de abajo no debe saltar
          justo cuando se va a tocar su nombre. */}
      <ul className="list list-2">
        {members.map((member) => {
          const busy = busyId === member.id;
          return (
            <li key={member.id} className="flex items-center gap-3 p-3 pl-4 sm:gap-4 sm:pl-5">
              <Avatar name={member.name} tone={member.checkedIn ? "ok" : "neutral"} />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 break-words font-semibold leading-snug">
                  {member.name}
                </p>
                {member.checkedIn && member.checkedInAt ? (
                  <p className="text-sm text-muted">
                    Llegó a las {formatTime(member.checkedInAt)}
                  </p>
                ) : null}
              </div>

              {canCheckIn ? (
                <button
                  type="button"
                  onClick={() => toggleManual(member)}
                  disabled={busy}
                  aria-pressed={member.checkedIn}
                  aria-label={`${member.name}: ${member.checkedIn ? "llegó" : "marcar llegada"}`}
                  className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition disabled:opacity-60 ${
                    member.checkedIn
                      ? "bg-emerald-500/15 text-ok"
                      : "border border-line-strong text-fg hover:bg-surface-2"
                  }`}
                >
                  {member.checkedIn ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
                  {busy ? "Guardando…" : member.checkedIn ? "Llegó" : "Marcar"}
                </button>
              ) : (
                <span
                  className={`chip ${
                    member.checkedIn
                      ? "bg-emerald-500/12 text-ok ring-emerald-500/30"
                      : "bg-surface-2 text-muted ring-line"
                  }`}
                >
                  {member.checkedIn ? "Llegó" : "Falta"}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------

const READER_ID = "qr-reader";

function QrScanner({
  onScan,
  onClose,
}: {
  onScan: (token: string) => void | Promise<void>;
  onClose: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  // Evita que el mismo QR se procese decenas de veces por segundo mientras
  // sigue delante de la cámara.
  const lastScan = useRef<{ text: string; at: number }>({ text: "", at: 0 });

  useEffect(() => {
    let cancelled = false;
    let turnOff: (() => Promise<void>) | null = null;

    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        const scanner = new Html5Qrcode(READER_ID);
        const started = scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decodedText) => {
            const now = Date.now();
            if (
              decodedText === lastScan.current.text &&
              now - lastScan.current.at < 2500
            ) {
              return;
            }
            lastScan.current = { text: decodedText, at: now };
            void onScan(decodedText);
          },
          undefined,
        );
        // html5-qrcode lanza un error si se le pide parar mientras la cámara
        // todavía está encendiendo (por ejemplo, esperando el permiso). Hay que
        // esperar a que termine: si no, la cámara se quedaría encendida.
        turnOff = () => started.then(() => scanner.stop());
        await started;
      } catch (e) {
        if (cancelled) return;
        console.error(e);
        setError(
          "No se pudo abrir la cámara. Da permiso en el navegador y recuerda que en el celular la cámara solo funciona por HTTPS.",
        );
      }
    })();

    return () => {
      cancelled = true;
      turnOff?.().catch(() => {});
    };
  }, [onScan]);

  return (
    <div className="card overflow-hidden">
      <div id={READER_ID} className="w-full [&_video]:w-full [&_video]:rounded-none" />
      {error ? (
        <p className="flex items-start gap-2 px-4 py-3 text-sm font-medium text-bad">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : (
        <p className="px-4 py-3 text-center text-sm text-muted">
          Apunta al código QR del integrante.
        </p>
      )}
      <div className="border-t border-line p-3">
        <button type="button" className="btn-secondary w-full" onClick={onClose}>
          <X className="h-4 w-4" aria-hidden="true" />
          Cerrar cámara
        </button>
      </div>
    </div>
  );
}
