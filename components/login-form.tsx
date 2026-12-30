"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { loginAction, type LoginState } from "@/app/actions/auth";

const initialState: LoginState = { error: null };

export function LoginForm({ callbackUrl }: { callbackUrl: string }) {
  const [state, formAction, pending] = useActionState(loginAction, initialState);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />

      <div>
        <label className="label" htmlFor="identifier">
          Usuario o correo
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
        <label className="label" htmlFor="password">
          Contraseña
        </label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            className="input pr-20"
            placeholder="••••••••"
            autoComplete="current-password"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute inset-y-0 right-0 px-4 text-sm font-semibold text-muted hover:text-fg"
          >
            {showPassword ? "Ocultar" : "Ver"}
          </button>
        </div>
      </div>

      {state.error ? (
        <p
          role="alert"
          className="rounded-xl bg-red-500/10 px-3.5 py-3 text-sm font-medium text-bad"
        >
          {state.error}
        </p>
      ) : null}

      <button type="submit" className="btn-primary min-h-12 w-full text-base" disabled={pending}>
        {pending ? "Entrando…" : "Entrar"}
      </button>

      <p className="text-center">
        <Link
          href="/recuperar"
          className="text-sm font-semibold text-brand hover:underline"
        >
          ¿Olvidaste tu contraseña?
        </Link>
      </p>
    </form>
  );
}
