import type { MemberDTO } from "@/lib/types";

/** Los campos de un integrante que ve la app. El `qrToken` no está a propósito. */
export const memberSelect = {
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
  updatedAt: true,
} as const;

type RawMember = Omit<MemberDTO, "amountPaid" | "checkedInAt" | "updatedAt"> & {
  amountPaid: unknown;
  checkedInAt: Date | null;
  updatedAt: Date;
};

/** De la fila de Prisma (Decimal, Date) a lo que puede viajar al navegador. */
export function toMemberDTO(m: RawMember): MemberDTO {
  return {
    id: m.id,
    name: m.name,
    phone: m.phone,
    emergencyContactName: m.emergencyContactName,
    emergencyContactPhone: m.emergencyContactPhone,
    paymentStatus: m.paymentStatus,
    amountPaid: Number(m.amountPaid ?? 0),
    notes: m.notes,
    checkedIn: m.checkedIn,
    checkedInAt: m.checkedInAt ? m.checkedInAt.toISOString() : null,
    updatedAt: m.updatedAt.toISOString(),
  };
}
