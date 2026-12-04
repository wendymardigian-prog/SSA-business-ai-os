// @plantilla-quitar(servicios)
/**
 * La fecha de inicio del servicio de un Evento. Puro.
 *
 * Un producto tipo Evento con fecha cargada en la variante SIEMPRE arranca su servicio ese día, se cree como se cree
 * (al cobrarse, a mano o al confirmar uno pendiente). La gemela en la base es `svc_create_service` /
 * `svc_confirm_service` (00547): ahí se decide; acá solo se muestra.
 */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** La fecha del evento si el producto es un Evento con fecha válida; si no, null. */
export function eventStartFor(productType: string | null | undefined, eventDate: string | null | undefined): string | null {
  if (productType !== "evento") return null;
  return typeof eventDate === "string" && ISO_DATE.test(eventDate) ? eventDate : null;
}

export type StartRuleView = { kind: "event_fixed"; date: string } | { kind: "event_missing" } | { kind: "choice" };

/** Cómo se muestra «Fecha de inicio» en la pestaña Servicio de la variante. */
export function startRuleView(productType: string | null | undefined, eventDate: string | null | undefined): StartRuleView {
  const date = eventStartFor(productType, eventDate);
  if (date) return { kind: "event_fixed", date };
  if (productType === "evento") return { kind: "event_missing" };
  return { kind: "choice" };
}

/** «12/12/2026» a partir de «2026-12-12» (una fecha civil: sin zona horaria). */
export function civilDateLabel(date: string): string {
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y}`;
}
