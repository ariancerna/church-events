import "server-only";

import { prisma } from "@/lib/prisma";
import { computeStats, sumStats } from "@/lib/stats";
import type {
  EventSummary,
  GroupDetail,
  GroupSummary,
  LeaderOption,
  MemberDTO,
  PaymentLogEntry,
  PhotoDTO,
  PollDTO,
} from "@/lib/types";

/** Prisma devuelve Decimal; los Client Components necesitan number. */
function toNum(value: unknown): number {
  if (value == null) return 0;
  return Number(value);
}
function toNumOrNull(value: unknown): number | null {
  if (value == null) return null;
  return Number(value);
}
function toIso(date: Date | null): string | null {
  return date ? date.toISOString() : null;
}

const memberSelect = {
  id: true,
  name: true,
  phone: true,
  emergencyContactName: true,
  emergencyContactPhone: true,
  paymentStatus: true,
  amountPaid: true,
  notes: true,
  checkedIn: true,
  checkedInAt: true,
} as const;

/** Lo mínimo para calcular estadísticas de un conjunto de integrantes. */
const countableSelect = {
  paymentStatus: true,
  amountPaid: true,
  checkedIn: true,
} as const;

type RawMember = {
  id: string;
  name: string;
  phone: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  paymentStatus: MemberDTO["paymentStatus"];
  amountPaid: unknown;
  notes: string | null;
  checkedIn: boolean;
  checkedInAt: Date | null;
};

function toMemberDTO(m: RawMember): MemberDTO {
  return {
    id: m.id,
    name: m.name,
    phone: m.phone,
    emergencyContactName: m.emergencyContactName,
    emergencyContactPhone: m.emergencyContactPhone,
    paymentStatus: m.paymentStatus,
    amountPaid: toNum(m.amountPaid),
    notes: m.notes,
    checkedIn: m.checkedIn,
    checkedInAt: toIso(m.checkedInAt),
  };
}

type Countable = { paymentStatus: MemberDTO["paymentStatus"]; amountPaid: unknown; checkedIn: boolean };

function statsOf(members: Countable[], fee: number | null) {
  return computeStats(
    members.map((m) => ({
      paymentStatus: m.paymentStatus,
      amountPaid: toNum(m.amountPaid),
      checkedIn: m.checkedIn,
    })),
    fee,
  );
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
  const events = await prisma.event.findMany({
    where: {
      ...(filters.includeArchived ? {} : { isArchived: false }),
      ...(filters.eventType ? { eventType: filters.eventType } : {}),
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    include: {
      groups: { include: { members: { select: countableSelect } } },
    },
  });

  return events.map((event) => {
    const fee = toNumOrNull(event.feeAmount);
    const perGroup = event.groups.map((g) => statsOf(g.members, fee));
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
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      groups: {
        orderBy: { createdAt: "asc" },
        include: {
          leader: { select: { id: true, name: true } },
          members: { select: countableSelect },
        },
      },
    },
  });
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
    stats: statsOf(g.members, fee),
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
  const [polls, groups] = await Promise.all([
    prisma.poll.findMany({
      where: { eventId },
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
 */
export async function getPollResults(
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

  // Las opciones salen SIEMPRE de la base: si el admin agrega o quita un grupo
  // del evento, la encuesta se actualiza sola. Y solo de ESE evento, nunca se
  // mezclan grupos de otros eventos aunque haya varios abiertos a la vez.
  const groups = await prisma.group.findMany({
    where: { eventId: poll.eventId },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });

  // Los votos se cuentan por encuesta: cada marcador es independiente.
  const tally = await prisma.vote.groupBy({
    by: ["groupId"],
    where: { pollId: poll.id },
    _count: { _all: true },
  });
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
}

// --- Grupos -----------------------------------------------------------------

export async function getGroupDetail(groupId: string): Promise<GroupDetail | null> {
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
}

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

/** Grupos asignados a un líder concreto. */
export async function getGroupsForLeader(leaderId: string): Promise<GroupSummary[]> {
  const groups = await prisma.group.findMany({
    where: { leaderId },
    orderBy: { createdAt: "asc" },
    include: {
      event: true,
      members: { select: countableSelect },
    },
  });

  return groups.map((g) => ({
    id: g.id,
    name: g.name,
    mission: g.mission,
    leaderId: g.leaderId,
    leaderName: null,
    eventId: g.eventId,
    eventName: g.event.name,
    stats: statsOf(g.members, toNumOrNull(g.event.feeAmount)),
  }));
}

/**
 * Lo que ve el líder al entrar: sus grupos ordenados por evento.
 *
 * Va aparte de `getGroupsForLeader` porque el panel necesita el evento como
 * cabecera —fecha y link a la página pública con la lista de qué llevar—, y
 * `GroupSummary` solo carga el nombre. Un líder tiene un puñado de grupos, así
 * que agrupar en memoria sale más barato que una segunda consulta.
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
  const groups = await prisma.group.findMany({
    where: { leaderId },
    orderBy: [{ event: { date: "asc" } }, { createdAt: "asc" }],
    include: {
      event: true,
      members: { select: countableSelect },
    },
  });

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
      stats: statsOf(g.members, toNumOrNull(g.event.feeAmount)),
    });
  }

  return [...events.values()];
}

/** Todos los grupos de todos los eventos (admin y pastor). */
export async function getAllGroupSummaries(): Promise<GroupSummary[]> {
  const groups = await prisma.group.findMany({
    orderBy: [{ event: { createdAt: "desc" } }, { createdAt: "asc" }],
    include: {
      event: true,
      leader: { select: { id: true, name: true } },
      members: { select: countableSelect },
    },
  });

  return groups.map((g) => ({
    id: g.id,
    name: g.name,
    mission: g.mission,
    leaderId: g.leaderId,
    leaderName: g.leader?.name ?? null,
    eventId: g.eventId,
    eventName: g.event.name,
    stats: statsOf(g.members, toNumOrNull(g.event.feeAmount)),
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
