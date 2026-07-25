import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { PaymentStatus } from "@prisma/client";

import { PAYMENT_CHIP, PAYMENT_LABEL, formatCurrency, percent } from "@/lib/format";
import type { Stats } from "@/lib/types";

export function PageHeader({
  title,
  subtitle,
  backHref,
  backLabel,
  action,
}: {
  title: string;
  subtitle?: string | null;
  backHref?: string;
  backLabel?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6">
      {backHref ? (
        <Link
          href={backHref}
          className="mb-2 inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-fg"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {backLabel ?? "Volver"}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title">{title}</h1>
          {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
        </div>
        {action}
      </div>
    </div>
  );
}

export function PaymentChip({ status }: { status: PaymentStatus }) {
  return (
    <span className={`chip ${PAYMENT_CHIP[status]}`}>{PAYMENT_LABEL[status]}</span>
  );
}

/**
 * Barra de progreso del pago de UN integrante contra el costo del evento.
 * Con costo de S/ 80 y S/ 40 pagados, se ve la barra a la mitad; al llegar a
 * S/ 80 se pone verde y dice "COMPLETO".
 */
export function MemberPaymentProgress({
  amountPaid,
  feeAmount,
  className,
}: {
  amountPaid: number;
  feeAmount: number | null;
  className?: string;
}) {
  // Sin costo por persona no hay meta contra la cual medir.
  if (feeAmount == null || feeAmount <= 0) {
    return (
      <p className={`text-sm ${className ?? ""}`}>
        <span className="text-muted">Pagado: </span>
        <strong className="tabular-nums">{formatCurrency(amountPaid)}</strong>
        <span className="block text-xs text-muted">
          El evento no tiene costo por persona definido.
        </span>
      </p>
    );
  }

  const pct = Math.max(0, Math.min(Math.round((amountPaid / feeAmount) * 100), 100));
  const complete = amountPaid >= feeAmount;
  const missing = Math.max(feeAmount - amountPaid, 0);
  const excess = Math.max(amountPaid - feeAmount, 0);

  const barColor = complete
    ? "bg-emerald-500"
    : amountPaid > 0
      ? "bg-amber-500"
      : "bg-transparent";

  const labelColor = complete
    ? "text-emerald-600 dark:text-emerald-400"
    : amountPaid > 0
      ? "text-amber-600 dark:text-amber-400"
      : "text-muted";

  return (
    <div className={className}>
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="text-sm tabular-nums">
          <strong>{formatCurrency(amountPaid)}</strong>
          <span className="text-muted"> de {formatCurrency(feeAmount)}</span>
        </span>
        <span className={`text-xs font-bold uppercase tracking-wide ${labelColor}`}>
          {complete ? "Completo" : `${pct}%`}
        </span>
      </div>

      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-line"
        role="img"
        aria-label={
          complete
            ? `Pago completo: ${formatCurrency(amountPaid)} de ${formatCurrency(feeAmount)}`
            : `${pct}% pagado, faltan ${formatCurrency(missing)}`
        }
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <p className="mt-1 text-xs text-muted">
        {complete
          ? excess > 0
            ? `Pagó ${formatCurrency(excess)} de más`
            : "Ya no debe nada"
          : `Faltan ${formatCurrency(missing)}`}
      </p>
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
    <div className="card flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="font-semibold">{title}</p>
      {description ? (
        <p className="max-w-sm text-sm text-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "default" | "good" | "warn" | "bad";
}) {
  const toneClass = {
    default: "text-fg",
    good: "text-emerald-600 dark:text-emerald-400",
    warn: "text-amber-600 dark:text-amber-400",
    bad: "text-rose-600 dark:text-rose-400",
  }[tone];

  return (
    <div className="card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${toneClass}`}>{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

/** Barra de 3 tramos: pagado / parcial / sin pagar. */
export function PaymentBar({ stats }: { stats: Stats }) {
  const total = stats.totalMembers;
  if (!total) {
    return <div className="h-2 w-full rounded-full bg-line" aria-hidden="true" />;
  }
  const segments = [
    { value: stats.paid, className: "bg-emerald-500", label: "pagado" },
    { value: stats.partial, className: "bg-amber-500", label: "parcial" },
    { value: stats.unpaid, className: "bg-rose-500/70", label: "sin pagar" },
  ];
  return (
    <div
      className="flex h-2 w-full overflow-hidden rounded-full bg-line"
      role="img"
      aria-label={segments
        .map((s) => `${s.value} ${s.label}`)
        .join(", ")}
    >
      {segments.map((s) =>
        s.value > 0 ? (
          <div
            key={s.label}
            className={s.className}
            style={{ width: `${(s.value / total) * 100}%` }}
          />
        ) : null,
      )}
    </div>
  );
}

/** Bloque de estadísticas reutilizado en evento, grupo y vista global. */
export function StatsPanel({ stats }: { stats: Stats }) {
  const { totalMembers, paid, partial, unpaid, collected, expected, pending } = stats;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Integrantes" value={totalMembers} />
        <StatCard
          label="Pagado"
          value={paid}
          hint={`${percent(paid, totalMembers)}% del total`}
          tone="good"
        />
        <StatCard
          label="Parcial"
          value={partial}
          hint={`${percent(partial, totalMembers)}% del total`}
          tone="warn"
        />
        <StatCard
          label="Sin pagar"
          value={unpaid}
          hint={`${percent(unpaid, totalMembers)}% del total`}
          tone="bad"
        />
      </div>

      <div className="card p-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted">
              Recaudado
            </p>
            <p className="text-2xl font-bold tabular-nums">
              {formatCurrency(collected)}
            </p>
          </div>
          {expected != null ? (
            <div className="text-right">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">
                Esperado
              </p>
              <p className="text-lg font-semibold tabular-nums text-muted">
                {formatCurrency(expected)}
              </p>
            </div>
          ) : null}
        </div>

        {expected != null ? (
          <>
            <div className="h-2 w-full overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-brand transition-[width]"
                style={{
                  width: `${Math.min(percent(collected, expected), 100)}%`,
                }}
              />
            </div>
            <p className="mt-2 text-sm text-muted">
              {percent(collected, expected)}% recaudado · faltan{" "}
              <strong className="text-fg">{formatCurrency(pending ?? 0)}</strong>
            </p>
          </>
        ) : (
          <p className="text-sm text-muted">
            Define el <strong>costo por persona</strong> en el evento para ver
            cuánto falta por recaudar.
          </p>
        )}
      </div>

      <div>
        <PaymentBar stats={stats} />
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <LegendDot className="bg-emerald-500" label={`Pagado (${paid})`} />
          <LegendDot className="bg-amber-500" label={`Parcial (${partial})`} />
          <LegendDot className="bg-rose-500/70" label={`Sin pagar (${unpaid})`} />
        </div>
      </div>

      {totalMembers > 0 ? (
        <div className="card p-4">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">
              Llegada al evento
            </p>
            <p className="text-sm font-semibold tabular-nums">
              {stats.checkedIn}/{totalMembers} ·{" "}
              {percent(stats.checkedIn, totalMembers)}%
            </p>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-emerald-500 transition-[width]"
              style={{ width: `${percent(stats.checkedIn, totalMembers)}%` }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function LegendDot({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2 w-2 rounded-full ${className}`} aria-hidden="true" />
      {label}
    </span>
  );
}
