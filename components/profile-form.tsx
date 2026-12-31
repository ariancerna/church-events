"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { api } from "@/lib/api-client";
import { FormError } from "@/components/modal";

type Profile = { name: string; username: string; email: string | null };

export function ProfileForm({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);

  async function onSubmit(formData: FormData) {
    setSaving(true);
    setError(null);
    setSaved(false);

    const newPassword = String(formData.get("newPassword") ?? "");
    const repeatPassword = String(formData.get("repeatPassword") ?? "");

    // La repetición se comprueba aquí y no en el servidor: es un error de
    // tecleo, no una regla del sistema, y avisar sin ir y volver es más amable.
    if (newPassword && newPassword !== repeatPassword) {
      setError("Las dos contraseñas nuevas no coinciden.");
      setSaving(false);
      return;
    }

    try {
      await api("/api/perfil", {
        method: "PATCH",
        body: {
          name: String(formData.get("name") ?? ""),
          username: String(formData.get("username") ?? ""),
          email: String(formData.get("email") ?? ""),
          ...(newPassword
            ? {
                newPassword,
                currentPassword: String(formData.get("currentPassword") ?? ""),
              }
            : {}),
        },
      });

      setSaved(true);
      // Refresca la portada y el menú, que muestran el nombre.
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error inesperado.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      action={onSubmit}
      className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2 xl:[&>:not(section)]:col-span-2"
    >
      <section className="card space-y-4 p-5">
        <h2 className="text-lg font-bold">Mis datos</h2>

        <div>
          <label className="label" htmlFor="profile-name">
            Nombre completo
          </label>
          <input
            id="profile-name"
            name="name"
            className="input"
            defaultValue={profile.name}
            required
            minLength={2}
            maxLength={120}
          />
        </div>

        <div>
          <label className="label" htmlFor="profile-username">
            Usuario para entrar
          </label>
          <input
            id="profile-username"
            name="username"
            className="input"
            defaultValue={profile.username}
            required
            minLength={3}
            maxLength={40}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          <p className="mt-1.5 text-xs text-muted">
            Sin espacios ni tildes. Si lo cambias, la próxima vez entras con el
            nuevo.
          </p>
        </div>

        <div>
          <label className="label" htmlFor="profile-email">
            Correo electrónico{" "}
            <span className="font-normal text-muted">(opcional)</span>
          </label>
          <input
            id="profile-email"
            name="email"
            type="email"
            className="input"
            defaultValue={profile.email ?? ""}
            placeholder="tucorreo@gmail.com"
            maxLength={160}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          <p className="mt-1.5 text-xs text-muted">
            Si lo pones, podrás entrar con tu usuario o con tu correo. Déjalo
            vacío para quitarlo.
          </p>
        </div>
      </section>

      <section className="card space-y-4 p-5">
        <div>
          <h2 className="text-lg font-bold">Cambiar contraseña</h2>
          <p className="mt-0.5 text-sm text-muted">
            Déjalo vacío si no quieres cambiarla.
          </p>
        </div>

        <div>
          <label className="label" htmlFor="profile-current">
            Tu contraseña actual
          </label>
          <input
            id="profile-current"
            name="currentPassword"
            type={showPasswords ? "text" : "password"}
            className="input"
            maxLength={200}
            autoComplete="current-password"
          />
          <p className="mt-1.5 text-xs text-muted">
            Te la pedimos para que nadie que encuentre tu sesión abierta pueda
            quedarse con tu cuenta.
          </p>
        </div>

        <div>
          <label className="label" htmlFor="profile-new">
            Contraseña nueva
          </label>
          <input
            id="profile-new"
            name="newPassword"
            type={showPasswords ? "text" : "password"}
            className="input"
            placeholder="mínimo 8 caracteres"
            minLength={8}
            maxLength={200}
            autoComplete="new-password"
          />
        </div>

        <div>
          <label className="label" htmlFor="profile-repeat">
            Repite la contraseña nueva
          </label>
          <input
            id="profile-repeat"
            name="repeatPassword"
            type={showPasswords ? "text" : "password"}
            className="input"
            minLength={8}
            maxLength={200}
            autoComplete="new-password"
          />
        </div>

        <label className="flex items-center gap-2.5 text-sm font-medium">
          <input
            type="checkbox"
            checked={showPasswords}
            onChange={(e) => setShowPasswords(e.target.checked)}
            className="h-4 w-4 rounded border-line accent-[var(--brand)]"
          />
          Ver las contraseñas
        </label>
      </section>

      <FormError message={error} />

      {saved ? (
        <p
          role="status"
          className="rounded-xl bg-emerald-500/12 px-3.5 py-3 text-sm font-medium text-ok"
        >
          Guardado. Si cambiaste tu usuario o tu contraseña, úsalos la próxima
          vez que entres.
        </p>
      ) : null}

      <button
        type="submit"
        className="btn-primary w-full sm:w-auto sm:justify-self-start"
        disabled={saving}
      >
        {saving ? "Guardando…" : "Guardar cambios"}
      </button>
    </form>
  );
}
