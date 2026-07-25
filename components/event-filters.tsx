"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Filtro por tipo de evento y conmutador de eventos archivados. */
export function EventFilters({ types }: { types: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const currentType = params.get("tipo") ?? "";
  const showArchived = params.get("archivados") === "1";

  function update(next: { tipo?: string; archivados?: boolean }) {
    const query = new URLSearchParams(params.toString());

    if (next.tipo !== undefined) {
      if (next.tipo) query.set("tipo", next.tipo);
      else query.delete("tipo");
    }
    if (next.archivados !== undefined) {
      if (next.archivados) query.set("archivados", "1");
      else query.delete("archivados");
    }

    const qs = query.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  if (types.length === 0 && !showArchived) {
    return (
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={showArchived}
          onChange={(e) => update({ archivados: e.target.checked })}
          className="h-4 w-4 rounded border-line accent-[var(--brand)]"
        />
        Ver también los archivados
      </label>
    );
  }

  return (
    <div className="card flex flex-wrap items-end gap-4 p-4">
      <div className="min-w-48 flex-1">
        <label className="label text-xs" htmlFor="filtro-tipo">
          Tipo de evento
        </label>
        <select
          id="filtro-tipo"
          className="input"
          value={currentType}
          onChange={(e) => update({ tipo: e.target.value })}
        >
          <option value="">Todos los tipos</option>
          {types.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </div>

      <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={showArchived}
          onChange={(e) => update({ archivados: e.target.checked })}
          className="h-4 w-4 rounded border-line accent-[var(--brand)]"
        />
        Ver también los archivados
      </label>
    </div>
  );
}
