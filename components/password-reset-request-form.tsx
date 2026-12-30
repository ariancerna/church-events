"use client";

import Link from "next/link";
import { useActionState } from "react";

import {
  requestPasswordResetAction,
  type ResetRequestState,
} from "@/app/actions/auth";

const initialState: ResetRequestState = { error: null, done: false };

export function PasswordResetRequestForm() {
  const [state, formAction, pending] = useActionState(
    requestPasswordResetAction,
    initialState,
  );

  // El acuse es deliberadamente idéntico exista o no la cuenta: ver el comentario
  // de `requestPasswordResetAction`.
  if (state.done) {
    return (
      <div className="space-y-4">
        <p
          role="status"
          className="rounded-xl bg-emerald-500/12 px-3.5 py-3 text-sm font-medium text-ok"
        >
          Listo, tu solicitud quedó registrada. El administrador te asignará una
          contraseña nueva y te la entregará en persona.
        </p>
        <Link href="/login" className="btn-secondary w-full">
          Volver a entrar
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label className="label" htmlFor="identifier">
          Tu usuario o tu correo
        </label>
        <input
          id="identifier"
          name="identifier"
          type="text"
          className="input"
          placeholder="tu.usuario o tucorreo@gmail.com"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={160}
          required
          autoFocus
        />
      </div>

      <div>
        <label className="label" htmlFor="note">
          ¿Cómo te reconoce el administrador?{" "}
          <span className="font-normal text-muted">(opcional)</span>
        </label>
        <textarea
          id="note"
          name="note"
          className="input min-h-24"
          placeholder="Ej: soy María Fernández, líder del grupo 3. Mi teléfono es 8888-8888."
          maxLength={300}
        />
        <p className="mt-1.5 text-xs text-muted">
          Escríbelo si crees que el administrador no va a saber quién eres solo
          con tu usuario.
        </p>
      </div>

      {state.error ? (
        <p
          role="alert"
          className="rounded-xl bg-red-500/10 px-3.5 py-3 text-sm font-medium text-bad"
        >
          {state.error}
        </p>
      ) : null}

      <button type="submit" className="btn-primary w-full" disabled={pending}>
        {pending ? "Enviando…" : "Enviar solicitud"}
      </button>

      <p className="text-center">
        <Link
          href="/login"
          className="text-sm font-semibold text-brand hover:underline"
        >
          Volver a entrar
        </Link>
      </p>
    </form>
  );
}
