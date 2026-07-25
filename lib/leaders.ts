import { HttpError } from "@/lib/http";
import { prisma } from "@/lib/prisma";

/** El líder asignado a un grupo debe existir, estar activo y tener rol LEADER. */
export async function assertValidLeader(leaderId: string | null | undefined) {
  if (!leaderId) return;
  const leader = await prisma.user.findUnique({
    where: { id: leaderId },
    select: { role: true, active: true },
  });
  if (!leader || !leader.active) {
    throw new HttpError(400, "El líder seleccionado no existe o está inactivo.");
  }
  if (leader.role !== "LEADER") {
    throw new HttpError(400, "Solo puedes asignar usuarios con rol de líder.");
  }
}
