import Link from "next/link";
import { KeyRound, ShieldAlert } from "lucide-react";

import { DeleteButton } from "@/components/delete-button";
import { DismissResetRequestButton } from "@/components/dismiss-reset-request-button";
import { UserDialog } from "@/components/user-dialog";
import { EmptyState, PageHeader } from "@/components/ui";
import { getPendingPasswordResetRequests, getUsers } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { requirePageManager } from "@/lib/page-guards";
import { ROLE_LABEL, canViewUserLog } from "@/lib/permissions";

const ROLE_CHIP = {
  ADMIN: "bg-indigo-500/12 text-indigo-700 ring-indigo-500/30 dark:text-indigo-300",
  PASTOR: "bg-sky-500/12 text-sky-700 ring-sky-500/30 dark:text-sky-300",
  LEADER: "bg-teal-500/12 text-teal-700 ring-teal-500/30 dark:text-teal-300",
} as const;

export default async function UsersPage() {
  const currentUser = await requirePageManager();
  const [users, resetRequests] = await Promise.all([
    getUsers(),
    getPendingPasswordResetRequests(),
  ]);

  return (
    <>
      <PageHeader
        title="Usuarios"
        subtitle="Cada persona entra con su propio usuario y contraseña."
        action={
          <div className="flex flex-wrap gap-2">
            {canViewUserLog(currentUser.role) ? (
              <Link
                href="/admin/usuarios/registro"
                className="btn-secondary btn-sm"
              >
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                Ver registro
              </Link>
            ) : null}
            <UserDialog label="Nuevo usuario" />
          </div>
        }
      />

      {resetRequests.length > 0 ? (
        <section className="card mb-6 border-amber-500/40 p-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <KeyRound className="h-4 w-4 text-amber-600" aria-hidden="true" />
            Olvidaron su contraseña ({resetRequests.length})
          </h2>
          <p className="mt-1 text-sm text-muted">
            Reconoce a la persona antes de darle acceso. Al ponerle una
            contraseña nueva, su solicitud desaparece sola de esta lista.
          </p>

          <ul className="mt-4 space-y-3">
            {resetRequests.map((request) => {
              // El diálogo de edición necesita el usuario entero (rol, correo,
              // estado), y esa lista ya está arriba: sacarlo de ahí evita una
              // segunda consulta por cada solicitud.
              const requestedBy = request.user;
              const account = requestedBy
                ? users.find((u) => u.id === requestedBy.id)
                : undefined;

              return (
                <li
                  key={request.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-lg bg-surface-2 p-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {requestedBy ? (
                        requestedBy.name
                      ) : (
                        <span className="text-muted">
                          No coincide con ningún usuario
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-sm text-muted">
                      Escribió:{" "}
                      <span className="font-mono break-all">
                        {request.identifier}
                      </span>{" "}
                      · {formatDate(request.createdAt)}
                    </p>
                    {request.note ? (
                      <p className="mt-1.5 whitespace-pre-line text-sm">
                        “{request.note}”
                      </p>
                    ) : null}
                    {requestedBy && !requestedBy.active ? (
                      <p className="mt-1.5 text-sm font-medium text-rose-700 dark:text-rose-300">
                        Ojo: este usuario está inactivo. Aunque le cambies la
                        contraseña no podrá entrar hasta que lo actives.
                      </p>
                    ) : null}
                  </div>

                  <div className="flex gap-2">
                    {account ? (
                      <UserDialog
                        user={{
                          id: account.id,
                          name: account.name,
                          username: account.username,
                          email: account.email,
                          role: account.role,
                          active: account.active,
                        }}
                        label="Cambiar contraseña"
                        className="btn-primary btn-sm"
                      />
                    ) : null}
                    <DismissResetRequestButton
                      id={request.id}
                      identifier={request.identifier}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {users.length === 0 ? (
        <EmptyState title="No hay usuarios" />
      ) : (
        <ul className="space-y-3">
          {users.map((user) => {
            const isSelf = user.id === currentUser.id;
            return (
              <li key={user.id} className="card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{user.name}</p>
                      <span className={`chip ${ROLE_CHIP[user.role]}`}>
                        {ROLE_LABEL[user.role]}
                      </span>
                      {isSelf ? (
                        <span className="chip bg-surface-2 text-muted ring-line">
                          tú
                        </span>
                      ) : null}
                      {!user.active ? (
                        <span className="chip bg-rose-500/12 text-rose-700 ring-rose-500/30 dark:text-rose-300">
                          inactivo
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm text-muted">
                      Usuario: <span className="font-mono">{user.username}</span>
                      {user.role === "LEADER"
                        ? ` · ${user.groupCount} grupo(s) asignado(s)`
                        : ""}
                    </p>
                    {user.email ? (
                      <p className="text-sm text-muted">
                        Correo:{" "}
                        <span className="font-mono break-all">{user.email}</span>
                      </p>
                    ) : null}
                  </div>

                  <div className="flex gap-2">
                    <UserDialog
                      user={{
                        id: user.id,
                        name: user.name,
                        username: user.username,
                        email: user.email,
                        role: user.role,
                        active: user.active,
                      }}
                      label="Editar"
                      className="btn-secondary btn-sm"
                    />
                    {!isSelf ? (
                      <DeleteButton
                        url={`/api/users/${user.id}`}
                        title="Eliminar usuario"
                        description={`Se eliminará el usuario de ${user.name}. Los grupos que lideraba NO se borran: quedan sin líder para que asignes a otra persona.`}
                      />
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="card mt-6 p-4 text-sm text-muted">
        <p className="mb-1 font-semibold text-fg">Cómo funcionan los roles</p>
        <ul className="list-inside list-disc space-y-1">
          <li>
            <strong>Administrador:</strong> crea eventos, grupos y usuarios, y ve
            todo.
          </li>
          <li>
            <strong>Pastor:</strong> ve todos los eventos, grupos, integrantes y
            estadísticas, pero no modifica nada.
          </li>
          <li>
            <strong>Líder:</strong> ve únicamente los grupos que le asignaste y
            registra pagos e integrantes de esos grupos.
          </li>
        </ul>
      </div>
    </>
  );
}
