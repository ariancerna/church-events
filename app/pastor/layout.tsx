import { AppShell } from "@/components/app-shell";
import { PASTOR_NAV } from "@/lib/nav";
import { requirePageGlobalViewer } from "@/lib/page-guards";
import { ROLE_LABEL } from "@/lib/permissions";

export default async function PastorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePageGlobalViewer();

  return (
    <AppShell
      user={{ name: user.name, role: ROLE_LABEL[user.role] }}
      home="/pastor"
      nav={PASTOR_NAV}
    >
      {children}
    </AppShell>
  );
}
