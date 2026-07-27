import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@prisma/client";

/**
 * La prueba más importante del proyecto: el aislamiento entre líderes.
 *
 * Un líder tiene que poder trabajar en SU grupo y en ninguno más, aunque
 * escriba el id de otro grupo a mano en la URL o llame a la API directamente.
 * Si alguien toca `lib/guards.ts` y rompe eso, estos casos fallan.
 *
 * La sesión y Prisma están simulados: no hace falta base de datos.
 */

const auth = vi.fn();
vi.mock("@/auth", () => ({ auth: () => auth() }));

const prisma = {
  user: { findUnique: vi.fn() },
  group: { findUnique: vi.fn() },
  member: { findUnique: vi.fn() },
};
vi.mock("@/lib/prisma", () => ({ prisma }));

const {
  HttpError,
  requireCheckInAccess,
  requireGlobalViewer,
  requireGroupAccess,
  requireManager,
  requireMemberAccess,
  requirePaymentLogViewer,
  requireUser,
} = await import("@/lib/guards");

// --- Datos de prueba --------------------------------------------------------

const LEADER_A = { id: "u-lider-a", username: "lider.a", name: "Ana", role: "LEADER" as Role };
const LEADER_B = { id: "u-lider-b", username: "lider.b", name: "Beto", role: "LEADER" as Role };
const ADMIN = { id: "u-admin", username: "admin", name: "Admin", role: "ADMIN" as Role };
const PASTOR = { id: "u-pastor", username: "pastor", name: "Pastor", role: "PASTOR" as Role };

/** Grupo "Águilas", cuyo líder es Ana. */
const GROUP_A = {
  id: "g-aguilas",
  name: "Águilas",
  eventId: "e-campamento",
  leaderId: LEADER_A.id,
  event: { id: "e-campamento", name: "Campamento" },
};

/**
 * Simula la sesión. Prepara dos cosas, porque los guards ya no se fían solo del
 * token: el JWT que trae el navegador y la fila del usuario en la base, de
 * donde sale el rol de verdad en cada petición (ver `lib/session.ts`).
 *
 * `enLaBase` permite que ambas cosas NO coincidan, que es justo lo que pasa
 * cuando a alguien lo desactivan o le cambian el rol con la sesión ya abierta.
 */
function signedInAs(
  user: typeof LEADER_A | null,
  enLaBase: { active?: boolean; role?: Role } | null = {},
) {
  auth.mockResolvedValue(user ? { user } : null);
  prisma.user.findUnique.mockResolvedValue(
    user && enLaBase ? { ...user, active: true, ...enLaBase } : null,
  );
}

/** Ejecuta `fn` y devuelve el HttpError que lanzó (falla si no lanza). */
async function catchHttpError(fn: () => Promise<unknown>): Promise<InstanceType<typeof HttpError>> {
  try {
    await fn();
  } catch (error) {
    if (error instanceof HttpError) return error;
    throw error;
  }
  throw new Error("Se esperaba un HttpError y no se lanzó ninguno.");
}

beforeEach(() => {
  vi.clearAllMocks();
  prisma.group.findUnique.mockResolvedValue(GROUP_A);
});

// --- Sesión -----------------------------------------------------------------

describe("sesión", () => {
  it("sin sesión, 401", async () => {
    signedInAs(null);
    const error = await catchHttpError(() => requireUser());
    expect(error.status).toBe(401);
  });

  it("con sesión, devuelve al usuario", async () => {
    signedInAs(LEADER_A);
    await expect(requireUser()).resolves.toMatchObject({ id: LEADER_A.id });
  });

  /**
   * El token dura siete días y nadie lo refresca. Si los guards se fiaran de
   * él, "Desactivar" no echaría a nadie hasta la semana siguiente.
   */
  it("a un usuario desactivado ya no le vale su token", async () => {
    signedInAs(ADMIN, { active: false });
    const error = await catchHttpError(() => requireUser());
    expect(error.status).toBe(401);
  });

  it("a un usuario borrado tampoco", async () => {
    signedInAs(ADMIN, null);
    const error = await catchHttpError(() => requireUser());
    expect(error.status).toBe(401);
  });

  it("el rol sale de la base, no del token", async () => {
    // El token dice ADMIN porque así era al iniciar sesión; desde entonces le
    // bajaron el rol. Manda la base.
    signedInAs(ADMIN, { role: "LEADER" });
    await expect(requireUser()).resolves.toMatchObject({ role: "LEADER" });
  });

  it("quien fue admin y ya no lo es pierde el acceso de admin", async () => {
    signedInAs(ADMIN, { role: "LEADER" });
    const error = await catchHttpError(() => requireManager());
    expect(error.status).toBe(403);
  });

  it("y al revés: a quien acaban de ascender le vale ya", async () => {
    signedInAs(LEADER_A, { role: "ADMIN" });
    await expect(requireManager()).resolves.toMatchObject({ role: "ADMIN" });
  });
});

// --- Aislamiento entre líderes ---------------------------------------------

