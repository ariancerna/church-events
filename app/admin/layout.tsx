import { AppShell } from "@/components/app-shell";
import { requirePageManager } from "@/lib/page-guards";
import { ROLE_LABEL, canViewPaymentLog } from "@/lib/permissions";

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
        // Solo para el admin: el pastor no ve esta pestaña ni aunque algún día
        // se active PASTOR_CAN_MANAGE (la página lo vuelve a comprobar).
        ...(canViewPaymentLog(user.role)
          ? [{ href: "/admin/pagos", label: "Pagos", icon: "pagos" as const }]
          : []),
        { href: "/admin/usuarios", label: "Usuarios", icon: "usuarios" },
      ]}
    >
      {children}
    </AppShell>
  );
}
