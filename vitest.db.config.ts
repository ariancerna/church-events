import { defineConfig } from "vitest/config";

import base from "./vitest.config";
import { testDatabaseUrl } from "./tests/db/test-database";

/**
 * Pruebas contra un Postgres de verdad: `npm run test:db`.
 *
 * Van aparte de `npm test` porque necesitan una base vacía a su disposición.
 * Se le pasa en TEST_DATABASE_URL, y `testDatabaseUrl` se niega a usar
 * cualquier cosa que no parezca una base de pruebas local.
 */
export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: ["tests/db/**/*.test.ts"],
    exclude: ["node_modules/**"],
    globalSetup: ["tests/db/global-setup.ts"],
    // Todas comparten la misma base: una detrás de otra.
    fileParallelism: false,
    env: { DATABASE_URL: testDatabaseUrl() },
  },
});
