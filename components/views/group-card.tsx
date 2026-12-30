import Link from "next/link";

import { PaymentBar } from "@/components/ui";
import { formatCurrency, percent } from "@/lib/format";
import type { GroupSummary } from "@/lib/types";

/** Tarjeta resumen de un grupo, en el detalle del evento y en el panel del líder. */
export function GroupCard({
  group,
  href,
  feeAmount,
  manageSlot,
  showLeader = true,
}: {
  group: GroupSummary;
  href: string;
  feeAmount?: number | null;
  manageSlot?: React.ReactNode;
  /**
   * En el panel del propio líder sobra: ya sabe que el grupo es suyo, y como
   * esa consulta no carga el nombre saldría un "Líder: sin asignar" falso.
   */
  showLeader?: boolean;
}) {
  return (
    <div className="card flex h-full flex-col p-5">
      <Link href={href} className="group/link min-w-0">
        <h3 className="truncate text-lg font-semibold group-hover/link:text-brand">
          {group.name}
        </h3>
        {showLeader ? (
          <p className="mt-0.5 text-sm text-muted">
            Líder: {group.leaderName ?? "sin asignar"}
          </p>
        ) : null}
      </Link>

      {group.mission ? (
        <p className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
          <span className="font-medium text-muted">Misión: </span>
          {group.mission}
        </p>
      ) : null}

      <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
        <div>
          <dt className="text-xs text-muted">Inscritos</dt>
          <dd className="text-lg font-bold tabular-nums">{group.stats.totalMembers}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Pagaron</dt>
          <dd className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {group.stats.paid}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Llegaron</dt>
          <dd className="text-lg font-bold tabular-nums">
            {group.stats.checkedIn}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Recaudado</dt>
          <dd className="text-lg font-bold tabular-nums">
            {formatCurrency(group.stats.collected)}
          </dd>
        </div>
      </dl>

      <div className="mt-3">
        <PaymentBar stats={group.stats} />
        {feeAmount != null && group.stats.expected != null ? (
          <p className="mt-2 text-xs text-muted">
            {percent(group.stats.collected, group.stats.expected)}% de{" "}
            {formatCurrency(group.stats.expected)} · faltan{" "}
            {formatCurrency(group.stats.pending ?? 0)}
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 pt-1">
        <Link href={href} className="btn-secondary btn-sm">
          Ver integrantes
        </Link>
        {manageSlot}
      </div>
    </div>
  );
}
