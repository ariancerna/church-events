import NextAuth from "next-auth";
import { NextResponse } from "next/server";

import { authConfig } from "@/auth.config";
import { canManage, canViewEverything, dashboardPath } from "@/lib/permissions";

const { auth } = NextAuth(authConfig);

/**
 * Primera barrera de seguridad: bloquea rutas por rol antes de renderizar.
 * NO es la única — cada endpoint y cada página vuelve a validar permisos en el
 * servidor (ver `lib/guards.ts`), porque el middleware solo protege la
 * navegación, no el acceso directo a los datos.
 */
export default auth((req) => {
  const { nextUrl } = req;
  const path = nextUrl.pathname;
  const user = req.auth?.user;

  // --- Visitante sin sesión --------------------------------------------------
  if (!user) {
    if (path === "/login") return NextResponse.next();
    const loginUrl = new URL("/login", nextUrl);
    if (path !== "/") loginUrl.searchParams.set("callbackUrl", path);
    return NextResponse.redirect(loginUrl);
  }

  const home = dashboardPath(user.role);

  // Ya autenticado: la raíz y el login mandan a su panel.
  if (path === "/" || path === "/login") {
    return NextResponse.redirect(new URL(home, nextUrl));
  }

  // --- Rutas por rol ---------------------------------------------------------
  if (path.startsWith("/admin") && !canManage(user.role)) {
    return NextResponse.redirect(new URL(home, nextUrl));
  }
  if (path.startsWith("/pastor") && !canViewEverything(user.role)) {
    return NextResponse.redirect(new URL(home, nextUrl));
  }
  if (path.startsWith("/lider") && user.role !== "LEADER") {
    return NextResponse.redirect(new URL(home, nextUrl));
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/",
    "/login",
    "/perfil",
    "/admin/:path*",
    "/pastor/:path*",
    "/lider/:path*",
  ],
};
