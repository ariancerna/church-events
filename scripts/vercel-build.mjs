/**
 * Lo que corre Vercel en cada despliegue (`npm run vercel-build`).
 *
 * En producción, además de compilar, pone la base al día y crea al primer
 * administrador. Va después de compilar: si el código no compila, la base no se
 * toca. Y si algo falla, Vercel deja en línea la versión anterior.
 *
 * Las versiones de prueba que Vercel crea para cada rama solo compilan: no deben
 * tener las claves de producción ni cambiar su base.
 */
import { execSync } from "node:child_process";

const REQUIRED = [
  "DATABASE_URL",
  "DIRECT_URL",
  "AUTH_SECRET",
  // Sin el bucket, las fotos irían al disco, y en Vercel no hay disco donde guardar.
  "S3_ENDPOINT",
  "S3_REGION",
  "S3_BUCKET",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
];

const run = (command) => execSync(command, { stdio: "inherit" });
const isProduction = process.env.VERCEL_ENV === "production";

if (isProduction) {
  // Solo se dicen los nombres: el registro del despliegue no debe llevar claves.
  const missing = REQUIRED.filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) {
    console.error(`✖ Faltan variables de entorno en Vercel: ${missing.join(", ")}`);
    process.exit(1);
  }
}

run("prisma generate");
run("next build");

if (isProduction) {
  run("prisma migrate deploy");
  // Solo hace falta la primera vez. Después conviene borrar la variable.
  if (process.env.SEED_ADMIN_PASSWORD) run("node prisma/seed.mjs");
}
