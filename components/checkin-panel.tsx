"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CircleCheck,
  Printer,
  QrCode,
  TriangleAlert,
  X,
} from "lucide-react";

import { api } from "@/lib/api-client";
import type { MemberDTO } from "@/lib/types";

type ScanFeedback = {
  tone: "ok" | "repeat" | "error";
  message: string;
} | null;

type CheckInResponse = {
  member: { id: string; name: string; checkedIn: boolean; checkedInAt: string | null };
  wasAlreadyCheckedIn: boolean;
  arrived: number;
  total: number;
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
}: {
  groupId: string;
  members: MemberDTO[];
  canCheckIn: boolean;
  qrSheetHref: string;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(members);
  const [scanning, setScanning] = useState(false);
  const [feedback, setFeedback] = useState<ScanFeedback>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Mantiene la lista al día cuando el servidor manda datos nuevos.
  useEffect(() => setRows(members), [members]);

  const arrived = useMemo(() => rows.filter((m) => m.checkedIn).length, [rows]);
  const total = rows.length;
  const percent = total ? Math.round((arrived / total) * 100) : 0;

  const applyResult = useCallback((data: CheckInResponse) => {
    setRows((prev) =>
      prev.map((m) =>
        m.id === data.member.id
          ? { ...m, checkedIn: data.member.checkedIn, checkedInAt: data.member.checkedInAt }
          : m,
      ),
    );
  }, []);

  async function toggleManual(member: MemberDTO) {
    setBusyId(member.id);
    setFeedback(null);
    try {
      const data = await api<CheckInResponse>("/api/checkin", {
        method: "POST",
        body: { memberId: member.id, checkedIn: !member.checkedIn },
      });
      applyResult(data);
      router.refresh();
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
                message: `${data.member.name} — ${data.arrived}/${data.total} llegaron`,
              },
        );
        router.refresh();
      } catch (e) {
        setFeedback({
          tone: "error",
          message: e instanceof Error ? e.message : "Código no reconocido.",
        });
      }
    },
    [applyResult, router],
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Llegada al evento</h2>
          <p className="text-sm text-muted">
            Escanea el QR de cada persona o toca su nombre.
          </p>
        </div>
        <Link href={qrSheetHref} className="btn-secondary btn-sm">
          <Printer className="h-4 w-4" aria-hidden="true" />
          Ver / imprimir QR
        </Link>
      </div>

      {/* Contador */}
      <div className="card p-4">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="text-2xl font-bold tabular-nums">
            {arrived}
            <span className="text-muted">/{total}</span>
          </span>
          <span className="text-sm font-semibold text-muted">
            {percent}% ya llegaron
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-line">
          <div
            className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      {canCheckIn ? (
        <>
          {!scanning ? (
            <button
              type="button"
              className="btn-primary w-full"
              onClick={() => {
                setFeedback(null);
                setScanning(true);
              }}
            >
              <QrCode className="h-5 w-5" aria-hidden="true" />
              Escanear códigos QR
            </button>
          ) : (
            <QrScanner onScan={onScan} onClose={() => setScanning(false)} />
          )}
        </>
      ) : null}

      {feedback ? (
        <p
          role="status"
          className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold ring-1 ring-inset ${
            feedback.tone === "ok"
              ? "bg-emerald-500/10 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300"
              : feedback.tone === "repeat"
                ? "bg-amber-500/10 text-amber-700 ring-amber-500/30 dark:text-amber-300"
                : "bg-rose-500/10 text-rose-700 ring-rose-500/30 dark:text-rose-300"
          }`}
        >
          {feedback.tone === "ok" ? (
            <CircleCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          {feedback.message}
        </p>
      ) : null}

      {/* Lista manual */}
      {total === 0 ? (
        <p className="text-sm text-muted">Este grupo todavía no tiene integrantes.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((member) => (
            <li
              key={member.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{member.name}</p>
                {member.checkedIn && member.checkedInAt ? (
                  <p className="text-xs text-muted">
                    Llegó a las{" "}
                    {new Intl.DateTimeFormat("es-PE", {
                      hour: "2-digit",
                      minute: "2-digit",
                    }).format(new Date(member.checkedInAt))}
                  </p>
                ) : null}
              </div>

              {canCheckIn ? (
                <button
                  type="button"
                  onClick={() => toggleManual(member)}
                  disabled={busyId === member.id}
                  className={`btn-sm shrink-0 ${
                    member.checkedIn ? "btn-secondary" : "btn-primary"
                  }`}
                >
                  {member.checkedIn ? (
                    <CircleCheck className="h-4 w-4" aria-hidden="true" />
                  ) : null}
                  {busyId === member.id
                    ? "Guardando…"
                    : member.checkedIn
                      ? "Llegó"
                      : "Marcar"}
                </button>
              ) : (
                <span
                  className={`chip ${
                    member.checkedIn
                      ? "bg-emerald-500/12 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300"
                      : "bg-surface-2 text-muted ring-line"
                  }`}
                >
                  {member.checkedIn ? "Llegó" : "Falta"}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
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
    let scanner: import("html5-qrcode").Html5Qrcode | null = null;
    let cancelled = false;

    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        scanner = new Html5Qrcode(READER_ID);
        await scanner.start(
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
      } catch (e) {
        console.error(e);
        setError(
          "No se pudo abrir la cámara. Da permiso en el navegador y recuerda que en el celular la cámara solo funciona por HTTPS.",
        );
      }
    })();

    return () => {
      cancelled = true;
      if (scanner) {
        scanner
          .stop()
          .then(() => scanner?.clear())
          .catch(() => {});
      }
    };
  }, [onScan]);

  return (
    <div className="card overflow-hidden">
      <div id={READER_ID} className="w-full [&_video]:w-full [&_video]:rounded-none" />
      {error ? (
        <p className="flex items-start gap-2 px-4 py-3 text-sm font-medium text-rose-600 dark:text-rose-400">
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
