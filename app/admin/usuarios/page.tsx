import Link from "next/link";
import { ChevronDown, KeyRound, ShieldAlert } from "lucide-react";

import { Avatar } from "@/components/avatar";
import { DeleteButton } from "@/components/delete-button";
import { DismissResetRequestButton } from "@/components/dismiss-reset-request-button";
import { Page } from "@/components/page";
import { UserDialog, type EditableUser } from "@/components/user-dialog";
import { getPendingPasswordResetRequests, getUsers } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { requirePageManager } from "@/lib/page-guards";
import { ROLE_LABEL, canViewUserLog } from "@/lib/permissions";

type User = Awaited<ReturnType<typeof getUsers>>[number];
type ResetRequest = Awaited<ReturnType<typeof getPendingPasswordResetRequests>>[number];

const ROLES = [
  { role: "ADMIN", title: "Administradores", can: "Crean eventos, grupos y usuarios, y ven todo." },
  { role: "PASTOR", title: "Pastores", can: "Ven todos los eventos, grupos, integrantes y estadísticas, pero no modifican nada." },
  { role: "LEADER", title: "Líderes", can: "Ven solo los grupos que les asignaste, y ahí registran integrantes y pagos." },
] as const;

export default async function UsersPage() {
  const currentUser = await requirePageManager();
  const [users, resetRequests] = await Promise.all([
    getUsers(),
    getPendingPasswordResetRequests(),
  ]);

  return (
    <Page
      title="Usuarios"
      meta="Cada persona entra con su propio usuario y contraseña."
      actions={
        <>
          <UserDialog label="Nuevo usuario" className="btn-primary" />
          {canViewUserLog(currentUser.role) ? (
            <Link href="/admin/usuarios/registro" className="btn-secondary">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              Ver registro
            </Link>
          ) : null}
        </>
      }
    >
      <div className="space-y-10">
        {resetRequests.length > 0 ? (
          <ResetRequests requests={resetRequests} users={users} />
        ) : null}

        {/* Administradores y pastores son pocos: en un monitor ancho van a la par. */}
        <div className="grid grid-cols-1 items-start gap-10 2xl:grid-cols-2">
          {ROLES.map(({ role, title }) => {
            const people = users.filter((user) => user.role === role);
            if (people.length === 0) return null;
            const leaders = role === "LEADER";
            return (
              <section key={role} className={leaders ? "2xl:col-span-2" : undefined}>
                <h2 className="section-title mb-3">
                  {title}{" "}
                  <span className="font-semibold text-muted">({people.length})</span>
                </h2>
                <ul className={`list ${leaders ? "list-2" : ""}`}>
                  {people.map((user) => (
                    <li key={user.id}>
                      <UserRow user={user} isSelf={user.id === currentUser.id} />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>

        <details className="group card">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 font-semibold [&::-webkit-details-marker]:hidden">
            Qué puede hacer cada rol
            <ChevronDown
              className="h-5 w-5 text-muted transition group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <dl className="space-y-3 border-t border-line px-5 py-4 text-sm">
            {ROLES.map(({ role, title, can }) => (
              <div key={role}>
                <dt className="font-semibold">{title}</dt>
                <dd className="text-muted">{can}</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>
    </Page>
  );
}

function toEditable({ id, name, username, email, role, active }: User): EditableUser {
  return { id, name, username, email, role, active };
}

function UserRow({ user, isSelf }: { user: User; isSelf: boolean }) {
  return (
    <div className="flex h-full flex-wrap content-center items-center gap-x-4 gap-y-3 p-4 sm:px-5">
      <div className="flex min-w-0 flex-1 basis-64 items-center gap-3 sm:gap-4">
        <Avatar name={user.name} tone={user.active ? "brand" : "neutral"} />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 break-words font-semibold">{user.name}</span>
            {isSelf ? (
              <span className="chip bg-surface-2 text-muted ring-line">tú</span>
            ) : null}
            {!user.active ? (
              <span className="chip bg-red-500/12 text-bad ring-red-500/30">inactivo</span>
            ) : null}
          </p>
          <p className="mt-0.5 break-words text-sm text-muted">
            {user.username}
            {user.role === "LEADER"
              ? ` · ${user.groupCount} ${user.groupCount === 1 ? "grupo" : "grupos"}`
              : ""}
          </p>
          {user.email ? (
            <p className="break-all text-sm text-muted">{user.email}</p>
          ) : null}
        </div>
      </div>

      <div className="flex gap-2 pl-[3.25rem] sm:pl-0">
        <UserDialog
          user={toEditable(user)}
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
  );
}

function ResetRequests({ requests, users }: { requests: ResetRequest[]; users: User[] }) {
  return (
    <section>
      <h2 className="section-title flex items-center gap-2">
        <KeyRound className="h-5 w-5 text-warn" aria-hidden="true" />
        Olvidaron su contraseña ({requests.length})
      </h2>
      <p className="mb-3 mt-0.5 text-sm text-muted">
        Reconoce a la persona antes de darle acceso. Al ponerle una contraseña nueva, su
        solicitud desaparece sola de esta lista.
      </p>

      <ul className="list border-amber-500/50">
        {requests.map((request) => {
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
              className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 p-4 sm:px-5"
            >
              <div className="min-w-0 flex-1 basis-64">
                <p className="break-words font-semibold">
                  {requestedBy ? requestedBy.name : "No coincide con ningún usuario"}
                </p>
                <p className="mt-0.5 text-sm text-muted">
                  Escribió: <span className="break-all">{request.identifier}</span> ·{" "}
                  {formatDate(request.createdAt)}
                </p>
                {request.note ? (
                  <p className="mt-1.5 whitespace-pre-line break-words text-sm">
                    “{request.note}”
                  </p>
                ) : null}
                {requestedBy && !requestedBy.active ? (
                  <p className="mt-1.5 text-sm font-medium text-bad">
                    Ojo: este usuario está inactivo. Aunque le cambies la contraseña no
                    podrá entrar hasta que lo actives.
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                {account ? (
                  <UserDialog
                    user={toEditable(account)}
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
  );
}
