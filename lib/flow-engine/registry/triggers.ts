/**
 * Los tipos de trigger que sabe evaluar el sistema.
 *
 * Antes esto era una cascada de `if` adentro del matcher, con el orden de
 * resolucion escrito a mano. Ahora cada tipo declara su prioridad y el matcher
 * los recorre ordenados: un tipo nuevo elige su lugar sin reescribir la cascada.
 *
 * La prioridad va de mayor a menor. La escala deja huecos a proposito para que
 * un tipo nuevo pueda meterse en el medio sin renumerar todo.
 */

import { QUALIFICATION_CHANGED_EVENT, qualificationEventMatches } from "../qualify-lead";
import { registerTrigger } from "./registry";
import type { TriggerMatchArgs } from "./types";
import { readCrmValues } from "../crm-event-values";

/** Un payload de boton o de respuesta rapida, comparado tal cual. */
function payloadMatches(args: TriggerMatchArgs, incoming: string | undefined): boolean {
  const expected = args.config.payload;
  return typeof expected === "string" && !!incoming && expected === incoming;
}

registerTrigger({
  type: "postback",
  sourceType: "contact",
  label: "Clic en un boton",
  scope: "message",
  priority: 100,
  matches: (args) => payloadMatches(args, args.message.postbackPayload),
});

registerTrigger({
  type: "quick_reply",
  sourceType: "contact",
  label: "Respuesta rapida",
  scope: "message",
  priority: 90,
  matches: (args) => payloadMatches(args, args.message.quickReplyPayload),
});

registerTrigger({
  type: "keyword",
  sourceType: "contact",
  label: "Palabra clave",
  scope: "message",
  priority: 80,
  matches: (args) => {
    // F6: filtro adicional de respuesta a historia. Con storyReply en true, el
    // trigger solo corre para respuestas a historias; un DM comun con la misma
    // palabra no lo dispara. Es un filtro, no un tipo aparte: la palabra clave
    // se compara igual, solo se acota cuando aplica.
    const config = args.config as { storyReply?: boolean; fromAdOnly?: boolean; storyMentionOnly?: boolean };
    if (config.storyReply === true && !args.message.isStoryReply) return false;
    // Extra L (F19): dos filtros mas, del mismo estilo. «Solo si vino de un anuncio» (el mensaje trae el
    // referral del anuncio) y «Solo menciones en historias» (alguien menciono la cuenta en su historia).
    if (config.fromAdOnly === true && !args.message.fromAd) return false;
    if (config.storyMentionOnly === true && !args.message.isStoryMention) return false;
    // Una mencion en una historia casi nunca trae texto: con «Solo menciones» y sin palabras cargadas, la mencion
    // sola alcanza (antes exigia ademas una palabra clave y el filtro practicamente no disparaba nunca).
    if (config.storyMentionOnly === true && !hasKeywords(args.config)) return true;
    return keywordMatches(args);
  },
});

registerTrigger({
  type: "welcome",
  sourceType: "contact",
  label: "Primer mensaje",
  scope: "message",
  priority: 20,
  matches: (args) => args.isFirstMessage,
});

registerTrigger({
  type: "default",
  sourceType: "contact",
  label: "Respuesta por defecto",
  scope: "message",
  priority: 10,
  // Sin `matches`: es el ultimo recurso, matchea siempre que se llegue hasta el.
});

registerTrigger({
  type: "comment_keyword",
  sourceType: "contact",
  label: "Palabra clave en un comentario",
  scope: "comment",
  priority: 80,
  matches: keywordMatches,
});

/**
 * Compara el texto contra la lista de palabras clave del trigger.
 *
 * Acepta las dos formas de config que quedaron dando vueltas: una lista de
 * strings con un matchType general, o una lista de objetos con el suyo propio.
 */
function hasKeywords(config: unknown): boolean {
  const list = (config as { keywords?: Array<string | { value?: string }> } | null)?.keywords;
  return Array.isArray(list) && list.some((kw) => (typeof kw === "string" ? kw : kw?.value)?.trim());
}

/**
 * Normaliza para comparar: minusculas, sin tildes, espacios juntos. «Información» y «informacion» son lo mismo para
 * quien escribe por chat.
 */
export function normalizeKeywordText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Sin signos al principio ni al final: «hola!» o «¿precio?» siguen siendo una coincidencia exacta. */
const trimPunctuation = (text: string) => text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Compara el texto contra la lista de palabras clave del trigger.
 *
 * Acepta las dos formas de config que quedaron dando vueltas: una lista de
 * strings con un matchType general, o una lista de objetos con el suyo propio.
 *
 * Auditoria de automatizaciones: se compara sin tildes ni mayusculas, y «contiene» exige que la palabra EMPIECE en
 * un borde de palabra: «si» ya no encaja en «así», pero «precio» sigue encajando en «precios».
 */
