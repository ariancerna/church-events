/**
 * El paquete `server-only` existe para que Next falle en la compilación si un
 * Client Component importa por error un módulo de servidor. Fuera de Next
 * (aquí, en las pruebas) lanza siempre, así que se sustituye por esto.
 * Ver el alias en `vitest.config.ts`.
 */
export {};
