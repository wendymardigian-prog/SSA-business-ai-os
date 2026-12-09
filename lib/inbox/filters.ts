/**
 * Filtros de la bandeja (F16).
 *
 * Todo lo que se puede decidir sin ir a la base vive aca: que valores son
 * validos, cuantos filtros hay activos, y si una conversacion que llego por
 * realtime todavia entra en lo que se esta mirando.
 *
 * Ese ultimo punto es el que justifica el archivo. Hasta ahora la lista
 * agregaba cualquier conversacion nueva del workspace sin mirar el filtro de
 * estado, y nunca sacaba una que dejara de cumplirlo. Con filtros de verdad
 * eso se vuelve visible: aparecerian conversaciones que el filtro excluye.
 */

import type { ConversationStatus } from "@/lib/types/database";
import type { DatePreset } from "@/lib/dates";
import { matchesAwaitingFilter, type AwaitingFilter } from "@/lib/inbox/awaiting";

/** "all" no es un estado de la base: es "no filtres por estado". */
export const INBOX_STATUS_VALUES = ["all", "open", "closed", "snoozed"] as const;
export type InboxStatus = (typeof INBOX_STATUS_VALUES)[number];

/**
 * La bandeja arranca en "abiertas" porque es la pregunta de todos los dias
 * ("que me falta contestar"). Era el default de antes y se conserva.
 */
export const DEFAULT_INBOX_STATUS: InboxStatus = "open";

export const INBOX_STATUS_LABELS: Record<InboxStatus, string> = {
  all: "Todas",
  open: "Abiertas",
  closed: "Cerradas",
  snoozed: "Pospuestas",
};

/**
 * Valores especiales del filtro de asignacion. Los demas son ids de miembros
 * del equipo.
 */
export const ASSIGNMENT_ANY = "";
export const ASSIGNMENT_UNASSIGNED = "sin-asignar";
export const ASSIGNMENT_AI = "agente-ia";
/** Las que me tocan: el chat a mi cargo, o soy setter o vendedor del contacto. */
export const ASSIGNMENT_MINE = "mias";

/**
 * Que muestra la lista: chats, grupos de WhatsApp o los dos (sin valor). `?tipo=` en la URL. Un grupo no es una
 * conversacion con un lead (00280): vive en otras tablas y la lista los junta (`lib/inbox/unified-list.ts`).
 */
export const INBOX_LIST_TYPES = ["chats", "grupos"] as const;
export type InboxListType = (typeof INBOX_LIST_TYPES)[number];
export const INBOX_LIST_TYPE_LABELS: Record<InboxListType, string> = {
  chats: "Solo chats",
  grupos: "Solo grupos",
};
export const LIST_TYPE_PARAM = "tipo";
/** El parametro viejo (`?vista=grupos`): un favorito sigue abriendo solo los grupos. */
export const LEGACY_VIEW_PARAM = "vista";

export function parseListType(tipo: string, vistaVieja = ""): InboxListType | "" {
  if ((INBOX_LIST_TYPES as readonly string[]).includes(tipo)) return tipo as InboxListType;
  return vistaVieja === "grupos" ? "grupos" : "";
}

/** `?comunidad=<jid>` (00344): solo los grupos de esa comunidad de WhatsApp. */
export const COMMUNITY_PARAM = "comunidad";

/** El JID de una comunidad que vino en la URL, o "" si no es uno valido (no llega a la consulta). */
export function parseCommunityParam(value: string): string {
  const trimmed = (value ?? "").trim();
  return /^\d{6,}(-\d+)?@g\.us$/.test(trimmed) ? trimmed : "";
}

/** La lista muestra solo grupos: se pidio «Solo grupos» o una comunidad (una comunidad no tiene chats). */
export function showsOnlyGroups(filters: Pick<InboxFilters, "listType" | "communityJid">): boolean {
  return filters.listType === "grupos" || !!filters.communityJid;
}

export interface InboxFilters {
  search: string;
  status: InboxStatus;
  /** Chats, grupos o los dos. Opcional: los links viejos no lo traen. */
  listType?: InboxListType | "";
  /** Solo los grupos de una comunidad de WhatsApp (su JID). Con este filtro no entran chats. */
  communityJid?: string;
  /** Plataformas de los canales activos, ej ["instagram", "whatsapp"]. */
  platforms: string[];
  /**
   * Ids de CUENTAS (filas de `channels`): "solo la cuenta @marca_academia". Es lo que elige el menu de Canal; las
   * plataformas de arriba siguen existiendo para los links viejos (`?canal=instagram`). Si hay de las dos, se
   * piden las dos (la conversacion tiene que cumplir ambas).
   */
  channelIds: string[];
  /** Ids de tags; el contacto tiene que tener al menos uno. */
  tagIds: string[];
  /**
   * Lo elegido en «Asignación» (vacío = todas): "sin-asignar", "agente-ia", "mias" o ids de miembros. Varias opciones
   * son «cualquiera de estas» (`lib/inbox/assignment-filter.ts`).
   */
  assignment: string[];
  datePreset: DatePreset | "";
  dateFrom: string;
  dateTo: string;
  /** Solo conversaciones donde el agente de IA fallo (Fase 3). */
  agentError: boolean;
  /**
   * Solo las que el agente derivo porque no pudo entender un mensaje (F11).
   * Es distinto de agentError: ahi el agente fallo, aca decidio no responder.
   */
  needsHuman: boolean;
  /**
   * "Esperando respuesta" (00259): las que se pueden responder o las de ventana
   * vencida. Mismo criterio que la tarjeta del dashboard (lib/inbox/awaiting.ts).
   */
  awaiting: AwaitingFilter | "";
  /** Esconde los chats de conocidos (00256). Opcional: los links viejos no lo traen. */
  hideKnown?: boolean;
  /** Esconde los chats de clientes (00268). */
  hideCustomers?: boolean;
  /**
   * Solo las conversaciones que la lista oculta por defecto (00296): le escribio el
   * negocio o una automatizacion, la persona nunca respondio y no se sabe quien es.
   */
  onlyUnidentified?: boolean;
}

