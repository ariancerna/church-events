"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CheckInPanel } from "@/components/checkin-panel";
import { MembersManager } from "@/components/members-manager";
import { StatsPanel } from "@/components/ui";
import { mergeMembers, sameStats, upsertMember } from "@/lib/members-state";
import { computeStats } from "@/lib/stats";
import type { MemberDTO, Stats } from "@/lib/types";
import { useRefreshOnLeave } from "@/lib/use-refresh-on-leave";

/** El servidor ya guardó el cambio: así quedó la persona y así queda el grupo. */
export type Confirmed = { member: MemberDTO; stats: Stats };

/**
 * Totales, llegada e integrantes de un grupo, los tres sobre la misma lista.
 *
 * Esa lista solo cambia con lo que responde el servidor, nunca con lo que se
 * está escribiendo: si aquí dice que alguien pagó, es que está guardado. Así
 * los totales se ponen al día al instante sin volver a pedir la página entera.
 */
export function GroupWorkspace({
  groupId,
  initialMembers,
  feeAmount,
  canEdit,
  canCheckIn,
  qrSheetHref,
}: {
  groupId: string;
  initialMembers: MemberDTO[];
  feeAmount: number | null;
  canEdit: boolean;
  canCheckIn: boolean;
  qrSheetHref: string;
}) {
  const router = useRouter();
  const [members, setMembers] = useState(initialMembers);
  const stats = useMemo(() => computeStats(members, feeAmount), [members, feeAmount]);
  const markChanged = useRefreshOnLeave();

  const added = useRef(new Set<string>());
  const removed = useRef(new Set<string>());

  // La página puede volver a llegar entera (al borrar una foto, por ejemplo).
  useEffect(() => {
    const recent = { added: new Set(added.current), removed: new Set(removed.current) };
    setMembers((current) => mergeMembers(current, initialMembers, recent));
    for (const m of initialMembers) added.current.delete(m.id);
  }, [initialMembers]);

  // Cada respuesta trae los totales del servidor. Si no cuadran con los de la
  // pantalla es que otra persona está tocando el mismo grupo: solo entonces se
  // pide la página de nuevo. Se espera un momento por si hay más en camino.
  const shown = useRef(stats);
  shown.current = stats;
  const driftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const checkDrift = useCallback(
    (server: Stats) => {
      markChanged();
      if (driftTimer.current) clearTimeout(driftTimer.current);
      driftTimer.current = setTimeout(() => {
        if (!sameStats(server, shown.current)) router.refresh();
      }, 500);
    },
    [markChanged, router],
  );
  useEffect(
    () => () => {
      if (driftTimer.current) clearTimeout(driftTimer.current);
    },
    [],
  );

  const onConfirmed = useCallback(
    ({ member, stats: server }: Confirmed) => {
      // La respuesta de un guardado puede llegar después de eliminarlo.
      if (removed.current.has(member.id)) return;
      setMembers((current) => upsertMember(current, member));
      checkDrift(server);
    },
    [checkDrift],
  );

  const onAdded = useCallback(
    (confirmed: Confirmed) => {
      added.current.add(confirmed.member.id);
      onConfirmed(confirmed);
    },
    [onConfirmed],
  );

  const onRemoved = useCallback(
    (id: string, server: Stats) => {
      added.current.delete(id);
      removed.current.add(id);
      setMembers((current) => current.filter((m) => m.id !== id));
      checkDrift(server);
    },
    [checkDrift],
  );

  return (
    <>
      <div className="mb-8">
        <StatsPanel stats={stats} />
      </div>

      <div className="mb-10">
        <CheckInPanel
          groupId={groupId}
          members={members}
          canCheckIn={canCheckIn}
          qrSheetHref={qrSheetHref}
          onConfirmed={onConfirmed}
        />
      </div>

      <div className="mb-10">
        <MembersManager
          groupId={groupId}
          members={members}
          feeAmount={feeAmount}
          canEdit={canEdit}
          onConfirmed={onConfirmed}
          onAdded={onAdded}
          onRemoved={onRemoved}
        />
      </div>
    </>
  );
}
