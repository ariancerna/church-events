import "server-only";
import { cache } from "react";

import { getTotalsByGroup } from "@/lib/member-totals";
import { memberSelect, toMemberDTO } from "@/lib/members";
import { prisma } from "@/lib/prisma";
import { computeStats, statsFromTotals, sumStats } from "@/lib/stats";
import type {
  EventSummary,
  GroupDetail,
  GroupSummary,
  LeaderOption,
  PaymentLogEntry,
  PhotoDTO,
  PollDTO,
} from "@/lib/types";

/** Prisma devuelve Decimal; los Client Components necesitan number. */
function toNumOrNull(value: unknown): number | null {
  if (value == null) return null;
  return Number(value);
}
function toIso(date: Date | null): string | null {
  return date ? date.toISOString() : null;
}

// --- Eventos ----------------------------------------------------------------

export type EventFilters = {
  /** Por defecto los archivados no salen en el listado. */
  includeArchived?: boolean;
  /** Filtro por tipo ("Campamento", "Retiro"…). */
  eventType?: string | null;
};

export async function getEventSummaries(
  filters: EventFilters = {},
): Promise<EventSummary[]> {
  const where = {
    ...(filters.includeArchived ? {} : { isArchived: false }),
    ...(filters.eventType ? { eventType: filters.eventType } : {}),
  };

  const [events, totals] = await Promise.all([
    prisma.event.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      include: { groups: { select: { id: true } } },
    }),
    getTotalsByGroup({ group: { event: where } }),
  ]);

  return events.map((event) => {
    const fee = toNumOrNull(event.feeAmount);
    const perGroup = event.groups.map((g) => statsFromTotals(totals.get(g.id), fee));
    return {
      id: event.id,
      name: event.name,
      description: event.description,
      eventType: event.eventType,
      date: toIso(event.date),
      feeAmount: fee,
      isArchived: event.isArchived,
      packingList: event.packingList,
      publicCode: event.publicCode,
      groupCount: event.groups.length,
      stats: sumStats(perGroup),
    };
  });
}

/** Tipos de evento existentes, para el desplegable de filtro. */
export async function getEventTypes(): Promise<string[]> {
  const rows = await prisma.event.findMany({
    where: { eventType: { not: null } },
    distinct: ["eventType"],
    select: { eventType: true },
    orderBy: { eventType: "asc" },
  });
  return rows.map((r) => r.eventType!).filter(Boolean);
}

export async function getEventDetail(eventId: string) {
  const [event, totals] = await Promise.all([
    prisma.event.findUnique({
      where: { id: eventId },
      include: {
        groups: {
          orderBy: { createdAt: "asc" },
          include: { leader: { select: { id: true, name: true } } },
        },
      },
    }),
    getTotalsByGroup({ group: { eventId } }),
  ]);
  if (!event) return null;

  const fee = toNumOrNull(event.feeAmount);

  const groups: GroupSummary[] = event.groups.map((g) => ({
    id: g.id,
    name: g.name,
    mission: g.mission,
    leaderId: g.leaderId,
    leaderName: g.leader?.name ?? null,
    eventId: event.id,
    eventName: event.name,
    stats: statsFromTotals(totals.get(g.id), fee),
  }));

  return {
    event: {
      id: event.id,
      name: event.name,
      description: event.description,
      eventType: event.eventType,
      date: toIso(event.date),
      feeAmount: fee,
      isArchived: event.isArchived,
      packingList: event.packingList,
      publicCode: event.publicCode,
      groupCount: groups.length,
      stats: sumStats(groups.map((g) => g.stats)),
    } satisfies EventSummary,
    groups,
  };
}

// --- Encuestas --------------------------------------------------------------

export async function getEventPolls(eventId: string): Promise<PollDTO[]> {
  return loadPolls(eventId);
}

/** Una sola encuesta, con su marcador al día. Null si ya no existe. */
export async function getPoll(
  eventId: string,
  pollId: string,
): Promise<PollDTO | null> {
  const [poll] = await loadPolls(eventId, pollId);
  return poll ?? null;
}

