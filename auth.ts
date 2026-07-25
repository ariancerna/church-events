import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";

import { authConfig } from "@/auth.config";
import { prisma } from "@/lib/prisma";

const credentialsSchema = z.object({
  username: z.string().min(1).max(60),
  password: z.string().min(1).max(200),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Usuario y contraseña",
      credentials: {
        username: { label: "Usuario", type: "text" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;

        const username = parsed.data.username.trim().toLowerCase();

        const user = await prisma.user.findUnique({ where: { username } });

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
