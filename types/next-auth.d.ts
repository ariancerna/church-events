import type { Role } from "@prisma/client";
import type { DefaultSession } from "next-auth";

// Añade `id`, `username` y `role` a la sesión que devuelve Auth.js.
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      username: string;
      role: Role;
    } & DefaultSession["user"];
  }

  interface User {
    id?: string;
    username: string;
    role: Role;
  }
}

// Ojo: "next-auth/jwt" solo reexporta desde "@auth/core/jwt", así que la
// interfaz hay que ampliarla en el módulo original o TypeScript la ignora.
declare module "@auth/core/jwt" {
  interface JWT {
    id: string;
    username: string;
    role: Role;
  }
}

export {};
