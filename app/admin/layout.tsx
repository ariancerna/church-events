import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/lib/nav";
import { requirePageManager } from "@/lib/page-guards";
import { ROLE_LABEL } from "@/lib/permissions";
import { PANEL_VIEWPORT } from "@/lib/theme-color";

export const viewport = PANEL_VIEWPORT;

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
      nav={adminNav(user.role)}
    >
      {children}
    </AppShell>
  );
}
