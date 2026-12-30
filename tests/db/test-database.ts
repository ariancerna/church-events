/**
 * La base de datos que pueden usar las pruebas.
 *
 * Estas pruebas crean y BORRAN eventos, grupos y pagos. Para que nadie las
 * lance sin querer contra la base real, solo se aceptan bases locales cuyo
 * nombre termine en `_test`. A propósito no se lee DATABASE_URL.
 */
export function testDatabaseUrl(): string {
  const raw = process.env.TEST_DATABASE_URL;
  if (!raw) {
    throw new Error(
      "Falta TEST_DATABASE_URL, por ejemplo postgresql://postgres@127.0.0.1:5432/iglesia_test",
    );
  }

  const url = new URL(raw);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!local || !url.pathname.endsWith("_test")) {
    throw new Error(
      "TEST_DATABASE_URL tiene que ser una base local cuyo nombre termine en _test: estas pruebas borran datos.",
    );
  }
  return raw;
}
