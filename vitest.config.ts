import { defineConfig } from "vitest/config";
import path from "path";

/**
 * Las pruebas corren en Node, sin navegador ni base de datos: comprueban la
 * lógica pura (permisos, validación, duplicados, rutas de archivos) y los
 * guards con Prisma y la sesión simulados. Así `npm test` funciona en
 * cualquier máquina y en cualquier momento, sin levantar nada.
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Las que necesitan un Postgres van aparte: `npm run test:db`.
    exclude: ["tests/db/**", "node_modules/**"],
    // next-auth importa "next/server" sin extensión y Node no lo resuelve por su
    // cuenta. Pasándolo por Vite sí, y así el login se prueba con el Auth.js real.
    server: { deps: { inline: ["next-auth"] } },
  },
  resolve: {
    alias: {
      // Mismo alias "@/..." que usa la app (ver tsconfig.json).
      "@": path.resolve(__dirname, "."),
      // `server-only` solo sabe funcionar dentro del empaquetador de Next.
      "server-only": path.resolve(__dirname, "tests/stubs/server-only.ts"),
    },
  },
});
