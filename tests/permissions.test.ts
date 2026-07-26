import { describe, expect, it } from "vitest";
import type { Role } from "@prisma/client";

import {
  PASTOR_CAN_MANAGE,
  canCheckInAnyGroup,
  canManage,
  canManagePolls,
  canManageUsers,
  canViewEverything,
  canViewPaymentLog,
  dashboardPath,
} from "@/lib/permissions";

/**
 * La tabla de permisos, escrita a mano. Si alguien cambia una función de
 * `lib/permissions.ts` y con eso le abre una puerta a un rol que no debía
 * tenerla, aquí salta.
 */

const ROLES: Role[] = ["ADMIN", "PASTOR", "LEADER"];

describe("permisos por rol", () => {
  it("solo el admin gestiona (con PASTOR_CAN_MANAGE en false)", () => {
    expect(PASTOR_CAN_MANAGE).toBe(false);
    expect(canManage("ADMIN")).toBe(true);
    expect(canManage("PASTOR")).toBe(false);
    expect(canManage("LEADER")).toBe(false);
  });

  it("admin y pastor ven todo; el líder no", () => {
    expect(canViewEverything("ADMIN")).toBe(true);
    expect(canViewEverything("PASTOR")).toBe(true);
    expect(canViewEverything("LEADER")).toBe(false);
  });

  it("gestionar usuarios va de la mano con gestionar", () => {
    for (const role of ROLES) {
      expect(canManageUsers(role)).toBe(canManage(role));
    }
  });

  it("las encuestas son la excepción del pastor", () => {
    expect(canManagePolls("PASTOR")).toBe(true);
    expect(canManagePolls("ADMIN")).toBe(true);
    expect(canManagePolls("LEADER")).toBe(false);
  });

  it("el check-in en cualquier grupo es de admin y pastor", () => {
    expect(canCheckInAnyGroup("ADMIN")).toBe(true);
    expect(canCheckInAnyGroup("PASTOR")).toBe(true);
    expect(canCheckInAnyGroup("LEADER")).toBe(false);
  });

  it("la bitácora de pagos es SOLO del admin", () => {
    expect(canViewPaymentLog("ADMIN")).toBe(true);
    expect(canViewPaymentLog("PASTOR")).toBe(false);
    expect(canViewPaymentLog("LEADER")).toBe(false);
  });

  it("el líder no puede nada de administración", () => {
    expect(canManage("LEADER")).toBe(false);
    expect(canManageUsers("LEADER")).toBe(false);
    expect(canViewEverything("LEADER")).toBe(false);
    expect(canViewPaymentLog("LEADER")).toBe(false);
    expect(canManagePolls("LEADER")).toBe(false);
    expect(canCheckInAnyGroup("LEADER")).toBe(false);
  });

  it("cada rol tiene su panel", () => {
    expect(dashboardPath("ADMIN")).toBe("/admin");
    expect(dashboardPath("PASTOR")).toBe("/pastor");
    expect(dashboardPath("LEADER")).toBe("/lider");
  });
});
