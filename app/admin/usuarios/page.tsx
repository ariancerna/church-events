import { DeleteButton } from "@/components/delete-button";
import { UserDialog } from "@/components/user-dialog";
import { EmptyState, PageHeader } from "@/components/ui";
import { getUsers } from "@/lib/data";
import { requirePageManager } from "@/lib/page-guards";
import { ROLE_LABEL } from "@/lib/permissions";

const ROLE_CHIP = {
  ADMIN: "bg-indigo-500/12 text-indigo-700 ring-indigo-500/30 dark:text-indigo-300",
  PASTOR: "bg-sky-500/12 text-sky-700 ring-sky-500/30 dark:text-sky-300",
  LEADER: "bg-teal-500/12 text-teal-700 ring-teal-500/30 dark:text-teal-300",
} as const;

export default async function UsersPage() {
  const currentUser = await requirePageManager();
  const users = await getUsers();

  return (
    <>
      <PageHeader
        title="Usuarios"
        subtitle="Cada persona entra con su propio usuario y contraseña."
        action={<UserDialog label="Nuevo usuario" />}
      />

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
                  </div>

                  <div className="flex gap-2">
                    <UserDialog
                      user={{
                        id: user.id,
                        name: user.name,
                        username: user.username,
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
