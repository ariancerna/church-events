import { describe, expect, it } from "vitest";

import { diffUser, isMeaningfulChange, type UserSnapshot } from "@/lib/user-log";

/**
 * La bitácora de cuentas vigila lo único que puede dar acceso a todo lo demás:
 * los roles, las desactivaciones y las contraseñas. Estas pruebas cuidan las
 * dos formas en que dejaría de servir: que se pierda un cambio importante, o
 * que se llene de ruido hasta que nadie la mire.
 */

const base: UserSnapshot = {
  name: "Ana Torres",
  username: "ana",
  email: "ana@correo.com",
  role: "LEADER",
  active: true,
};

describe("qué cambió en una cuenta", () => {
  it("guardar sin tocar nada no se registra", () => {
    // Abrir "Editar" y darle a Guardar es lo más normal del mundo; si eso
    // dejara línea, la bitácora sería ruido en una semana.
    expect(isMeaningfulChange(diffUser(base, base))).toBe(false);
  });

  it("un ascenso a administrador queda con su antes y su después", () => {
    const change = diffUser(base, { ...base, role: "ADMIN" });
    expect(change.previousRole).toBe("LEADER");
    expect(change.newRole).toBe("ADMIN");
    expect(isMeaningfulChange(change)).toBe(true);
  });

  it("desactivar y reactivar se distinguen", () => {
    const off = diffUser(base, { ...base, active: false });
    expect(off.previousActive).toBe(true);
    expect(off.newActive).toBe(false);

    const on = diffUser({ ...base, active: false }, base);
    expect(on.newActive).toBe(true);
  });

  it("una contraseña nueva se registra aunque no cambie nada más", () => {
    const change = diffUser(base, base, true);
    expect(change.passwordChanged).toBe(true);
    expect(change.changedFields).toEqual([]);
    expect(isMeaningfulChange(change)).toBe(true);
  });

  it("anota qué campos se tocaron, sin copiar su contenido", () => {
    const change = diffUser(base, {
      ...base,
      name: "Ana María Torres",
      username: "ana.torres",
      email: null,
    });
    expect(change.changedFields).toEqual(["name", "username", "email"]);
    // Los valores no se guardan: el nuevo ya está en la cuenta.
    expect(JSON.stringify(change)).not.toContain("Ana María");
  });

  it("poner un correo donde no había cuenta como cambio", () => {
    const change = diffUser({ ...base, email: null }, base);
    expect(change.changedFields).toEqual(["email"]);
    expect(isMeaningfulChange(change)).toBe(true);
  });

  it("el rol y el estado no se anotan cuando no se movieron", () => {
    const change = diffUser(base, { ...base, name: "Otro Nombre" });
    expect(change.previousRole).toBeNull();
    expect(change.newRole).toBeNull();
    expect(change.previousActive).toBeNull();
    expect(change.newActive).toBeNull();
  });
});