async function loadPolls(eventId: string, pollId?: string): Promise<PollDTO[]> {
  const [polls, groups] = await Promise.all([
    prisma.poll.findMany({
      where: { eventId, ...(pollId ? { id: pollId } : {}) },
      orderBy: { createdAt: "asc" },
      select: { id: true, question: true, isActive: true, votingCode: true },
    }),
    prisma.group.findMany({
      where: { eventId },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  if (polls.length === 0) return [];

  // Un solo conteo para todas las encuestas del evento. Se separa por
  // `isManual` para poder mostrar en el panel cuántos votos se registraron a
  // mano; el marcador público sigue usando el total.
  const tally = await prisma.vote.groupBy({
    by: ["pollId", "groupId", "isManual"],
    where: { pollId: { in: polls.map((p) => p.id) } },
    _count: { _all: true },
  });

  return polls.map((poll) => {
    const rows = tally.filter((t) => t.pollId === poll.id);
    const counts = new Map<string, number>();
    const manualCounts = new Map<string, number>();
    for (const row of rows) {
      counts.set(row.groupId, (counts.get(row.groupId) ?? 0) + row._count._all);
      if (row.isManual) {
        manualCounts.set(
          row.groupId,
          (manualCounts.get(row.groupId) ?? 0) + row._count._all,
        );
      }
    }
    const totalVotes = [...counts.values()].reduce((a, n) => a + n, 0);
    const manualVotes = [...manualCounts.values()].reduce((a, n) => a + n, 0);

    return {
      id: poll.id,
      question: poll.question,
      isActive: poll.isActive,
      votingCode: poll.votingCode,
      totalVotes,
      manualVotes,
      results: groups.map((g) => {
        const votes = counts.get(g.id) ?? 0;
        return {
          groupId: g.id,
          name: g.name,
          votes,
          percent: totalVotes ? Math.round((votes / totalVotes) * 100) : 0,
          manualVotes: manualCounts.get(g.id) ?? 0,
        };
      }),
    };
  });
}

export type PollResults = {
  question: string;
  isActive: boolean;
  eventName: string;
  totalVotes: number;
  options: { groupId: string; name: string; votes: number; percent: number }[];
};

/**
 * Marcador público de una encuesta. Lo usan la página `/votar/[votingCode]` y
 * su endpoint. Devuelve null si el código no existe.
 *
 * Va con `cache` porque la página lo pide dos veces, para el título y para el
 * marcador. Al anunciar la encuesta la abre todo el mundo a la vez.
 */
export const getPollResults = cache(async function getPollResults(
  votingCode: string,
): Promise<PollResults | null> {
  const poll = await prisma.poll.findUnique({
    where: { votingCode },
    select: {
      id: true,
      question: true,
      isActive: true,
      eventId: true,
      event: { select: { name: true } },
    },
  });
  if (!poll) return null;

  const [groups, tally] = await Promise.all([
    // Las opciones salen SIEMPRE de la base: si el admin agrega o quita un grupo
    // del evento, la encuesta se actualiza sola. Y solo de ESE evento, nunca se
    // mezclan grupos de otros eventos aunque haya varios abiertos a la vez.
    prisma.group.findMany({
      where: { eventId: poll.eventId },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    }),
    // Los votos se cuentan por encuesta: cada marcador es independiente.
    prisma.vote.groupBy({
      by: ["groupId"],
      where: { pollId: poll.id },
      _count: { _all: true },
    }),
  ]);
  const votesByGroup = new Map(tally.map((t) => [t.groupId, t._count._all]));

  const counts = groups.map((g) => ({
    groupId: g.id,
    name: g.name,
    votes: votesByGroup.get(g.id) ?? 0,
  }));
  const totalVotes = counts.reduce((a, c) => a + c.votes, 0);

  return {
    question: poll.question,
    isActive: poll.isActive,
    eventName: poll.event.name,
    totalVotes,
    options: counts.map((c) => ({
      ...c,
      percent: totalVotes ? Math.round((c.votes / totalVotes) * 100) : 0,
    })),
  };
});

// --- Grupos -----------------------------------------------------------------

/**
 * Todo lo que muestra la pantalla de un grupo.
 *
 * Va con `cache` porque la página lo necesita para el enlace de "volver" y la
 * vista para pintarlo: así las dos comparten una sola consulta. Solo dura lo que
 * dura esa petición, nunca se comparte entre personas.
 */
export const getGroupDetail = cache(async function getGroupDetail(
  groupId: string,
): Promise<GroupDetail | null> {
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    include: {
      event: true,
      leader: { select: { id: true, name: true } },
      members: { orderBy: { name: "asc" }, select: memberSelect },
      photos: {
        orderBy: { createdAt: "desc" },
        select: { id: true, uploaderName: true, createdAt: true },
      },
    },
  });
  if (!group) return null;

  const fee = toNumOrNull(group.event.feeAmount);
  const members = group.members.map(toMemberDTO);
  const photos: PhotoDTO[] = group.photos.map((p) => ({
    id: p.id,
    uploaderName: p.uploaderName,
    createdAt: p.createdAt.toISOString(),
  }));

  return {
    id: group.id,
    name: group.name,
    mission: group.mission,
    leaderId: group.leaderId,
    leaderName: group.leader?.name ?? null,
    eventId: group.eventId,
    eventName: group.event.name,
    eventDate: toIso(group.event.date),
    feeAmount: fee,
    uploadCode: group.uploadCode,
    members,
    photos,
    stats: computeStats(members, fee),
  };
});

/** Nombres + qrToken de un grupo, para la hoja imprimible de códigos QR. */
export async function getGroupQrData(groupId: string) {
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: {
      id: true,
      name: true,
      event: { select: { name: true, date: true } },
      members: {
        orderBy: { name: "asc" },
        select: { id: true, name: true, qrToken: true, checkedIn: true },
      },
    },
  });
  return group;
}