export function keywordMatches(args: TriggerMatchArgs): boolean {
  const config = args.config as {
    keywords?: Array<string | { value: string; matchType?: string }>;
    matchType?: string;
  };
  if (!config.keywords?.length) return false;
  const text = normalizeKeywordText(args.text ?? "");

  for (const kw of config.keywords) {
    const keyword = normalizeKeywordText((typeof kw === "string" ? kw : kw?.value) ?? "");
    if (!keyword) continue;

    const matchType =
      (typeof kw === "object" && kw.matchType) || config.matchType || "contains";

    if (matchType === "exact" && trimPunctuation(text) === trimPunctuation(keyword)) return true;
    if (matchType === "contains" && new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegex(keyword)}`, "u").test(text)) return true;
    if (matchType === "startsWith" && text.startsWith(keyword)) return true;
  }
  return false;
}

// ------------------------------------------------------------
// Triggers que no nacen de un mensaje
// ------------------------------------------------------------
// Estos tres no tienen `matches`: no los evalua el matcher del inbox, los
// dispara un cron o un evento del CRM. Se registran igual para que el editor
// los ofrezca, para que la prioridad valga si alguna vez se cruzan, y para que
// el sistema tenga una sola lista de que tipos existen.

registerTrigger({
  type: "new_contact",
  sourceType: "contact",
  label: "Contacto nuevo",
  scope: "event",
  priority: 60,
  eventTypes: ["contact_created"],
  // La clave es el contacto: dispara una sola vez en su vida, aunque el
  // evento se repita.
  dedupeKeyFor: ({ event }) => `contact:${event.contact_id}`,
});

registerTrigger({
  type: "crm_event",
  sourceType: "contact",
  label: "Evento del CRM",
  scope: "event",
  priority: 50,
  // El comodín: atiende cualquier evento que ningún tipo más específico
  // reclame. `contact_created` lo reclama `new_contact`, así que no llega acá.
  eventTypes: ["*"],
  eventMatches: ({ config, event }) => crmEventMatches(config, event),
});

registerTrigger({
  type: "inactivity",
  sourceType: "contact",
  label: "Inactividad",
  scope: "scheduled",
  priority: 40,
});

// El email entrante (F67). Sin `matches`: lo dispara el receptor de Resend
// despues de guardar el correo, con su propio filtro por asunto
// (lib/email/triggers.ts). El matcher de la bandeja no lo evalua porque un
// correo no pasa por ahi.
registerTrigger({
  type: "email_received",
  sourceType: "contact",
  label: "Email recibido",
  scope: "event",
  priority: 55,
});

/**
 * Decide si un evento del CRM le corresponde a un trigger.
 *
 * La config del trigger dice que evento espera y, opcionalmente, con que valor:
 * "cuando se agrega el tag interesado" es `{ event: "tag_added", value:
 * "interesado" }`. Sin valor, alcanza con que coincida el tipo de evento.
 *
 * Vive aca y no en el cron para que el cron no sepa de reglas: recorre eventos
 * y pregunta.
 */
export function crmEventMatches(
  config: Record<string, unknown>,
  event: { event_type: string; payload: Record<string, unknown> }
): boolean {
  if (config.event !== event.event_type) return false;

  // Uno, varios o ninguno (`values`, o el `value` viejo): sin nada, cualquier valor; con varios, alcanza con uno.
  const expectedList = readCrmValues(config);
  if (expectedList.length === 0) return true;

  // Calificación (00329): "up", "down", "eq:4", "gte:4" o "lt:3" (ver qualify-lead.ts). Un solo valor: ya expresa rangos.
  if (event.event_type === QUALIFICATION_CHANGED_EVENT) return qualificationEventMatches(expectedList[0], event.payload);

  return expectedList.some((expected) => crmValueMatches(expected, event));
}

function crmValueMatches(expected: string, event: { event_type: string; payload: Record<string, unknown> }): boolean {
  // Pipeline (00245): el valor es el rol ("setter": cualquier cambio de ese
  // estado) o rol y estado ("setter:calificado": cuando pasa a ese estado).
  if (event.event_type === "status_changed") {
    const [role, status] = String(expected).toLowerCase().trim().split(":");
    if (sameRole(role) !== sameRole(event.payload.role)) return false;
    return !status || status === String(event.payload.status ?? "").toLowerCase();
  }

  const actual = valueForEvent(event.event_type, event.payload);
  if (actual === undefined) return false;

  // La asignación dice «vendedor» y el pipeline «closer»: son el mismo rol (antes escribir «closer» no coincidía nunca).
  if (event.event_type === "assignment_changed") return sameRole(actual) === sameRole(expected);

  return String(actual).toLowerCase().trim() === String(expected).toLowerCase().trim();
}

/** El rol del que vende se llama «vendedor» en la asignación y «closer» en el pipeline. */
function sameRole(value: unknown): string {
  const role = String(value ?? "").toLowerCase().trim();
  return role === "closer" ? "vendedor" : role;
}

/** Que valor del payload se compara, segun el tipo de evento. */
function valueForEvent(
  eventType: string,
  payload: Record<string, unknown>
): unknown {
  switch (eventType) {
    case "tag_added":
    case "tag_removed":
      return payload.tag_name;
    case "field_changed":
      // Se filtra por que campo cambio, no por su valor: "cuando cambia el
      // presupuesto" es lo que se quiere automatizar, no "cuando el presupuesto
      // vale exactamente 5000".
      return payload.field_slug;
    case "assignment_changed":
      return payload.role;
    case "contact_created":
      // No se usa hoy: `contact_created` lo atiende «Contacto nuevo», que le gana al comodín de este disparador.
      return payload.source;
    case "do_not_contact":
      return payload.reason;
    case "status_changed":
      // (lo resuelve crmEventMatches: rol, o rol:estado)
      return payload.role;
    default:
      return undefined;
  }
}
