import { ArrowRight } from "lucide-react";

import { Pill } from "@/components/event-filters";
import { Page } from "@/components/page";
import { Pagination } from "@/components/pagination";
import { EmptyState } from "@/components/ui";
import {
  PAYMENT_LOG_PAGE_SIZE,
  getPaymentLog,
  getPaymentLogEvents,
} from "@/lib/data";
import { PAYMENT_LABEL, formatCurrency, formatTime } from "@/lib/format";
import { requirePagePaymentLogViewer } from "@/lib/page-guards";
import { ROLE_LABEL } from "@/lib/permissions";
import { amountChange, groupByDay } from "@/lib/timeline";
import type { PaymentLogEntry } from "@/lib/types";

type Props = {
  searchParams: Promise<{ evento?: string; pagina?: string }>;
};

/**
 * Registro de movimientos de dinero. Solo el administrador llega aquí: el
 * guard de la página lo comprueba aparte del middleware.
 */
export default async function PaymentLogPage({ searchParams }: Props) {
  await requirePagePaymentLogViewer();

  const { evento, pagina } = await searchParams;
  const page = Number(pagina) > 0 ? Number(pagina) : 1;
  const eventId = evento && evento !== "todos" ? evento : undefined;

  const [{ entries, total }, events] = await Promise.all([
    getPaymentLog({ eventId, page }),
    getPaymentLogEvents(),
  ]);

  const lastPage = Math.max(1, Math.ceil(total / PAYMENT_LOG_PAGE_SIZE));
  const hrefOf = (p: number) =>
    `/admin/pagos?${new URLSearchParams({
      ...(eventId ? { evento: eventId } : {}),
      ...(p > 1 ? { pagina: String(p) } : {}),
    })}`;

  return (
    <Page
      title="Pagos"
      meta={
        <p className="max-w-xl xl:max-w-none">
          Cada cambio de monto o de estado, con quién lo hizo y cuándo. Nadie puede
          editarlo ni borrarlo.
        </p>
      }
    >
      {events.length > 0 ? (
        <nav
          aria-label="Filtrar por evento"
          className="no-scrollbar -mx-4 mb-7 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0"
        >
          <Pill href="/admin/pagos" active={!eventId}>
            Todos
          </Pill>
          {events.map((e) => (
            <Pill key={e.id} href={`/admin/pagos?evento=${e.id}`} active={eventId === e.id}>
              {e.name}
            </Pill>
          ))}
        </nav>
      ) : null}

      {entries.length === 0 ? (
        <EmptyState
          title="Todavía no hay movimientos"
          description="En cuanto alguien registre o modifique un pago, la línea aparecerá aquí."
        />
      ) : (
        <>
          <div className="space-y-8">
            {groupByDay(entries).map((day) => (
              <section key={day.label}>
                <h2 className="section-title mb-3">{day.label}</h2>
                <ul className="list list-2">
                  {day.entries.map((entry) => (
                    <li key={entry.id} className="p-4 sm:px-5">
                      <LogEntry entry={entry} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <Pagination page={page} lastPage={lastPage} hrefOf={hrefOf} />
        </>
      )}

      <p className="mt-10 max-w-2xl text-sm text-muted">
        Si algún día no cuadra lo recaudado, aquí se ve quién cambió el monto de cada
        persona y en qué momento. Las líneas se conservan aunque después se elimine al
        integrante, al grupo o al usuario que hizo el cambio.
      </p>
    </Page>
  );
}

const CHANGE_TONE = { up: "text-ok", down: "text-bad", same: "text-muted" } as const;

function LogEntry({ entry }: { entry: PaymentLogEntry }) {
  const change = amountChange(entry.previousAmount, entry.newAmount);
  return (
    <div className="flex items-start gap-4">
      <div className="min-w-0 flex-1">
        <p className="break-words font-semibold">{entry.memberName}</p>
        <p className="mt-0.5 break-words text-sm text-muted">
          {entry.groupName} · {entry.eventName}
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <Amount value={entry.previousAmount} status={entry.previousStatus} />
          <ArrowRight className="h-4 w-4 shrink-0 text-muted" aria-label="pasó a" />
          {entry.action === "DELETE" ? (
            <span className="font-semibold text-bad">integrante eliminado</span>
          ) : (
            <span className="font-semibold">
              <Amount value={entry.newAmount} status={entry.newStatus} />
            </span>
          )}
        </p>
        <p className="mt-2 break-words text-[13px] text-muted">
          {entry.actorName} ({entry.actorUsername}) · {ROLE_LABEL[entry.actorRole]} ·{" "}
          {formatTime(entry.createdAt)}
        </p>
      </div>

      {entry.action === "UPDATE" && change.direction !== "same" ? (
        <p
          className={`shrink-0 font-display text-lg font-bold sm:text-xl ${CHANGE_TONE[change.direction]}`}
        >
          {change.direction === "up" ? "+" : "−"} {formatCurrency(change.amount)}
        </p>
      ) : null}
    </div>
  );
}

function Amount({
  value,
  status,
}: {
  value: number | null;
  status: PaymentLogEntry["previousStatus"];
}) {
  return (
    <span className="tabular-nums">
      {formatCurrency(value)}
      {status ? ` (${PAYMENT_LABEL[status]})` : ""}
    </span>
  );
}
