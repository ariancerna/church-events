"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  ChartColumn,
  LogOut,
  ScrollText,
  UserRound,
  Users,
  UsersRound,
} from "lucide-react";

import { signOutAction } from "@/app/actions/auth";
import { Avatar } from "@/components/avatar";
import { CrownMark } from "@/components/logo";
import { NavigationSkeleton } from "@/components/navigation-skeleton";
import { InstallButton } from "@/components/pwa";
import { ThemeButton } from "@/components/theme-toggle";
import { APP_NAME, CHURCH_NAME } from "@/lib/branding";

/**
 * El icono viaja como texto, no como componente: los layouts son Server
 * Components y no pueden pasar funciones a un Client Component.
 */
export type NavIcon =
  | "eventos"
  | "estadisticas"
  | "usuarios"
  | "grupos"
  | "pagos";

export type NavItem = { href: string; label: string; icon: NavIcon };

const NAV_ICONS = {
  eventos: CalendarDays,
  estadisticas: ChartColumn,
  usuarios: Users,
  grupos: UsersRound,
  pagos: ScrollText,
} as const;

type Props = {
  user: { name: string; role: string };
  home: string;
  nav: NavItem[];
  children: React.ReactNode;
};

/**
 * El menú de los paneles. En el celular es una barra al alcance del pulgar; en
 * la computadora, una columna a la izquierda.
 */
export function AppShell({ user, home, nav, children }: Props) {
  const pathname = usePathname();

  // Recién entrado, la dirección se queda en "/" aunque ya se vea el panel.
  const isActive = (href: string) =>
    href === home
      ? pathname === "/" ||
        pathname === href ||
        // Los eventos y los grupos cuelgan del inicio de cada sección.
        pathname.startsWith(`${href}/eventos/`) ||
        pathname.startsWith(`${href}/grupos/`)
      : pathname.startsWith(href);

  const brand = (
    <Link href={home} className="flex min-w-0 items-center gap-2.5 rounded-lg">
      <CrownMark className="h-8 shrink-0" />
      <span className="min-w-0 leading-tight">
        <span className="block font-display text-[17px] font-bold tracking-tight">
          {APP_NAME}
        </span>
        <span className="block truncate text-xs text-muted lg:text-[11px]">{CHURCH_NAME}</span>
      </span>
    </Link>
  );

  return (
    <div className="flex min-h-dvh flex-col lg:pl-64 print:p-0">
      {/* print:hidden -> al imprimir la hoja de QR no sale la navegación. */}
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-3 sm:px-8 lg:hidden print:hidden">
        {brand}
        <div className="flex shrink-0 items-center gap-2">
          {/* Solo aparece si el dispositivo puede instalarla y aún no lo está. En
              la computadora no va: ahí la ofrece el propio navegador. */}
          <InstallButton />
          <ThemeButton />
        </div>
      </div>

      <aside className="fixed inset-y-0 left-0 z-10 hidden w-64 flex-col gap-8 overflow-y-auto border-r border-line bg-side px-4 pb-4 pt-7 lg:flex print:hidden">
        <div className="px-2">{brand}</div>

        <nav className="flex flex-col gap-1" aria-label="Secciones">
          {nav.map((item) => {
            const Icon = NAV_ICONS[item.icon];
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-2xl px-3.5 text-[15px] font-semibold transition ${
                  active
                    ? "bg-accent/15 text-brand"
                    : "text-muted hover:bg-surface-2 hover:text-fg"
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto space-y-1 border-t border-line pt-4">
          <Link
            href="/perfil"
            aria-current={pathname === "/perfil" ? "page" : undefined}
            className={`flex items-center gap-3 rounded-2xl p-2 transition ${
              pathname === "/perfil" ? "bg-accent/15" : "hover:bg-surface-2"
            }`}
          >
            <Avatar name={user.name} tone="brand" />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-semibold">{user.name}</span>
              <span className="block text-xs text-muted">{user.role} · Mi perfil</span>
            </span>
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              className="flex min-h-11 w-full items-center gap-3 rounded-2xl px-3.5 text-[15px] font-semibold text-muted transition hover:bg-surface-2 hover:text-fg"
            >
              <LogOut className="h-5 w-5" aria-hidden="true" />
              Cerrar sesión
            </button>
          </form>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">{children}</main>
      <NavigationSkeleton />

      <nav
        aria-label="Secciones"
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md justify-between gap-0.5 rounded-[1.75rem] border border-line bg-surface/90 p-1.5 text-fg shadow-[0_12px_40px_-12px_#0a0e1a66] backdrop-blur-lg lg:hidden print:hidden"
      >
        {[...nav, { href: "/perfil", label: "Perfil", icon: null }].map((item) => {
          const Icon = item.icon ? NAV_ICONS[item.icon] : UserRound;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[3.25rem] flex-auto flex-col items-center justify-center gap-1 rounded-[1.375rem] px-1 text-[11px] font-semibold leading-none transition ${
                active ? "bg-primary text-white" : "text-muted hover:text-fg"
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
