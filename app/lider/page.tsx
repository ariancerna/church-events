import { redirect } from "next/navigation";

import { GroupCard } from "@/components/views";
import { EmptyState, PageHeader, StatsPanel } from "@/components/ui";
import { getGroupsForLeader } from "@/lib/data";
import { requirePageLeader } from "@/lib/page-guards";
import { sumStats } from "@/lib/stats";

export default async function LeaderHomePage() {
  const user = await requirePageLeader();
  const groups = await getGroupsForLeader(user.id);

  // Con un solo grupo, entrar directo a él ahorra un toque en el celular.
  if (groups.length === 1) redirect(`/lider/grupos/${groups[0].id}`);

  return (
    <>
      <PageHeader
        title={`Hola, ${user.name}`}
        subtitle="Estos son los grupos que tienes a tu cargo."
      />

      {groups.length === 0 ? (
        <EmptyState
          title="Todavía no tienes grupos asignados"
          description="Cuando el administrador te asigne un grupo, aparecerá aquí. Avísale si crees que es un error."
        />
      ) : (
        <>
          <div className="mb-8">
            <StatsPanel stats={sumStats(groups.map((g) => g.stats))} />
          </div>

          <h2 className="mb-3 text-lg font-semibold">
            Mis grupos <span className="text-muted">({groups.length})</span>
          </h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {groups.map((group) => (
              <li key={group.id}>
                <GroupCard group={group} href={`/lider/grupos/${group.id}`} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
