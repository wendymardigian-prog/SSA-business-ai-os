/**
 * «Llevar a otra página» en el navegador: en la misma pestaña, al momento. Si el formulario está insertado
 * en otra web (iframe), cambia la página ENTERA: le pide al `embed.js` de esa página que navegue (`form:navigate`) y,
 * por si el formulario se pegó con un `<iframe>` sin el script, intenta además `window.top`. Si a los 3 segundos no
 * cambió, la pantalla muestra «Ir ahora» (un link con `target="_top"`, que siempre funciona con un clic).
 *
 * No se abre una pestaña nueva: el navegador la bloquea después de un envío (no es un clic directo).
 */

export interface LeaveEnv {
  /** ¿La página está dentro de un iframe? */
  inIframe: boolean;
  /** Avisa a la página que contiene el formulario (el puente del embed). */
  emitNavigate: (url: string) => void;
  /** Navega la página de arriba de todo (puede fallar si es de otro dominio). */
  assignTop: (url: string) => void;
  /** Navega esta página. */
  assignSelf: (url: string) => void;
}

/** Solo http(s). */
export function isLeaveUrl(url: string | undefined | null): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function leaveTo(url: string, env: LeaveEnv): "self" | "top" | "invalid" {
  if (!isLeaveUrl(url)) return "invalid";
  if (!env.inIframe) {
    env.assignSelf(url);
    return "self";
  }
  try {
    env.emitNavigate(url);
  } catch {
    // Sin puente, queda el intento directo.
  }
  try {
    env.assignTop(url);
  } catch {
    // Otro dominio sin permiso: lo hace el script del embed o, si no, «Ir ahora».
  }
  return "top";
}

/** A los cuántos milisegundos aparece «Ir ahora». */
export const GO_NOW_AFTER_MS = 3000;

/** Los textos de la pantalla «Te estamos llevando…». */
export function leavingTexts(input: { target?: "event" | "url"; eventName?: string }): { title: string; body: string } {
  if (input.target === "event") {
    return {
      title: "Te estamos llevando a elegir día y hora…",
      body: input.eventName ? `${input.eventName}. Solo tendrás que elegir la hora.` : "Solo tendrás que elegir la hora.",
    };
  }
  return { title: "Te estamos llevando…", body: "Un momento, se abre la siguiente página." };
}
