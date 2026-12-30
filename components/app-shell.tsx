"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  ChartColumn,
  LogOut,
  Menu,
  ScrollText,
  UserCircle,
  Users,
  UsersRound,
  X,
} from "lucide-react";

import { CrownMark } from "@/components/logo";
import { NavigationSkeleton } from "@/components/navigation-skeleton";
import { InstallButton } from "@/components/pwa";
import { ThemeToggle } from "@/components/theme-toggle";
import { signOutAction } from "@/app/actions/auth";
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

export function AppShell({ user, home, nav, children }: Props) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  // Al navegar, cerramos el menú desplegable del celular.
  useEffect(() => setMenuOpen(false), [pathname]);

  // Recién entrado, la dirección se queda en "/" aunque ya se vea el panel.
  const isActive = (href: string) =>
    href === home
      ? pathname === href || pathname === "/"
      : pathname.startsWith(href);

  return (
    <div className="min-h-dvh">
      {/* print:hidden -> al imprimir la hoja de QR no sale la navegación. */}
      <header className="sticky top-0 z-40 border-b border-line bg-surface/85 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <Link href={home} className="flex items-center gap-2">
            <CrownMark className="h-7 shrink-0" />
            {/* En celular solo se ve la corona, pero el enlace conserva su nombre. */}
            <span className="sr-only leading-tight sm:not-sr-only sm:flex sm:flex-col">
              <span className="text-sm font-bold">{APP_NAME}</span>
              <span className="text-[11px] text-muted">{CHURCH_NAME}</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {nav.map((item) => {
              const Icon = NAV_ICONS[item.icon];
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold transition ${
                    isActive(item.href)
                      ? "bg-surface-2 text-fg"
                      : "text-muted hover:bg-surface-2 hover:text-fg"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            {/* Solo aparece si el dispositivo puede instalarla y aún no lo está. */}
            <InstallButton />
            <ThemeToggle />

            <div className="hidden items-center gap-2 md:flex">
              <Link
                href="/perfil"
                title="Mi perfil"
                className={`flex items-center gap-2 rounded-full py-1.5 pl-2 pr-3.5 transition ${
                  pathname === "/perfil"
                    ? "bg-surface-2 text-fg"
                    : "hover:bg-surface-2"
                }`}
              >
                <UserCircle className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span className="text-left leading-tight">
                  <span className="block text-sm font-semibold">{user.name}</span>
                  <span className="block text-xs text-muted">{user.role}</span>
                </span>
              </Link>
              <SignOutButton />
            </div>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-line text-fg md:hidden"
            >
              {menuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {menuOpen ? (
          <div className="border-t border-line bg-surface px-4 py-3 md:hidden">
            <nav className="flex flex-col gap-1">
              {nav.map((item) => {
                const Icon = NAV_ICONS[item.icon];
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${
                      isActive(item.href)
                        ? "bg-surface-2 text-fg"
                        : "text-fg hover:bg-surface-2"
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
              <Link
                href="/perfil"
                className={`-ml-3 flex min-w-0 items-center gap-3 rounded-xl px-3 py-2 transition ${
                  pathname === "/perfil"
                    ? "bg-surface-2 text-fg"
                    : "hover:bg-surface-2"
                }`}
              >
                <UserCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-sm font-semibold">
                    {user.name}
                  </span>
                  <span className="block text-xs text-muted">
                    {user.role} · Mi perfil
                  </span>
                </span>
              </Link>
              <SignOutButton withLabel />
            </div>
          </div>
        ) : null}
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-8">{children}</main>
      <NavigationSkeleton />
    </div>
  );
}

function SignOutButton({ withLabel = false }: { withLabel?: boolean }) {
  return (
    <form action={signOutAction}>
      <button
        type="submit"
        title="Cerrar sesión"
        aria-label={withLabel ? undefined : "Cerrar sesión"}
        className={
          withLabel
            ? "btn-secondary btn-sm"
            : "flex h-9 w-9 items-center justify-center rounded-full border border-line text-muted transition hover:text-fg"
        }
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        {withLabel ? "Cerrar sesión" : null}
      </button>
    </form>
  );
}
