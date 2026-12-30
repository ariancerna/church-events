/*
 * Service worker de la app.
 *
 * Existe por dos razones, en este orden:
 *
 *   1. Android solo ofrece "Instalar aplicación" si la web tiene un service
 *      worker con manejador de `fetch`. Sin esto, la PWA no se puede instalar
 *      en Samsung ni en ningún Android. (iPhone no lo exige: allí basta con el
 *      manifiesto y "Añadir a pantalla de inicio".)
 *   2. Que la app abra rápido la segunda vez y no muestre el dinosaurio de
 *      "sin conexión" cuando el celular pierde señal, que en un campamento
 *      pasa todo el rato.
 *
 * REGLA IMPORTANTE: aquí NO se cachea nada que dependa de quién ha iniciado
 * sesión ni ningún dato. Solo archivos estáticos con nombre versionado. Un
 * service worker que guarda páginas o respuestas de la API acaba enseñando
 * datos viejos —o de otra persona— y es muy difícil de diagnosticar.
 */

// Al cambiar este número se descartan todas las cachés anteriores.
const VERSION = "v2";
const STATIC_CACHE = `estaticos-${VERSION}`;
const OFFLINE_URL = "/offline.html";

// Lo mínimo para poder responder algo cuando no hay red.
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      // Entra en vigor sin esperar a que se cierren las pestañas abiertas.
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== STATIC_CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/**
 * Archivos que se pueden guardar sin riesgo: llevan un hash en el nombre, así
 * que un cambio genera una URL distinta y nunca se sirve una versión vieja.
 */
function isImmutableAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/")
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Solo GET. Un POST de pago o de inscripción jamás pasa por aquí.
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Nada de otros dominios ni de la API.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // --- Estáticos versionados: de la caché, y si no están, de la red --------
  if (isImmutableAsset(url)) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ??
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((c) => c.put(request, copy));
            }
            return response;
          }),
      ),
    );
    return;
  }

  // --- Navegación: siempre de la red ---------------------------------------
  // Las páginas dependen de la sesión, así que nunca se guardan. Si no hay
  // conexión se muestra la pantalla de "sin conexión".
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match(OFFLINE_URL)),
    );
  }

  // Todo lo demás (incluidas las fotos) va directo a la red: las respuestas de
  // /api/fotos ya vienen con cabeceras de caché largas y las gestiona el
  // navegador, sin llenar el almacenamiento de la app.
});
