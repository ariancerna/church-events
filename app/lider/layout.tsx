import { AppShell } from "@/components/app-shell";
import { requirePageLeader } from "@/lib/page-guards";
import { ROLE_LABEL } from "@/lib/permissions";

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
      nav={[{ href: "/lider", label: "Mis grupos", icon: "grupos" }]}
    >
      {children}
    </AppShell>
  );
}
