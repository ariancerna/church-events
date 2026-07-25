import type { NextAuthConfig } from "next-auth";

/**
 * Configuración compartida por el middleware (runtime edge) y por el servidor.
 *
 * IMPORTANTE: este archivo NO puede importar Prisma ni bcrypt, porque el
 * middleware corre en el runtime edge y esas librerías no funcionan ahí.
 * El provider real (con base de datos) se añade en `auth.ts`.
 */
export const authConfig = {
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 7, // 7 días
  },
  providers: [],
  callbacks: {
    // Al iniciar sesión copiamos id/username/rol al token para que el
    // middleware pueda decidir el acceso sin tocar la base de datos.
    jwt({ token, user }) {
      if (user) {
        token.id = user.id as string;
        token.username = user.username;
        token.role = user.role;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.username = token.username;
        session.user.role = token.role;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
