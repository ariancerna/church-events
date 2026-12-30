import type { MetadataRoute } from "next";

import { APP_NAME, APP_TITLE, CHURCH_NAME } from "@/lib/branding";

/**
 * Manifiesto de la PWA: lo que permite "instalar" la app en el celular y que
 * se abra a pantalla completa, sin la barra del navegador, con su icono en la
 * pantalla de inicio.
 *
 * Next lo sirve en /manifest.webmanifest y lo enlaza solo en el <head>.
 * Los textos salen de lib/branding.ts, así que cambiar el nombre de la iglesia
 * ahí también cambia el nombre de la app instalada.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_TITLE,
    // Lo que se lee debajo del icono en la pantalla de inicio. Conviene que sea
    // corto: los launchers de Android cortan alrededor de los 12 caracteres.
    short_name: APP_NAME,
    description: `Inscripciones, pagos y check-in de los eventos de la iglesia ${CHURCH_NAME}`,
    lang: "es",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    // "standalone": se abre como una app, sin barra de direcciones.
    display: "standalone",
    orientation: "portrait",
    // Color del fondo mientras arranca, y de la barra de estado.
    background_color: "#f6f8fb",
    theme_color: "#2a6199",
    categories: ["productivity", "utilities"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        // "maskable": Android recorta el icono a la forma de su launcher
        // (círculo, cuadrado redondeado…). Esta versión trae la corona sobre
        // el azul de la iglesia y con margen, para que nunca se corte.
        src: "/icons/maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
