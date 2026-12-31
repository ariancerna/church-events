/**
 * Crea el primer usuario administrador.
 *
 *   npm run db:seed
 *
 * En Vercel lo corre el despliegue mientras exista SEED_ADMIN_PASSWORD (ver
 * scripts/vercel-build.mjs).
 *
 * Es idempotente: si el usuario ya existe solo actualiza su nombre y su rol,
 * nunca pisa la contraseña (así puedes correrlo en cada despliegue sin miedo).
 * Escrito en JavaScript puro a propósito, para que corra con `node` tal cual,
 * sin necesitar TypeScript.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const name = process.env.SEED_ADMIN_NAME?.trim() || "Administrador";
  const username = process.env.SEED_ADMIN_USERNAME?.trim().toLowerCase() || "admin";
  // Opcional: si se pone, el admin también podrá entrar con su correo.
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase() || null;
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!password || password.length < 8) {
    throw new Error(
      "Falta SEED_ADMIN_PASSWORD o es muy corta (mínimo 8 caracteres).",
    );
  }

  const existing = await prisma.user.findUnique({ where: { username } });

  if (existing) {
    await prisma.user.update({
      where: { username },
      // El correo solo se pone si se pidió uno: correr el seed sin la variable
      // no debe borrarle el correo que ya tuviera.
      data: { name, role: "ADMIN", active: true, ...(email && { email }) },
    });
    console.log(`✔ El usuario "${username}" ya existía. Contraseña sin cambios.`);
    return;
  }

  await prisma.user.create({
    data: {
      name,
      username,
      email,
      password: await bcrypt.hash(password, 12),
      role: "ADMIN",
    },
  });

  console.log(`✔ Administrador creado.`);
  console.log(`  Usuario:    ${username}`);
  if (email) console.log(`  Correo:     ${email}`);
  console.log(`  Contraseña: la que pusiste en SEED_ADMIN_PASSWORD`);
  console.log(`  Cámbiala desde la app apenas entres.`);
}

main()
  .catch((error) => {
    console.error("✖ Error al crear el administrador:", error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