/**
 * Lo que ve el líder al entrar: sus grupos ordenados por evento.
 *
 * El panel necesita el evento como cabecera —fecha y link a la página pública
 * con la lista de qué llevar—, y `GroupSummary` solo carga el nombre. Un líder
 * tiene un puñado de grupos, así que juntarlos por evento se hace en memoria.
 */
export type LeaderEvent = {
  id: string;
  name: string;
  date: Date | null;
  publicCode: string;
  groups: GroupSummary[];
};

export async function getEventsForLeader(
  leaderId: string,
): Promise<LeaderEvent[]> {
  const [groups, totals] = await Promise.all([
    prisma.group.findMany({
      where: { leaderId },
      orderBy: [{ event: { date: "asc" } }, { createdAt: "asc" }],
      include: { event: true },
    }),
    getTotalsByGroup({ group: { leaderId } }),
  ]);

  const events = new Map<string, LeaderEvent>();

  for (const g of groups) {
    let event = events.get(g.eventId);
    if (!event) {
      event = {
        id: g.event.id,
        name: g.event.name,
        date: g.event.date,
        publicCode: g.event.publicCode,
        groups: [],
      };
      events.set(g.eventId, event);
    }

    event.groups.push({
      id: g.id,
      name: g.name,
      mission: g.mission,
      leaderId: g.leaderId,
      leaderName: null,
      eventId: g.eventId,
      eventName: g.event.name,
      stats: statsFromTotals(totals.get(g.id), toNumOrNull(g.event.feeAmount)),
    });
  }

  return [...events.values()];
}

/** Todos los grupos de todos los eventos (admin y pastor). */
export async function getAllGroupSummaries(): Promise<GroupSummary[]> {
  const [groups, totals] = await Promise.all([
    prisma.group.findMany({
      orderBy: [{ event: { createdAt: "desc" } }, { createdAt: "asc" }],
      include: {
        event: true,
        leader: { select: { id: true, name: true } },
      },
    }),
    getTotalsByGroup({}),
  ]);

  return groups.map((g) => ({
    id: g.id,
    name: g.name,
    mission: g.mission,
    leaderId: g.leaderId,
    leaderName: g.leader?.name ?? null,
    eventId: g.eventId,
    eventName: g.event.name,
    stats: statsFromTotals(totals.get(g.id), toNumOrNull(g.event.feeAmount)),
  }));
}

// --- Páginas públicas -------------------------------------------------------

/** Info pública del evento: nombre, fecha, descripción y qué llevar. Nada más. */
export async function getPublicEvent(publicCode: string) {
  const event = await prisma.event.findUnique({
    where: { publicCode },
    select: {
      name: true,
      description: true,
      eventType: true,
      date: true,
      packingList: true,
    },
  });
  if (!event) return null;
  return { ...event, date: toIso(event.date) };
}

