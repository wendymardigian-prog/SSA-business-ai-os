/**
 * El aviso de una respuesta nueva (F18). PURO: decide a quién y qué texto; quien
 * lo escribe es `createNotification`, que nunca lanza.
 *
 * Sin personas elegidas, el aviso va a Owner y Admin (`recipientId` vacío, como
 * el resto de los avisos del sistema). Con personas elegidas, uno por cada una.
 * El texto no lleva respuestas, emails ni teléfonos: la campana no es un lugar
 * para datos personales.
 */

export interface NotifySettings {
  notifyEnabled: boolean;
  notifyUserIds: string[];
}

/** `null` = Owner y Admin. Lista vacía = no avisar. */
export function notifyRecipients(settings: NotifySettings): Array<string | null> {
  if (!settings.notifyEnabled) return [];
  const ids = [...new Set(settings.notifyUserIds.filter((id) => typeof id === "string" && id !== ""))];
  return ids.length > 0 ? ids : [null];
}

/**
 * «No avisarme más de este formulario» desde Notificaciones: saca a `me` de los avisos de ESE formulario sin cambiar
 * a quién más le llegan.
 * - Si `me` está en la lista, sale de ella. Si la lista queda vacía, el aviso se apaga (vacía significaría «todos los
 *   Owner y Admin», que es justo lo contrario de lo pedido).
 * - Si la lista estaba vacía (le llegaba a todos los Owner y Admin), pasa a ser esos Owner y Admin menos `me`; sin
 *   nadie más, se apaga.
 * - Si `me` no recibía este aviso, nada cambia.
 */
export function muteMeFromFormNotify(input: { notifyEnabled: boolean; notifyUserIds: string[]; me: string; adminIds: string[] }): NotifySettings & { changed: boolean } {
  const current = [...new Set(input.notifyUserIds.filter((id) => typeof id === "string" && id !== ""))];
  if (!input.notifyEnabled) return { notifyEnabled: false, notifyUserIds: current, changed: false };
  if (current.length > 0) {
    if (!current.includes(input.me)) return { notifyEnabled: true, notifyUserIds: current, changed: false };
    const rest = current.filter((id) => id !== input.me);
    return rest.length > 0 ? { notifyEnabled: true, notifyUserIds: rest, changed: true } : { notifyEnabled: false, notifyUserIds: [], changed: true };
  }
  const others = [...new Set(input.adminIds)].filter((id) => id && id !== input.me);
  return others.length > 0 ? { notifyEnabled: true, notifyUserIds: others, changed: true } : { notifyEnabled: false, notifyUserIds: [], changed: true };
}

export type ContactOutcome = "created" | "linked" | "none";

export function contactOutcome(input: { contactId: string | null; contactCreated: boolean }): ContactOutcome {
  if (!input.contactId) return "none";
  return input.contactCreated ? "created" : "linked";
}

const OUTCOME_TEXT: Record<ContactOutcome, string> = {
  created: "Se creó un contacto nuevo con esta respuesta.",
  linked: "Se vinculó con un contacto que ya existía.",
  none: "No dejó email ni teléfono, así que no se creó ningún contacto.",
};

export function notificationContent(input: { formName: string; type: "custom" | "survey" | "contract"; outcome: ContactOutcome }): { title: string; body: string } {
  const name = input.formName.trim() || "Formulario";
  const title = input.type === "survey" ? `Nueva respuesta a la encuesta «${name}»` : `Nueva respuesta en «${name}»`;
  return { title, body: OUTCOME_TEXT[input.outcome] };
}
