import { execSync } from "child_process";

import { testDatabaseUrl } from "./test-database";

/** Pone la base de pruebas al día con las mismas migraciones que producción. */
export default function setup() {
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
    stdio: "pipe",
  });
}
