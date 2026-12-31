import { AppShell } from "@/components/app-shell";
import { navForRole } from "@/lib/nav";
import { getPageUser } from "@/lib/page-guards";
import { ROLE_LABEL, dashboardPath } from "@/lib/permissions";
import { PANEL_VIEWPORT } from "@/lib/theme-color";

export const viewport = PANEL_VIEWPORT;

/**
 * La primera sección que comparten los tres roles, así que la barra se pide
 * por rol en vez de escribirla aquí (ver `lib/nav.ts`).
 */
export default async function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getPageUser();

  return (
    <AppShell
      user={{ name: user.name, role: ROLE_LABEL[user.role] }}
      home={dashboardPath(user.role)}
      nav={navForRole(user.role)}
    >
      {children}
    </AppShell>
  );
}
