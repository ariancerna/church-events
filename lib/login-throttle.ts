import { CredentialsSignin } from "next-auth";

import { HttpError } from "@/lib/http";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";

/**
 * Se pasó del límite de intentos de inicio de sesión.
 *
 * Extiende `CredentialsSignin` para que Auth.js lo trate como un intento
 * fallido normal y no como un fallo de configuración. El `code` viaja en la
 * URL, así que es genérico a propósito: no dice si la cuenta existe.
 */
export class LoginThrottledError extends CredentialsSignin {
  code = "demasiados_intentos";

  constructor(readonly userMessage: string) {
    super(userMessage);
  }
}

/**
 * Freno a la fuerza bruta. El login es a la vez la puerta más valiosa y la más
 * cara de atender (bcrypt con 12 rondas), así que conviene cortar antes.
 *
 * Se llama desde `authorize` (ver auth.ts) y no desde el formulario, porque al
 * login se llega por dos caminos: la Server Action de /login y la ruta pública
 * /api/auth/callback/credentials de Auth.js. Los dos pasan por `authorize`;
 * cuando el límite estaba en la acción, bastaba con llamar a la ruta para
 * probar contraseñas sin tope.
 *
 * Se cuentan dos cosas distintas a propósito:
 *
 *  - Por IP + usuario: aporrear una cuenta concreta se frena rápido, y no deja
 *    fuera al resto de la gente que comparte esa IP (en la iglesia todos salen
 *    por el mismo WiFi).
 *  - Por IP a secas, más holgado: evita que se esquive lo anterior probando un
 *    usuario distinto en cada intento.
 *
 * El contador va por lo que la persona escribió, no por la cuenta a la que
 * corresponde: quien conozca el usuario Y el correo de alguien tiene dos cubos
 * en vez de uno. Se acepta porque saber cuál es el cubo real exigiría consultar
 * la base ANTES de limitar, que es justo el trabajo que esto evita; y de todos
 * modos el límite por IP sigue cortando el intento en seco.
 */
export function throttleLogin(headers: Headers, identifier: string) {
  const ip = clientIp(headers);

  try {
    enforceRateLimit(`login:${ip}:${identifier}`, {
      limit: 8,
      windowMs: 5 * 60_000,
      message: "Demasiados intentos con este usuario. Espera unos minutos.",
    });
    enforceRateLimit(`login:${ip}`, {
      limit: 40,
      windowMs: 5 * 60_000,
      message: "Demasiados intentos desde esta conexión. Espera unos minutos.",
    });
  } catch (error) {
    if (error instanceof HttpError) throw new LoginThrottledError(error.message);
    throw error;
  }
}
