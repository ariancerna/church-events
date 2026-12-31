import type { Viewport } from "next";

/**
 * El color de la barra del navegador en el celular: el mismo que lo primero que
 * se ve debajo. Repite a mano dos variables de app/globals.css, que aquí no se
 * pueden leer.
 */

/** Las pantallas sin menú, con su portada azul (`--frame`). */
export const FRAME_THEME_COLOR = [
  { media: "(prefers-color-scheme: light)", color: "#2a6199" },
  { media: "(prefers-color-scheme: dark)", color: "#172b44" },
];

/** Los paneles, que no tienen portada de color (`--bg`). */
export const PANEL_VIEWPORT: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0e1a" },
  ],
};
