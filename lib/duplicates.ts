/**
 * Detección de integrantes repetidos.
 *
 * El problema real: un líder agrega a "Juan Pérez", más tarde no se acuerda y
 * lo vuelve a agregar. A partir de ahí el conteo de personas y el total
 * recaudado quedan descuadrados, y nadie se entera hasta el día del evento.
 *
 * No se bloquea la inscripción —dos personas pueden llamarse igual de verdad—:
 * se avisa y quien está inscribiendo decide.
 */

/**
 * Deja el nombre en una forma comparable: sin tildes, sin mayúsculas, sin
 * puntuación y con un solo espacio entre palabras.
 *
 *   "  JUAN   pérez "  ->  "juan perez"
 *   "José-Luis Gómez"  ->  "jose luis gomez"
 */
export function normalizeName(name: string): string {
  return (
    name
      // NFD separa cada letra de su tilde y \p{M} borra esas marcas sueltas.
      // Así "José" y "Jose" se comparan igual, que es justo lo que se busca:
      // la misma persona escrita con y sin tilde según quién la anotó. La ñ
      // también pierde su virgulilla ("Peña" -> "pena"); para un aviso que la
      // persona confirma o descarta, pasarse de sensible es lo correcto.
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      // Puntos, guiones y comas pasan a espacio: "José-Luis" == "Jose Luis".
      .replace(/[^a-z0-9\s]/g, " ")
      .trim()
      .replace(/\s+/g, " ")
  );
}

export type ExistingMember = {
  id: string;
  name: string;
  groupId: string;
  groupName: string;
};

export type DuplicateMatch = {
  member: ExistingMember;
  /** true si ya está en el mismo grupo; false si está en otro del evento. */
  sameGroup: boolean;
};

/**
 * Busca un nombre equivalente entre los integrantes del evento.
 * Se revisa el evento entero, no solo el grupo: inscribir a la misma persona en
 * dos grupos también descuadra el total y es un error más difícil de ver.
 */
export function findDuplicate(
  name: string,
  groupId: string,
  existing: ExistingMember[],
): DuplicateMatch | null {
  const target = normalizeName(name);
  if (!target) return null;

  const matches = existing.filter((m) => normalizeName(m.name) === target);
  if (matches.length === 0) return null;

  // Si ya está en el mismo grupo, ese es el aviso más relevante.
  const inSameGroup = matches.find((m) => m.groupId === groupId);
  return inSameGroup
    ? { member: inSameGroup, sameGroup: true }
    : { member: matches[0], sameGroup: false };
}

/** Mensaje que ve quien está inscribiendo. */
export function duplicateMessage(match: DuplicateMatch): string {
  return match.sameGroup
    ? `Ya hay alguien llamado «${match.member.name}» en este grupo. Si de verdad son dos personas distintas, confirma para agregarlo igual.`
    : `«${match.member.name}» ya está inscrito en el grupo «${match.member.groupName}» de este evento. Si son dos personas distintas, confirma para agregarlo igual.`;
}
