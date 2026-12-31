import type { Metadata } from "next";
import type { UserLog } from "@prisma/client";

import { Page } from "@/components/page";
import { Pagination } from "@/components/pagination";
import { EmptyState } from "@/components/ui";
import { CHURCH_NAME } from "@/lib/branding";
import { USER_LOG_PAGE_SIZE, getUserLog } from "@/lib/data";
import { formatTime } from "@/lib/format";
import { requirePageUserLogViewer } from "@/lib/page-guards";
import { ROLE_LABEL } from "@/lib/permissions";
import { groupByDay } from "@/lib/timeline";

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
  const hrefOf = (p: number) =>
    p > 1 ? `/admin/usuarios/registro?pagina=${p}` : "/admin/usuarios/registro";

  return (
    <Page
      back={{ href: "/admin/usuarios", label: "Usuarios" }}
      title="Registro de cuentas"
      meta={
        <p className="max-w-xl xl:max-w-none">
          Cada usuario creado, editado o eliminado deja una línea aquí. Nadie puede
          editarla ni borrarla.
        </p>
      }
    >
      {entries.length === 0 ? (
        <EmptyState
          title="Todavía no hay movimientos"
          description="En cuanto alguien cree o modifique un usuario, la línea aparecerá aquí."
        />
      ) : (
        <>
          <div className="space-y-8">
            {groupByDay(entries).map((day) => (
              <section key={day.label}>
                <h2 className="section-title mb-3">{day.label}</h2>
                <ul className="list list-2">
                  {day.entries.map((entry) => (
                    <li key={entry.id} className="p-4 sm:px-5">
                      <LogEntry entry={entry} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <Pagination page={page} lastPage={lastPage} hrefOf={hrefOf} />
        </>
      )}

      <p className="mt-10 max-w-2xl text-sm text-muted">
        Cambiar un rol o una contraseña es lo único en la app que da acceso a todo lo
        demás. Si algún día aparece un administrador que nadie recuerda haber creado,
        aquí se ve quién lo hizo y cuándo. Las líneas se conservan aunque después se
        elimine la cuenta.
      </p>
    </Page>
  );
}

const FIELD_LABEL: Record<string, string> = {
  name: "nombre",
  username: "usuario",
  email: "correo",
};

const ACTION_CHIP = {
  CREATE: "bg-emerald-500/12 text-ok ring-emerald-500/30",
  UPDATE: "bg-surface-2 text-muted ring-line",
  DELETE: "bg-red-500/12 text-bad ring-red-500/30",
} as const;

const ACTION_LABEL = {
  CREATE: "creada",
  UPDATE: "editada",
  DELETE: "eliminada",
} as const;

function LogEntry({ entry }: { entry: UserLog }) {
  const isSelf = entry.actorId !== null && entry.actorId === entry.targetId;

  return (
    <div className="flex items-start gap-4">
      <div className="min-w-0 flex-1">
        <p className="break-words font-semibold">
          {entry.targetName}{" "}
          <span className="font-normal text-muted">({entry.targetUsername})</span>
        </p>

        <ul className="mt-1 space-y-0.5 text-sm">
          {entry.newRole ? (
            <li className="font-semibold text-warn">
              {entry.previousRole && entry.previousRole !== entry.newRole
                ? `Pasó de ${ROLE_LABEL[entry.previousRole]} a ${ROLE_LABEL[entry.newRole]}`
                : `Rol: ${ROLE_LABEL[entry.newRole]}`}
            </li>
          ) : null}
          {entry.newActive !== null ? (
            <li className={`font-semibold ${entry.newActive ? "text-ok" : "text-bad"}`}>
              {entry.newActive ? "Cuenta activada" : "Cuenta desactivada"}
            </li>
          ) : null}
          {entry.passwordChanged ? (
            <li className="font-semibold text-warn">Se le puso una contraseña nueva</li>
          ) : null}
          {entry.changedFields.length > 0 ? (
            <li className="text-muted">
              Cambió: {entry.changedFields.map((f) => FIELD_LABEL[f] ?? f).join(", ")}
            </li>
          ) : null}
        </ul>

        <p className="mt-2 break-words text-[13px] text-muted">
          {isSelf ? "Se lo hizo a sí mismo · " : ""}
          {entry.actorName} ({entry.actorUsername}) · {ROLE_LABEL[entry.actorRole]} ·{" "}
          {formatTime(entry.createdAt)}
        </p>
      </div>
      <span className={`chip shrink-0 ${ACTION_CHIP[entry.action]}`}>
        {ACTION_LABEL[entry.action]}
      </span>
    </div>
  );
}
