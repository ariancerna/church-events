import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";

import { authConfig } from "@/auth.config";
import { throttleLogin } from "@/lib/login-throttle";
import { prisma } from "@/lib/prisma";

const credentialsSchema = z.object({
  // "identifier" y no "username" porque acepta las dos cosas: el nombre de
  // usuario o el correo. El máximo es el del correo, que es el más largo.
  identifier: z.string().min(1).max(160),
  password: z.string().min(1).max(200),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Usuario y contraseña",
      credentials: {
        identifier: { label: "Usuario o correo", type: "text" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(raw, request) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;

        const identifier = parsed.data.identifier.trim().toLowerCase();

        // Antes de buscar la cuenta y de bcrypt. Tiene que ir aquí y no en el
        // formulario: es el único punto por el que pasan los dos caminos de
        // entrada (ver lib/login-throttle.ts).
        await throttleLogin(request.headers, identifier);

        // Se entra con el usuario o con el correo, y el "@" decide dónde
        // buscar. No hay ambigüedad posible: los nombres de usuario tienen
        // prohibida la arroba (ver `username` en lib/validation.ts), así que un
        // correo nunca puede colisionar con el usuario de otra persona.
        const user = identifier.includes("@")
          ? await prisma.user.findUnique({ where: { email: identifier } })
          : await prisma.user.findUnique({ where: { username: identifier } });

        // Comparamos siempre contra un hash aunque el usuario no exista, para
        // que el tiempo de respuesta no revele qué usuarios están registrados.
        const hash =
          user?.password ??
          "$2a$12$abcdefghijklmnopqrstuv0123456789012345678901234567890a";
        const passwordOk = await bcrypt.compare(parsed.data.password, hash);

        if (!user || !user.active || !passwordOk) return null;

        return {
          id: user.id,
          name: user.name,
          username: user.username,
          role: user.role,
        };
      },
    }),
  ],
});
