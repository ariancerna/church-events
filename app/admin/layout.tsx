import { AppShell } from "@/components/app-shell";
import { requirePageManager } from "@/lib/page-guards";
import { ROLE_LABEL } from "@/lib/permissions";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePageManager();

  return (
    <AppShell
      user={{ name: user.name, role: ROLE_LABEL[user.role] }}
      home="/admin"
      nav={[
        { href: "/admin", label: "Eventos", icon: "eventos" },
        { href: "/admin/estadisticas", label: "Estadísticas", icon: "estadisticas" },
        { href: "/admin/usuarios", label: "Usuarios", icon: "usuarios" },
      ]}
    >
      {children}
    </AppShell>
  );
}
