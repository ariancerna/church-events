import { AppShell } from "@/components/app-shell";
import { LEADER_NAV } from "@/lib/nav";
import { requirePageLeader } from "@/lib/page-guards";
import { ROLE_LABEL } from "@/lib/permissions";
import { PANEL_VIEWPORT } from "@/lib/theme-color";

export const viewport = PANEL_VIEWPORT;

export default async function LeaderLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePageLeader();

  return (
    <AppShell
      user={{ name: user.name, role: ROLE_LABEL[user.role] }}
      home="/lider"
      nav={LEADER_NAV}
    >
      {children}
    </AppShell>
  );
}
