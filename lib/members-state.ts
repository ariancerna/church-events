import type { MemberDTO, Stats } from "@/lib/types";

/**
 * La lista de integrantes que tiene la pantalla de un grupo. Solo contiene lo
 * que el servidor ha confirmado; lo que se está escribiendo vive aparte.
 */

/** Pone al día un integrante, o lo agrega en su sitio por orden alfabético. */
export function upsertMember(members: MemberDTO[], member: MemberDTO): MemberDTO[] {
  if (!members.some((m) => m.id === member.id)) {
    return [...members, member].sort((a, b) => a.name.localeCompare(b.name));
  }
  return members.map((m) => (m.id === member.id ? newest(m, member) : m));
}

/**
 * Junta la lista de la pantalla con otra recién llegada del servidor. La recién
 * llegada manda, salvo donde se quedó vieja mientras venía de camino:
 *
 *  - si un integrante se guardó después, se conserva el guardado;
 *  - `added` son los que se acaban de inscribir y quizá no traiga todavía;
 *  - `removed` son los que se acaban de eliminar y quizá traiga aún.
 */
export function mergeMembers(
  current: MemberDTO[],
  incoming: MemberDTO[],
  { added, removed }: { added: ReadonlySet<string>; removed: ReadonlySet<string> },
): MemberDTO[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  const merged = incoming
    .filter((m) => !removed.has(m.id))
    .map((m) => {
      const known = byId.get(m.id);
      return known ? newest(known, m) : m;
    });

  const present = new Set(incoming.map((m) => m.id));
  return current
    .filter((m) => added.has(m.id) && !present.has(m.id))
    .reduce(upsertMember, merged);
}

/** ¿Dicen lo mismo dos resúmenes? Con tolerancia de céntimo en el dinero. */
export function sameStats(a: Stats, b: Stats): boolean {
  return (Object.keys(a) as (keyof Stats)[]).every((key) => {
    const [x, y] = [a[key], b[key]];
    return x === y || (x != null && y != null && Math.abs(x - y) < 0.005);
  });
}

/** Las fechas ISO se ordenan igual que el texto. */
function newest(known: MemberDTO, incoming: MemberDTO): MemberDTO {
  return incoming.updatedAt >= known.updatedAt ? incoming : known;
}
