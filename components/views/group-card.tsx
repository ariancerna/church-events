import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { StatsRing } from "@/components/stats-ring";
import { PaymentBar } from "@/components/ui";
import { formatCurrency } from "@/lib/format";
import type { GroupSummary } from "@/lib/types";

/** Resumen de un grupo, en el detalle del evento y en el panel del líder. */
export function GroupCard({
  group,
  href,
  footer,
  showLeader = true,
}: {
  group: GroupSummary;
  href: string;
  /** Botones de abajo. Van fuera del enlace: un botón no puede ir dentro. */
  footer?: React.ReactNode;
  /**
   * En el panel del propio líder sobra: ya sabe que el grupo es suyo, y como
   * esa consulta no carga el nombre saldría un "Líder: sin asignar" falso.
   */
  showLeader?: boolean;
}) {
  const { stats } = group;
  return (
    <div className="card flex h-full flex-col">
      <Link
        href={href}
        className="flex flex-1 flex-col rounded-2xl p-5 transition hover:bg-surface-2"
      >
        <span className="flex items-center gap-4">
          <StatsRing stats={stats} className="h-[4.75rem] w-[4.75rem] text-sm" />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 break-words font-display text-xl font-bold leading-tight">
              {group.name}
            </span>
            {showLeader ? (
              <span className="mt-1 block text-sm text-muted">
                Líder: {group.leaderName ?? "sin asignar"}
              </span>
            ) : null}
            <span className="mt-1 block text-sm text-muted">
              {formatCurrency(stats.collected)}
              {stats.expected != null ? ` de ${formatCurrency(stats.expected)}` : ""}
            </span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
        </span>

        {group.mission ? (
          <span className="mt-4 line-clamp-2 border-l-2 border-accent pl-3 text-sm text-muted">
            {group.mission}
          </span>
        ) : null}

        <span className="mt-auto block pt-5">
          <PaymentBar stats={stats} className="h-2.5" />
          <span className="mt-2 flex flex-wrap justify-between gap-x-4 text-sm text-muted">
            <span>
              <strong className="text-fg">{stats.paid}</strong> de{" "}
              <strong className="text-fg">{stats.totalMembers}</strong> pagaron
            </span>
            {stats.checkedIn > 0 ? (
              <span>
                <strong className="text-fg">{stats.checkedIn}</strong> llegaron
              </span>
            ) : null}
          </span>
        </span>
      </Link>

      {footer ? (
        <div className="flex flex-wrap gap-2 border-t border-line px-5 py-3">{footer}</div>
      ) : null}
    </div>
  );
}
