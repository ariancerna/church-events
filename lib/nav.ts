import type { Role } from "@prisma/client";

import type { NavItem } from "@/components/app-shell";
import { canViewPaymentLog } from "@/lib/permissions";

/**
 * Las pestañas de cada sección, en un solo sitio.
 *
 * Vivían sueltas dentro de cada layout, y ahí estaban bien mientras cada rol
 * tuviera su propio prefijo de ruta. La página de perfil es la primera que
 * comparten los tres: al abrirla hay que seguir pintando la barra de quien la
 * abrió, y para eso hace falta poder pedirla por rol.
 */
export function adminNav(role: Role): NavItem[] {
  return [
    { href: "/admin", label: "Eventos", icon: "eventos" },
    { href: "/admin/estadisticas", label: "Estadísticas", icon: "estadisticas" },
    // Solo para el admin: el pastor no ve esta pestaña ni aunque algún día se
    // active PASTOR_CAN_MANAGE (la página lo vuelve a comprobar).
    ...(canViewPaymentLog(role)
      ? [{ href: "/admin/pagos", label: "Pagos", icon: "pagos" as const }]
      : []),
    { href: "/admin/usuarios", label: "Usuarios", icon: "usuarios" },
  ];
}

export const PASTOR_NAV: NavItem[] = [
  { href: "/pastor", label: "Eventos", icon: "eventos" },
  { href: "/pastor/estadisticas", label: "Estadísticas", icon: "estadisticas" },
];

export const LEADER_NAV: NavItem[] = [
  { href: "/lider", label: "Mis grupos", icon: "grupos" },
];

/**
 * La barra que le corresponde a alguien fuera de una sección concreta.
 *
 * Va por rol y no por la ruta actual, igual que `dashboardPath`: si un pastor
 * llegara a tener permisos de gestión, su casa sigue siendo /pastor y esa es
 * la barra que espera ver.
 */
export function navForRole(role: Role): NavItem[] {
  switch (role) {
    case "ADMIN":
      return adminNav(role);
    case "PASTOR":
      return PASTOR_NAV;
    case "LEADER":
      return LEADER_NAV;
  }
}
