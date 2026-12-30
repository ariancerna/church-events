import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@prisma/client";

/**
 * Sesiones viejas: a alguien lo eliminan, lo desactivan o le cambian el rol con
 * la app abierta. Su cookie sigue siendo válida para el middleware, que no puede
 * consultar la base. Si la página lo mandara a /login, el middleware lo
 * devolvería al panel y el navegador se quedaría dando vueltas
 * (ERR_TOO_MANY_REDIRECTS) hasta que la cookie caducara, siete días después.
 */

const auth = vi.fn();
const signOut = vi.fn();
vi.mock("@/auth", () => ({ auth: () => auth(), signOut: (o: unknown) => signOut(o) }));

const findUnique = vi.fn();
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique } } }));

// El `redirect` de verdad también corta la ejecución lanzando.
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));

const { getPageUser, requirePageLeader } = await import("@/lib/page-guards");
const { GET } = await import("@/app/api/sesion/route");

const ANA = { id: "u-ana", username: "ana", name: "Ana", role: "LEADER" as Role };

/** El token que trae el navegador y la fila que hay en la base. */
function session(token: typeof ANA | null, row: (typeof ANA & { active: boolean }) | null) {
  auth.mockResolvedValue(token ? { user: token } : null);
  findUnique.mockResolvedValue(row);
}

beforeEach(() => {
  vi.clearAllMocks();
});

const STALE = [
  ["eliminado", null],
  ["desactivado", { ...ANA, active: false }],
  ["con otro rol", { ...ANA, role: "PASTOR" as Role, active: true }],
] as const;

describe("páginas con una sesión vieja", () => {
  it.each(STALE)("usuario %s: va a cerrar la sesión, no a /login", async (_, row) => {
    session(ANA, row);
    await expect(getPageUser()).rejects.toThrow("redirect:/api/sesion");
    await expect(requirePageLeader()).rejects.toThrow("redirect:/api/sesion");
  });

  it("sin sesión va directo a /login", async () => {
    session(null, null);
    await expect(getPageUser()).rejects.toThrow("redirect:/login");
  });

  it("con la sesión al día no redirige", async () => {
    session(ANA, { ...ANA, active: true });
    await expect(getPageUser()).resolves.toEqual(ANA);
  });
});

describe("GET /api/sesion", () => {
  it.each(STALE)("usuario %s: borra la cookie y lleva al login", async (_, row) => {
    session(ANA, row);
    await expect(GET()).rejects.toThrow("redirect:/login?sesion=cerrada");
    expect(signOut).toHaveBeenCalledWith({ redirect: false });
  });

  it("no cierra una sesión buena", async () => {
    session(ANA, { ...ANA, active: true });
    await expect(GET()).rejects.toThrow("redirect:/");
    expect(signOut).not.toHaveBeenCalled();
  });
});
