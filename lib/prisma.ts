import { PrismaClient } from "@prisma/client";

// En desarrollo Next.js recarga los módulos en cada cambio; sin este singleton
// se abrirían decenas de conexiones a Postgres hasta agotar el pool.
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
