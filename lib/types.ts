import type { PaymentStatus, Role } from "@prisma/client";

// Tipos "planos" (sin Decimal ni Date) para poder pasarlos de un Server
// Component a un Client Component sin problemas de serialización.

export type MemberDTO = {
  id: string;
  name: string;
  phone: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  paymentStatus: PaymentStatus;
  amountPaid: number;
  notes: string | null;
  checkedIn: boolean;
  checkedInAt: string | null;
  /** Para saber cuál de dos copias del mismo integrante es la más reciente. */
  updatedAt: string;
};

export type GroupSummary = {
  id: string;
  name: string;
  mission: string | null;
  leaderId: string | null;
  leaderName: string | null;
  eventId: string;
  eventName: string;
  stats: Stats;
};

export type GroupDetail = GroupSummary & {
  feeAmount: number | null;
  eventDate: string | null;
  /** Token del link público de subida de fotos de este grupo. */
  uploadCode: string;
  members: MemberDTO[];
  photos: PhotoDTO[];
};

export type PhotoDTO = {
  id: string;
  uploaderName: string | null;
  createdAt: string;
};

export type EventSummary = {
  id: string;
  name: string;
  description: string | null;
  eventType: string | null;
  date: string | null;
  feeAmount: number | null;
  isArchived: boolean;
  packingList: string[];
  publicCode: string;
  groupCount: number;
  stats: Stats;
};

export type PollDTO = {
  id: string;
  question: string;
  isActive: boolean;
  votingCode: string;
  totalVotes: number;
  /** Cuántos del total se registraron a mano desde el panel. */
  manualVotes: number;
  results: {
    groupId: string;
    name: string;
    votes: number;
    percent: number;
    /** Parte de `votes` que se registró a mano. Solo se ve en el panel. */
    manualVotes: number;
  }[];
};

export type Stats = {
  totalMembers: number;
  paid: number;
  partial: number;
  unpaid: number;
  collected: number;
  /** Cuántos ya hicieron check-in el día del evento. */
  checkedIn: number;
  /** null cuando el evento no tiene `feeAmount` definido. */
  expected: number | null;
  /** expected - collected (nunca negativo), o null si no hay `feeAmount`. */
  pending: number | null;
};

/** Una línea de la bitácora de pagos (solo la ve el administrador). */
export type PaymentLogEntry = {
  id: string;
  createdAt: string;
  action: "UPDATE" | "DELETE";
  actorName: string;
  actorUsername: string;
  actorRole: Role;
  memberName: string;
  groupName: string;
  eventName: string;
  previousStatus: PaymentStatus | null;
  newStatus: PaymentStatus | null;
  previousAmount: number | null;
  newAmount: number | null;
};

/** Lo único que necesitan los gráficos de cada grupo. */
export type ChartGroup = {
  name: string;
  paid: number;
  partial: number;
  unpaid: number;
  collected: number;
};

export type LeaderOption = {
  id: string;
  name: string;
  username: string;
};
