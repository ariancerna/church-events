import type { PaymentStatus } from "@prisma/client";

import { PAYMENT_CHIP, PAYMENT_LABEL, formatCurrency, percent } from "@/lib/format";
import type { Stats } from "@/lib/types";

export function PaymentChip({ status }: { status: PaymentStatus }) {
  return (
    <span className={`chip ${PAYMENT_CHIP[status]}`}>{PAYMENT_LABEL[status]}</span>
  );
}

/**
 * Barra de progreso del pago de UN integrante contra el costo del evento.
 * Con costo de S/ 80 y S/ 40 pagados, se ve la barra a la mitad; al llegar a
 * S/ 80 se pone verde y dice "Completo".
 */
export function MemberPaymentProgress({
  amountPaid,
  feeAmount,
}: {
  amountPaid: number;
  feeAmount: number | null;
}) {
  // Sin costo por persona no hay meta contra la cual medir.
  if (feeAmount == null || feeAmount <= 0) {
    return (
      <p className="text-sm text-muted">
        Pagado:{" "}
        <strong className="tabular-nums text-fg">{formatCurrency(amountPaid)}</strong>.
        El evento no tiene costo por persona definido.
      </p>
    );
  }

  const pct = Math.max(0, Math.min(Math.round((amountPaid / feeAmount) * 100), 100));
  const complete = amountPaid >= feeAmount;
  const missing = Math.max(feeAmount - amountPaid, 0);
  const excess = Math.max(amountPaid - feeAmount, 0);

  return (
    <div>
      <div
        className="h-3 w-full overflow-hidden rounded-full bg-line"
        role="img"
        aria-label={
          complete
            ? `Pago completo: ${formatCurrency(amountPaid)} de ${formatCurrency(feeAmount)}`
            : `${pct}% pagado, faltan ${formatCurrency(missing)}`
        }
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${
            complete ? "bg-emerald-500" : "bg-amber-500"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="tabular-nums text-muted">
          <strong className="text-fg">{formatCurrency(amountPaid)}</strong> de{" "}
          {formatCurrency(feeAmount)}
        </span>
        <span
          className={`font-semibold ${
            complete ? "text-ok" : amountPaid > 0 ? "text-warn" : "text-muted"
          }`}
        >
          {complete
            ? excess > 0
              ? `Pagó ${formatCurrency(excess)} de más`
              : "Completo"
            : `Faltan ${formatCurrency(missing)}`}
        </span>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-dashed border-line-strong px-6 py-14 text-center">
      <p className="font-display text-lg font-bold">{title}</p>
      {description ? (
        <p className="max-w-sm text-sm text-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

const SEGMENTS = [
  { key: "paid", label: "Pagado", bar: "bg-emerald-500", text: "text-ok" },
  { key: "partial", label: "Parcial", bar: "bg-amber-500", text: "text-warn" },
  { key: "unpaid", label: "Sin pagar", bar: "bg-red-500/70", text: "text-bad" },
] as const;

/** Cuánto se ha juntado. Si el evento no tiene costo, cuántos ya pagaron. */
export function ProgressBar({
  stats,
  className = "h-1.5",
}: {
  stats: Stats;
  className?: string;
}) {
  const { collected, expected, paid, totalMembers } = stats;
  const value = expected ? percent(collected, expected) : percent(paid, totalMembers);
  return (
    <div
      role="img"
      aria-label={
        expected ? `${value}% recaudado` : `Pagaron ${paid} de ${totalMembers}`
      }
      className={`w-full overflow-hidden rounded-full bg-line ${className}`}
    >
      <div
        className="h-full rounded-full bg-brand transition-[width]"
        style={{ width: `${Math.min(value, 100)}%` }}
      />
    </div>
  );
}

/** Barra de 3 tramos: pagado / parcial / sin pagar. */
function PaymentBar({
  stats,
  className = "h-2",
}: {
  stats: Pick<Stats, "totalMembers" | "paid" | "partial" | "unpaid">;
  className?: string;
}) {
  const total = stats.totalMembers;
  if (!total) {
    return (
      <div className={`w-full rounded-full bg-line ${className}`} aria-hidden="true" />
    );
  }
  return (
    <div
      className={`flex w-full gap-0.5 overflow-hidden rounded-full ${className}`}
      role="img"
      aria-label={SEGMENTS.map((s) => `${stats[s.key]} ${s.label.toLowerCase()}`).join(
        ", ",
      )}
    >
      {SEGMENTS.map((s) =>
        stats[s.key] > 0 ? (
          <div
            key={s.key}
            className={s.bar}
            style={{ width: `${(stats[s.key] / total) * 100}%` }}
          />
        ) : null,
      )}
    </div>
  );
}

/** Los totales de un evento o de todos: el dinero, quién pagó y quién llegó. */
export function StatsPanel({ stats }: { stats: Stats }) {
  const { totalMembers, collected, expected, pending, checkedIn } = stats;

  return (
    <div className="card divide-y divide-line 2xl:grid 2xl:grid-cols-[1fr_1fr_auto] 2xl:divide-x 2xl:divide-y-0">
      <section className="p-5 sm:p-7">
        <h3 className="text-sm font-semibold text-muted">Recaudado</h3>
        <p className="mt-1 font-display text-5xl font-extrabold tracking-[-0.04em] sm:text-6xl 2xl:text-[3.25rem]">
          {formatCurrency(collected)}
        </p>
        {expected != null ? (
          <>
            <div className="mt-5 h-3 w-full overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-brand transition-[width]"
                style={{ width: `${Math.min(percent(collected, expected), 100)}%` }}
              />
            </div>
            <p className="mt-2.5 text-sm text-muted">
              {percent(collected, expected)}% de {formatCurrency(expected)} · faltan{" "}
              <strong className="text-fg">{formatCurrency(pending ?? 0)}</strong>
            </p>
          </>
        ) : (
          <p className="mt-3 text-sm text-muted">
            Define el <strong>costo por persona</strong> en el evento para ver
            cuánto falta por recaudar.
          </p>
        )}
      </section>

      <section className="p-5 sm:p-7">
        <h3 className="text-sm font-semibold text-muted">
          {totalMembers} {totalMembers === 1 ? "inscrito" : "inscritos"}
        </h3>
        <PaymentBar stats={stats} className="mt-3 h-4" />
        <dl className="mt-4 grid grid-cols-3 gap-3">
          {SEGMENTS.map((s) => (
            <div key={s.key} className="flex flex-col-reverse justify-end">
              <dt className="flex items-center gap-1.5 text-[13px] text-muted">
                <span className={`h-2 w-2 rounded-full ${s.bar}`} aria-hidden="true" />
                {s.label}
              </dt>
              <dd className={`font-display text-3xl font-bold ${s.text}`}>
                {stats[s.key]}
                <span className="ml-1.5 font-sans text-sm font-semibold text-muted">
                  {percent(stats[s.key], totalMembers)}%
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {totalMembers > 0 ? (
        <section className="flex items-center gap-4 p-5 sm:p-7 2xl:w-72 2xl:flex-wrap 2xl:content-start 2xl:justify-between">
          <h3 className="text-sm font-semibold text-muted">Llegaron</h3>
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-line 2xl:order-last 2xl:basis-full">
            <div
              className="h-full rounded-full bg-emerald-500 transition-[width]"
              style={{ width: `${percent(checkedIn, totalMembers)}%` }}
            />
          </div>
          <p className="font-display text-xl font-bold">
            {checkedIn}
            <span className="text-muted">/{totalMembers}</span>
          </p>
        </section>
      ) : null}
    </div>
  );
}
