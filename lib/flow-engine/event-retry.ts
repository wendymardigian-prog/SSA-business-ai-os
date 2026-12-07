/**
 * Un fallo pasajero (la base no contesto al leer los disparadores o lo que un disparador necesita para decidir): el
 * evento NO se marca procesado y lo vuelve a tomar la corrida siguiente. Sin esto, un error de lectura se leia como
 * "no hay disparadores" y el evento se cerraba sin correr ningun flujo.
 *
 * Vive aparte de `automation-events.ts` para que un disparador del registro lo pueda lanzar sin importar el cron.
 */
export class AutomationEventRetryableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AutomationEventRetryableError";
  }
}