export const EMPTY_INBOX_FILTERS: InboxFilters = {
  search: "",
  status: DEFAULT_INBOX_STATUS,
  listType: "",
  communityJid: "",
  platforms: [],
  channelIds: [],
  tagIds: [],
  assignment: [],
  datePreset: "",
  dateFrom: "",
  dateTo: "",
  agentError: false,
  needsHuman: false,
  awaiting: "",
  hideKnown: false,
  hideCustomers: false,
  onlyUnidentified: false,
};

/** El parametro de la URL: `?conocidos=ocultar`. */
export const HIDE_KNOWN_PARAM = "conocidos";
export const HIDE_KNOWN_VALUE = "ocultar";
/** `?clientes=ocultar` (00268). */
export const HIDE_CUSTOMERS_PARAM = "clientes";
/** `?sin-identificar=1` (00296). */
export const UNIDENTIFIED_PARAM = "sin-identificar";
/** El campo calculado de PostgREST que decide que conversaciones se ocultan. */
export const SILENT_OUTREACH_FIELD = "conversation_is_silent_outreach";

/**
 * Cuantos filtros hay puestos, para el contador del boton.
 *
 * El estado cuenta solo cuando NO es el default: la bandeja siempre arranca
 * mostrando las abiertas, y decir "1 filtro activo" apenas se entra seria
 * ruido. Las categorias multi-valor cuentan como una: quien eligio tres tags
 * puso un filtro de tags, no tres filtros.
 */
export function countActiveFilters(filters: InboxFilters): number {
  let count = 0;
  if (filters.search) count++;
  if (filters.status !== DEFAULT_INBOX_STATUS) count++;
  if (filters.listType) count++;
  if (filters.communityJid) count++;
  if (filters.platforms.length > 0) count++;
  if (filters.channelIds.length > 0) count++;
  if (filters.tagIds.length > 0) count++;
  if (filters.assignment.length > 0) count++;
  if (filters.datePreset) count++;
  if (filters.agentError) count++;
  if (filters.needsHuman) count++;
  if (filters.awaiting) count++;
  if (filters.hideKnown) count++;
  if (filters.hideCustomers) count++;
  if (filters.onlyUnidentified) count++;
  return count;
}

/**
 * Si hay algun filtro que solo se puede resolver con datos que la fila de
 * conversations no trae: los tags y el setter/vendedor viven en el contacto, y
 * "agente IA" depende de los mensajes.
 *
 * Cuando esto es true, una fila que llega por realtime no se puede evaluar en
 * el cliente y hay que volver a preguntarle al servidor.
 */
export function needsServerToFilter(filters: InboxFilters): boolean {
  return filters.tagIds.length > 0 || filters.assignment.length > 0 || !!filters.hideKnown || !!filters.hideCustomers || !!filters.onlyUnidentified;
}

export interface FilterableRow {
  status: string;
  platform: string;
  /** La cuenta por la que entro la conversacion. */
  channel_id?: string | null;
  last_message_at: string | null;
  created_at: string;
  last_message_preview: string | null;
  contacts: { display_name: string | null; do_not_contact?: boolean | null } | null;
  last_agent_error_at?: string | null;
  needs_human?: boolean | null;
  awaiting_last_inbound_at?: string | null;
  reply_window_until?: string | null;
  no_reply_needed_at?: string | null;
  agent_disabled_by_tag_id?: string | null;
}

/**
 * Si una fila entra en lo que se esta mirando, con lo que se puede saber sin
 * consultar la base. Solo tiene sentido llamarla cuando needsServerToFilter
 * dio false.
 *
 * `range` es el rango de fechas ya resuelto por el servidor: la conversion de
 * "hoy" a un instante depende de la zona horaria y esa cuenta se hace en un
 * solo lugar (lib/dates.ts).
 */
export function matchesInboxRow(
  row: FilterableRow,
  filters: InboxFilters,
  range: { from: string | null; to: string | null },
): boolean {
  if (filters.status !== "all" && row.status !== filters.status) return false;

  if (filters.platforms.length > 0 && !filters.platforms.includes(row.platform)) return false;

  // Una fila sin cuenta conocida no puede cumplir un filtro de cuentas.
  if (filters.channelIds.length > 0 && !(row.channel_id && filters.channelIds.includes(row.channel_id))) return false;

  if (filters.agentError && !row.last_agent_error_at) return false;

  if (filters.needsHuman && !row.needs_human) return false;

  // Una fila que llega por realtime no trae el contacto: "no contactar" lo
  // resuelve el servidor en la proxima carga.
  if (filters.awaiting && !matchesAwaitingFilter(row, filters.awaiting)) return false;

  const when = row.last_message_at ?? row.created_at;
  if (range.from && when < range.from) return false;
  if (range.to && when > range.to) return false;

  if (filters.search) {
    const needle = filters.search.toLowerCase();
    const name = (row.contacts?.display_name ?? "").toLowerCase();
    const preview = (row.last_message_preview ?? "").toLowerCase();
    if (!name.includes(needle) && !preview.includes(needle)) return false;
  }

  return true;
}

/** Traduce el estado del filtro al valor que espera la columna. */
export function statusForQuery(status: InboxStatus): ConversationStatus | null {
  return status === "all" ? null : (status as ConversationStatus);
}