describe("acceso a un grupo", () => {
  it("el líder entra a SU grupo", async () => {
    signedInAs(LEADER_A);
    const { group } = await requireGroupAccess(GROUP_A.id, "write");
    expect(group.id).toBe(GROUP_A.id);
  });

  it("el líder NO entra al grupo de otro líder (403)", async () => {
    signedInAs(LEADER_B);
    const error = await catchHttpError(() => requireGroupAccess(GROUP_A.id, "read"));
    expect(error.status).toBe(403);
  });

  it("el líder NO escribe en el grupo de otro líder (403)", async () => {
    signedInAs(LEADER_B);
    const error = await catchHttpError(() => requireGroupAccess(GROUP_A.id, "write"));
    expect(error.status).toBe(403);
  });

  it("un grupo sin líder asignado no es de nadie", async () => {
    prisma.group.findUnique.mockResolvedValue({ ...GROUP_A, leaderId: null });
    signedInAs(LEADER_A);
    const error = await catchHttpError(() => requireGroupAccess(GROUP_A.id, "read"));
    expect(error.status).toBe(403);
  });

  it("el admin entra a cualquier grupo y puede escribir", async () => {
    signedInAs(ADMIN);
    await expect(requireGroupAccess(GROUP_A.id, "write")).resolves.toBeTruthy();
  });

  it("el pastor lee cualquier grupo pero no escribe (403)", async () => {
    signedInAs(PASTOR);
    await expect(requireGroupAccess(GROUP_A.id, "read")).resolves.toBeTruthy();

    const error = await catchHttpError(() => requireGroupAccess(GROUP_A.id, "write"));
    expect(error.status).toBe(403);
  });

  it("grupo inexistente, 404", async () => {
    prisma.group.findUnique.mockResolvedValue(null);
    signedInAs(ADMIN);
    const error = await catchHttpError(() => requireGroupAccess("no-existe", "read"));
    expect(error.status).toBe(404);
  });

  it("sin sesión no se llega ni a consultar el grupo", async () => {
    signedInAs(null);
    await catchHttpError(() => requireGroupAccess(GROUP_A.id, "read"));
    expect(prisma.group.findUnique).not.toHaveBeenCalled();
  });
});

// --- El mismo aislamiento, partiendo del integrante -------------------------

describe("acceso a un integrante", () => {
  const MEMBER = { id: "m-1", name: "Juan Pérez", groupId: GROUP_A.id };

  it("el líder edita a alguien de su grupo", async () => {
    prisma.member.findUnique.mockResolvedValue(MEMBER);
    signedInAs(LEADER_A);
    const { member } = await requireMemberAccess(MEMBER.id, "write");
    expect(member.id).toBe(MEMBER.id);
  });

  it("el líder NO edita a alguien del grupo de otro (403)", async () => {
    prisma.member.findUnique.mockResolvedValue(MEMBER);
    signedInAs(LEADER_B);
    const error = await catchHttpError(() => requireMemberAccess(MEMBER.id, "write"));
    expect(error.status).toBe(403);
  });

  it("integrante inexistente, 404", async () => {
    prisma.member.findUnique.mockResolvedValue(null);
    signedInAs(ADMIN);
    const error = await catchHttpError(() => requireMemberAccess("no-existe", "read"));
    expect(error.status).toBe(404);
  });
});

// --- Check-in ---------------------------------------------------------------

describe("check-in", () => {
  it("el líder marca llegadas solo en su grupo", async () => {
    signedInAs(LEADER_A);
    await expect(requireCheckInAccess(GROUP_A.id)).resolves.toBeTruthy();

    signedInAs(LEADER_B);
    const error = await catchHttpError(() => requireCheckInAccess(GROUP_A.id));
    expect(error.status).toBe(403);
  });

  it("el pastor sí marca llegadas en cualquier grupo (excepción documentada)", async () => {
    signedInAs(PASTOR);
    await expect(requireCheckInAccess(GROUP_A.id)).resolves.toBeTruthy();
  });
});

// --- Guards de rol ----------------------------------------------------------

describe("guards por rol", () => {
  it("requireManager: solo admin", async () => {
    signedInAs(ADMIN);
    await expect(requireManager()).resolves.toBeTruthy();

    for (const user of [PASTOR, LEADER_A]) {
      signedInAs(user);
      const error = await catchHttpError(() => requireManager());
      expect(error.status).toBe(403);
    }
  });

  it("requireGlobalViewer: admin y pastor, no el líder", async () => {
    for (const user of [ADMIN, PASTOR]) {
      signedInAs(user);
      await expect(requireGlobalViewer()).resolves.toBeTruthy();
    }
    signedInAs(LEADER_A);
    const error = await catchHttpError(() => requireGlobalViewer());
    expect(error.status).toBe(403);
  });

  it("requirePaymentLogViewer: SOLO el admin ve la bitácora", async () => {
    signedInAs(ADMIN);
    await expect(requirePaymentLogViewer()).resolves.toBeTruthy();

    for (const user of [PASTOR, LEADER_A]) {
      signedInAs(user);
      const error = await catchHttpError(() => requirePaymentLogViewer());
      expect(error.status).toBe(403);
    }
  });
});
