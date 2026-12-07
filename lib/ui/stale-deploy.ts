/**
 * El sistema se actualizo mientras la persona tenia la pantalla abierta.
 *
 * Despues de un deploy, una pestaña vieja sigue llamando a las Server Actions
 * con los ids de la version anterior y Next responde «Server Action "…" was not
 * found on the server». No se perdio nada: recargando, anda. Este modulo
 * reconoce ese error para mostrarlo en lenguaje simple con un boton Recargar
 * (`ActionError`), en vez del texto tecnico en ingles.
 *
 * Puro: lo usan componentes de servidor y de cliente.
 */

export const STALE_DEPLOY_MESSAGE =
  "El sistema se actualizó mientras tenías esta pantalla abierta. Recargá la página y volvé a intentar.";

export function isStaleDeployError(message: string | null | undefined): boolean {
  if (!message) return false;
  if (message.includes("failed-to-find-server-action")) return true;
  return /Server Action\b/i.test(message) && /was not found on the server/i.test(message);
}
