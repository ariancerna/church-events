import { randomBytes } from "crypto";

/**
 * Token largo y aleatorio para los links públicos (galería, encuesta, evento)
 * y para el QR de cada integrante.
 *
 * Se usa `randomBytes` (aleatoriedad criptográfica) en vez de un id secuencial
 * o un cuid: estos códigos son la única barrera de acceso de las páginas
 * públicas, así que no deben poder adivinarse ni enumerarse.
 * 24 bytes -> 32 caracteres seguros para URL.
 */
export function newToken(bytes = 24): string {
  return randomBytes(bytes).toString("base64url");
}
