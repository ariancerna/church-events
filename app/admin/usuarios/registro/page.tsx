import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ShieldAlert } from "lucide-react";
import type { UserLog } from "@prisma/client";

import { EmptyState, PageHeader } from "@/components/ui";
import { CHURCH_NAME } from "@/lib/branding";
import { USER_LOG_PAGE_SIZE, getUserLog } from "@/lib/data";
import { requirePageUserLogViewer } from "@/lib/page-guards";
import { ROLE_LABEL } from "@/lib/permissions";

export const metadata: Metadata = { title: `Registro de cuentas · ${CHURCH_NAME}` };

type Props = { searchParams: Promise<{ pagina?: string }> };

/**
 * Quién tocó qué cuenta. Solo el administrador llega aquí: el guard de la
 * página lo comprueba aparte del middleware.
 */
export default async function UserLogPage({ searchParams }: Props) {
  await requirePageUserLogViewer();

  const { pagina } = await searchParams;
  const page = Number(pagina) > 0 ? Number(pagina) : 1;
  const { entries, total } = await getUserLog({ page });

  const lastPage = Math.max(1, Math.ceil(total / USER_LOG_PAGE_SIZE));
  const linkTo = (p: number) =>
    p > 1 ? `/admin/usuarios/registro?pagina=${p}` : "/admin/usuarios/registro";

  return (
    <>
      <PageHeader
        title="Registro de cuentas"
        subtitle="Cada vez que se crea, edita o elimina un usuario queda una línea aquí. Nadie puede editarla ni borrarla."
        action={
          <Link href="/admin/usuarios" className="btn-secondary btn-sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver a Usuarios
          </Link>
        }
      />

      {entries.length === 0 ? (
        <EmptyState
          title="Todavía no hay movimientos"
          description="En cuanto alguien cree o modifique un usuario, la línea aparecerá aquí."
        />
      ) : (
        <>
          <p className="mb-3 text-sm text-muted">
            {total} movimiento{total === 1 ? "" : "s"} · página {page} de{" "}
            {lastPage}
          </p>

          <ul className="space-y-3">
            {entries.map((entry) => (
              <li key={entry.id} className="card p-4">
                <LogEntry entry={entry} />
              </li>
            ))}
          </ul>

          {lastPage > 1 ? (
            <nav
              className="mt-6 flex items-center justify-between gap-3"
              aria-label="Paginación"
            >
              {page > 1 ? (
                <Link href={linkTo(page - 1)} className="btn-secondary btn-sm">
                  ← Más recientes
                </Link>
              ) : (
                <span />
              )}
              {page < lastPage ? (
                <Link href={linkTo(page + 1)} className="btn-secondary btn-sm">
                  Más antiguos →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </>
      )}

      <div className="card mt-6 flex gap-3 p-4 text-sm text-muted">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="mb-1 font-semibold text-fg">Para qué sirve</p>
          <p>
            Cambiar un rol o una contraseña es lo único en la app que da acceso a
            todo lo demás. Si algún día aparece un administrador que nadie
            recuerda haber creado, aquí se ve quién lo hizo y cuándo. Las líneas
            se conservan aunque después se elimine la cuenta.
          </p>
        </div>
      </div>
    </>
  );
}

const FIELD_LABEL: Record<string, string> = {
  name: "nombre",
  username: "usuario",
  email: "correo",
};

const ACTION_CHIP = {
  CREATE: "bg-emerald-500/12 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300",
  UPDATE: "bg-surface-2 text-muted ring-line",
  DELETE: "bg-rose-500/12 text-rose-700 ring-rose-500/30 dark:text-rose-300",
} as const;

const ACTION_LABEL = {
  CREATE: "cuenta creada",
  UPDATE: "cuenta editada",
  DELETE: "cuenta eliminada",
} as const;

function LogEntry({ entry }: { entry: UserLog }) {
  const when = new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(entry.createdAt));

  const isSelf = entry.actorId !== null && entry.actorId === entry.targetId;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">{entry.targetName}</p>
          <p className="text-sm text-muted">
            <span className="font-mono text-xs">{entry.targetUsername}</span>
          </p>
        </div>
        <span className={`chip ${ACTION_CHIP[entry.action]}`}>
          {ACTION_LABEL[entry.action]}
        </span>
      </div>

      <ul className="space-y-1 text-sm">
        {entry.newRole ? (
          <li className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-amber-700 dark:text-amber-400">
              Rol:
            </span>
            {entry.previousRole ? (
              <>
                <span className="text-muted">
                  {ROLE_LABEL[entry.previousRole]}
                </span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-muted"
                  aria-hidden="true"
                />
              </>
            ) : null}
            <span className="font-semibold">{ROLE_LABEL[entry.newRole]}</span>
          </li>
        ) : null}

        {entry.newActive !== null ? (
          <li>
            <span className="font-semibold">Estado: </span>
            <span
              className={
                entry.newActive
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-rose-700 dark:text-rose-400"
              }
            >
              {entry.newActive ? "activado" : "desactivado"}
            </span>
          </li>
        ) : null}

        {entry.passwordChanged ? (
          <li className="font-semibold text-amber-700 dark:text-amber-400">
            Se le puso una contraseña nueva
          </li>
        ) : null}

        {entry.changedFields.length > 0 ? (
          <li className="text-muted">
            Cambió:{" "}
            {entry.changedFields.map((f) => FIELD_LABEL[f] ?? f).join(", ")}
          </li>
        ) : null}
      </ul>

      <p className="text-sm text-muted">
        {isSelf ? (
          <span className="font-medium">Se lo hizo a sí mismo · </span>
        ) : null}
        {entry.actorName}{" "}
        <span className="font-mono text-xs">({entry.actorUsername})</span> ·{" "}
        {ROLE_LABEL[entry.actorRole]} · {when}
      </p>
    </div>
  );
}
