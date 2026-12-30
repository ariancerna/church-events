/**
 * ---------------------------------------------------------------------------
 * Identidad de la iglesia: nombre, lema y nombre de la app.
 * Se usa en el login, la cabecera, las páginas públicas y el título de la
 * pestaña del navegador.
 *
 * Si hay que corregir algo del nombre, se cambia SOLO aquí.
 * La corona está en public/corona-jfv.webp; los iconos de la app instalada, en
 * public/icons y app/apple-icon.png.
 * ---------------------------------------------------------------------------
 */
export const CHURCH_NAME = "Jesucristo Fuente de Vida";

/** Lema que acompaña al nombre en el logo. */
export const CHURCH_TAGLINE = "Para todas las Generaciones";

/** Nombre completo, tal como aparece en el logo. Se usa como texto alternativo. */
export const CHURCH_FULL_NAME = `Iglesia Cristiana ${CHURCH_NAME} — ${CHURCH_TAGLINE}`;

/** Nombre corto de la app (lo que se ve en la cabecera junto a la corona). */
export const APP_NAME = "Inscripciones";

/** Título de la pestaña del navegador. */
export const APP_TITLE = `${APP_NAME} · ${CHURCH_NAME}`;
