"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pencil, UserPlus } from "lucide-react";

import { api } from "@/lib/api-client";
import { FormError, Modal } from "@/components/modal";
import { ROLE_LABEL } from "@/lib/permissions";

export type EditableUser = {
  id: string;
  name: string;
  username: string;
  email: string | null;
  role: "ADMIN" | "PASTOR" | "LEADER";
  active: boolean;
};

type Props = {
  user?: EditableUser;
  label: string;
  className?: string;
};

export function UserDialog({ user, label, className }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(formData: FormData) {
    setSaving(true);
    setError(null);
    try {
      const password = String(formData.get("password") ?? "");
      const base = {
        name: String(formData.get("name") ?? ""),
        username: String(formData.get("username") ?? ""),
        // Vacío se manda igual: es como se le quita el correo a alguien.
        email: String(formData.get("email") ?? ""),
        role: String(formData.get("role") ?? "LEADER"),
      };

      if (user) {
        await api(`/api/users/${user.id}`, {
          method: "PATCH",
          body: {
            ...base,
            active: formData.get("active") === "on",
            // Vacío = conservar la contraseña actual.
            ...(password ? { password } : {}),
          },
        });
      } else {
        await api("/api/users", { method: "POST", body: { ...base, password } });
      }

      setOpen(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error inesperado.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={className ?? "btn-primary"}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        {user ? (
          <Pencil className="h-4 w-4" aria-hidden="true" />
        ) : (
          <UserPlus className="h-4 w-4" aria-hidden="true" />
        )}
        {label}
      </button>

      {open ? (
        <Modal
          title={user ? "Editar usuario" : "Nuevo usuario"}
          onClose={() => setOpen(false)}
        >
          <form action={onSubmit} className="space-y-4">
            <div>
              <label className="label" htmlFor="user-name">
                Nombre completo
              </label>
              <input
                id="user-name"
                name="name"
                className="input"
                defaultValue={user?.name ?? ""}
                placeholder="María Fernández"
                required
                maxLength={120}
                autoFocus
              />
            </div>

            <div>
              <label className="label" htmlFor="user-username">
                Usuario para entrar
              </label>
              <input
                id="user-username"
                name="username"
                className="input"
                defaultValue={user?.username ?? ""}
                placeholder="maria.fernandez"
                required
                minLength={3}
                maxLength={40}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
              <p className="mt-1.5 text-xs text-muted">
                Sin espacios ni tildes. Se permiten letras, números, punto, guion
                y guion bajo.
              </p>
            </div>

            <div>
              <label className="label" htmlFor="user-email">
                Correo electrónico{" "}
                <span className="font-normal text-muted">(opcional)</span>
              </label>
              <input
                id="user-email"
                name="email"
                type="email"
                className="input"
                defaultValue={user?.email ?? ""}
                placeholder="maria@gmail.com"
                maxLength={160}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
              <p className="mt-1.5 text-xs text-muted">
                Si lo pones, la persona podrá entrar con su usuario o con su
                correo, el que recuerde.
              </p>
            </div>

            <div>
              <label className="label" htmlFor="user-password">
                Contraseña
                {user ? (
                  <span className="font-normal text-muted">
                    {" "}
                    (déjala vacía para no cambiarla)
                  </span>
                ) : null}
              </label>
              <input
                id="user-password"
                name="password"
                type="text"
                className="input"
                placeholder="mínimo 8 caracteres"
                required={!user}
                minLength={user ? 0 : 8}
                maxLength={200}
                autoComplete="new-password"
              />
              <p className="mt-1.5 text-xs text-muted">
                Se guarda cifrada (bcrypt). Anótala y entrégasela a la persona:
                después ya no se puede ver.
              </p>
            </div>

            <div>
              <label className="label" htmlFor="user-role">
                Rol
              </label>
              <select
                id="user-role"
                name="role"
                className="input"
                defaultValue={user?.role ?? "LEADER"}
              >
                <option value="LEADER">{ROLE_LABEL.LEADER} — ve solo su grupo</option>
                <option value="PASTOR">{ROLE_LABEL.PASTOR} — ve todo, solo lectura</option>
                <option value="ADMIN">{ROLE_LABEL.ADMIN} — control total</option>
              </select>
            </div>

            {user ? (
              <label className="flex items-center gap-2.5 text-sm font-medium">
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={user.active}
                  className="h-4 w-4 rounded border-line accent-[var(--brand)]"
                />
                Usuario activo (si lo desactivas no podrá entrar)
              </label>
            ) : null}

            <FormError message={error} />

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setOpen(false)}
              >
                Cancelar
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? "Guardando…" : user ? "Guardar cambios" : "Crear usuario"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