/** Galería pública de un grupo: solo el nombre y las fotos. */
export async function getPublicGallery(uploadCode: string) {
  const group = await prisma.group.findUnique({
    where: { uploadCode },
    select: {
      id: true,
      name: true,
      event: { select: { name: true } },
      photos: {
        orderBy: { createdAt: "desc" },
        select: { id: true, uploaderName: true, createdAt: true },
      },
    },
  });
  if (!group) return null;

  return {
    groupName: group.name,
    eventName: group.event.name,
    photos: group.photos.map((p) => ({
      id: p.id,
      uploaderName: p.uploaderName,
      createdAt: p.createdAt.toISOString(),
    })),
  };
}

// --- Usuarios ---------------------------------------------------------------

export async function getLeaderOptions(): Promise<LeaderOption[]> {
  const leaders = await prisma.user.findMany({
    where: { role: "LEADER", active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, username: true },
  });
  return leaders;
}

export async function getUsers() {
  const users = await prisma.user.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      username: true,
      email: true,
      role: true,
      active: true,
      createdAt: true,
      _count: { select: { groups: true } },
    },
  });
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    username: u.username,
    email: u.email,
    role: u.role,
    active: u.active,
    groupCount: u._count.groups,
  }));
}

/**
 * Los datos que alguien ve de sí mismo en "Mi perfil".
 *
 * `currentUser()` no trae el correo porque a los guards no les hace falta y no
 * conviene arrastrarlo en cada petición; aquí sí, que es donde se edita.
 */
export async function getProfile(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      username: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });
}

// --- Bitácora de cuentas ----------------------------------------------------

export const USER_LOG_PAGE_SIZE = 50;

/** La bitácora de gestión de cuentas, de lo más reciente a lo más viejo. */
export async function getUserLog({ page = 1 }: { page?: number } = {}) {
  const current = Math.max(1, page);

  const [entries, total] = await Promise.all([
    prisma.userLog.findMany({
      orderBy: { createdAt: "desc" },
      skip: (current - 1) * USER_LOG_PAGE_SIZE,
      take: USER_LOG_PAGE_SIZE,
    }),
    prisma.userLog.count(),
  ]);

  return { entries, total };
}

/**
 * Solicitudes de contraseña que el administrador aún no ha atendido.
 *
 * Se traen todas sin paginar a propósito: si esta lista llega a ser larga el
 * problema no es la consulta, es que nadie la está mirando.
 */
export async function getPendingPasswordResetRequests() {
  return prisma.passwordResetRequest.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      identifier: true,
      note: true,
      createdAt: true,
      user: { select: { id: true, name: true, username: true, active: true } },
    },
  });
}

// --- Bitácora de pagos ------------------------------------------------------

export const PAYMENT_LOG_PAGE_SIZE = 50;

/**
 * Lee la bitácora de pagos, de lo más reciente a lo más antiguo.
 *
 * Quien llama TIENE que haber comprobado antes que el usuario es admin
 * (`requirePagePaymentLogViewer`): esta función no valida permisos.
 */
export async function getPaymentLog({
  eventId,
  page = 1,
}: {
  eventId?: string;
  page?: number;
} = {}): Promise<{ entries: PaymentLogEntry[]; total: number; page: number }> {
  const current = Math.max(1, Math.floor(page));
  const where = eventId ? { eventId } : {};

  const [rows, total] = await Promise.all([
    prisma.paymentLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (current - 1) * PAYMENT_LOG_PAGE_SIZE,
      take: PAYMENT_LOG_PAGE_SIZE,
    }),
    prisma.paymentLog.count({ where }),
  ]);

  return {
    total,
    page: current,
    entries: rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      action: r.action,
      actorName: r.actorName,
      actorUsername: r.actorUsername,
      actorRole: r.actorRole,
      memberName: r.memberName,
      groupName: r.groupName,
      eventName: r.eventName,
      previousStatus: r.previousStatus,
      newStatus: r.newStatus,
      previousAmount: toNumOrNull(r.previousAmount),
      newAmount: toNumOrNull(r.newAmount),
    })),
  };
}

/** Eventos que aparecen en la bitácora, para el filtro de la pantalla. */
export async function getPaymentLogEvents(): Promise<
  { id: string; name: string }[]
> {
  const rows = await prisma.paymentLog.findMany({
    where: { eventId: { not: null } },
    distinct: ["eventId"],
    orderBy: { createdAt: "desc" },
    select: { eventId: true, eventName: true },
  });
  return rows.map((r) => ({ id: r.eventId!, name: r.eventName }));
}
