import type { SupabaseClient } from "@supabase/supabase-js";
import type { AgentDraftStatus, Database } from "@/lib/types/database";
import { messagingWindowHours } from "@/lib/messaging-window";
import { platformLabel } from "@/lib/platforms";
import { csvListParam, csvParamValue, firstParam, pickEnum, pickEnumList, pickPage, type SearchParams } from "@/lib/url-params";
import {
  LIVE_DRAFT_STATUSES,
  parseAppliedActions,
  parseSuggestedActions,
  type AppliedAction,
  type SuggestedAction,
} from "./types";
import { isAboutToExpire, windowInfo, type WindowInfo } from "./window-state";

/**
 * La cola de borradores (Bloque 2c): filtros que viven en la URL y la consulta
 * que los traduce. Se lee con el cliente del USUARIO: la RLS de agent_drafts
 * (EXISTS sobre conversations) ya acota a un Member a sus leads.
 *
 * De quien es un borrador: se hereda del contacto, sin campo propio (un
 * assigned_to en el borrador se desincronizaria en cuanto alguien reasigna el
 * contacto). Regla: el setter; sin setter, el vendedor; sin ninguno, "sin
 * asignar". El bucket "sin asignar" es visible a proposito: un borrador que no
 * es de nadie es exactamente como se pierde una ventana.
 *
 * Los pendientes (vivos) son pocos por naturaleza: se traen todos, se ordenan
 * y se paginan aca, porque el orden (por ventana, con los cerrados y los sin
 * ventana al fondo) y el filtro por dueno no se expresan en PostgREST. El
 * historial ("todos") pagina en la base.
 */

type Db = SupabaseClient<Database>;

export const DRAFTS_PAGE_SIZE = 25;
const LIVE_FETCH_LIMIT = 500;

export const QUIEN_MINE = "mios";
export const QUIEN_UNASSIGNED = "sin-asignar";
export const QUIEN_ALL = "todos";

export interface DraftFilters {
  /**
   * De quién y canal (8/12/2026): varios a la vez, «cualquiera de estos». De quién: `mios` (el default, sin nada en la
   * URL), `sin-asignar` y/o ids de personas; la lista vacía es «todos» (en la URL, `quien=todos`).
   */
  quienes: string[];
  estado: "pendientes" | "todos";
  ventana: "" | "por-vencer" | "cerradas";
  canales: string[];
  contacto: string;
  page: number;
}

const UUID = /^[0-9a-f-]{36}$/i;

export function parseDraftFilters(params: SearchParams, known: { memberIds: string[]; channelIds: string[] }): DraftFilters {
  return {
    quienes: parseQuienes(params.quien, known.memberIds),
    estado: pickEnum(params.estado, ["pendientes", "todos"] as const, "pendientes"),
    ventana: pickEnum(params.ventana, ["por-vencer", "cerradas"] as const),
    canales: pickEnumList(params.canal, known.channelIds),
    contacto: UUID.test(firstParam(params.contacto)) ? firstParam(params.contacto) : "",
    page: pickPage(params.page),
  };
}

/**
 * «De quién», de la URL: sin nada, «los míos»; `todos` (solo o en la lista) es la lista vacía. Cada valor se valida
 * (un id tiene que ser de una persona del equipo); si no queda ninguno, «los míos» (como antes con un id inventado).
 */
function parseQuienes(value: SearchParams[string], memberIds: readonly string[]): string[] {
  const raw = csvListParam(value);
  if (raw.length === 0) return [QUIEN_MINE];
  if (raw.includes(QUIEN_ALL)) return [];
  const picked = raw.filter((q) => q === QUIEN_MINE || q === QUIEN_UNASSIGNED || memberIds.includes(q));
  return picked.length > 0 ? picked : [QUIEN_MINE];
}

/** Lo que se escribe en la URL para «De quién»: «los míos» solo no se escribe (es el default); vacío es `todos`. */
export function quienesParamValue(quienes: readonly string[]): string {
  if (quienes.length === 0) return QUIEN_ALL;
  if (quienes.length === 1 && quienes[0] === QUIEN_MINE) return "";
  return csvParamValue(quienes) ?? "";
}

/** «De quién» es el default (solo los míos): no cuenta como filtro puesto. */
export function isDefaultQuienes(quienes: readonly string[]): boolean {
  return quienes.length === 1 && quienes[0] === QUIEN_MINE;
}

/** Algún valor de la lista coincide con el dueño (lista vacía = todos). */
export function matchesAnyOwner(owner: string | null, quienes: readonly string[], userId: string): boolean {
  return quienes.length === 0 || quienes.some((q) => matchesOwner(owner, q, userId));
}

/**
 * El filtro de dueño del historial, como condiciones sobre `contacts` (un `or` con `referencedTable`): el setter, o
 * sin setter el vendedor; «sin asignar» es sin los dos. null = no filtra. Los ids ya vienen validados (personas del
 * equipo o la sesión).
 */
export function ownerOrFilter(quienes: readonly string[], userId: string): string | null {
  if (quienes.length === 0) return null;
  const ids = [...new Set(quienes.filter((q) => q !== QUIEN_UNASSIGNED).map((q) => (q === QUIEN_MINE ? userId : q)))];
  const parts: string[] = [];
  if (ids.length) parts.push(`setter_id.in.(${ids.join(",")})`, `and(setter_id.is.null,vendedor_id.in.(${ids.join(",")}))`);
  if (quienes.includes(QUIEN_UNASSIGNED)) parts.push("and(setter_id.is.null,vendedor_id.is.null)");
  return parts.join(",");
}

/** De quien es un borrador: setter del contacto; sin setter, vendedor; si no, nadie. */
export function draftOwner(contact: { setter_id: string | null; vendedor_id: string | null } | null | undefined): string | null {
  return contact?.setter_id ?? contact?.vendedor_id ?? null;
}

export function matchesOwner(owner: string | null, quien: string, userId: string): boolean {
  if (quien === QUIEN_ALL) return true;
  if (quien === QUIEN_UNASSIGNED) return owner === null;
  if (quien === QUIEN_MINE) return owner === userId;
  return owner === quien;
}

/**
 * El orden de la cola: lo que vence antes, primero. Los cerrados van al fondo
 * (ya no se pueden enviar: son "responder a mano"), y los sin ventana (canales
 * como WhatsApp por Evolution) al final tambien. A igual ventana, el mas viejo.
 * Con un solo canal da casi lo mismo que "mas viejo primero"; con dos canales
 * de plazos distintos, el orden por fecha mentiria.
 */
export function compareQueue(
  a: { sendable_until: string | null; created_at: string },
  b: { sendable_until: string | null; created_at: string },
  now: Date,
): number {
  const rank = (d: { sendable_until: string | null }) => {
    if (!d.sendable_until) return 2;
    return new Date(d.sendable_until).getTime() <= now.getTime() ? 1 : 0;
  };
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  if (a.sendable_until && b.sendable_until && a.sendable_until !== b.sendable_until) {
    return new Date(a.sendable_until).getTime() - new Date(b.sendable_until).getTime();
  }
  return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
}

export interface DraftQueueRow {
  id: string;
  status: AgentDraftStatus;
  body: string | null;
  bodyParts: string[];
  noReplyReason: string | null;
  suggestedActions: SuggestedAction[];
  appliedActions: AppliedAction[];
  sendError: string | null;
  sentBody: string | null;
  discardReason: string | null;
  regenerateInstruction: string | null;
  previousDraftId: string | null;
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  sendableUntil: string | null;
  windowHours: number;
  window: WindowInfo;
  conversationId: string;
  /** El routing del run que dejó el borrador (F12), para mostrar qué regla lo decidió. */
  routing: Record<string, unknown> | null;
  /**
   * El error del run, cuando el borrador quedó sin texto porque falló el
   * modelo. Sin esto la fila se ve en blanco y no hay forma de saber que lo que
   * falta es una API key (28/9/2026).
   */
  runError: string | null;
  /**
   * El agente quedo apagado en la conversacion por una etiqueta con efecto
   * (00073, "es-conocido"/"no-es-lead") despues de redactar este borrador.
   * approveDraft no lo bloquea; la fila lo avisa.
   */
  agentOffByTag: boolean;
  ownerId: string | null;
  contact: {
    id: string;
    name: string | null;
    avatarUrl: string | null;
    username: string | null;
    doNotContact: boolean;
    doNotContactReason: string | null;
  };
  channel: { id: string; platform: string; label: string };
  /** Los mensajes del lead que responde, del mas viejo al mas nuevo. */
  burst: Array<{ id: string; text: string | null; createdAt: string }>;
}

export interface DraftQueue {
  rows: DraftQueueRow[];
  total: number;
  /** Vivos por vencer (menos de un cuarto de la ventana), para el contador del filtro. */
  aboutToExpire: number;
  /** Si hay algun borrador en el workspace, de cualquier estado (decide el empty state). */
  anyDraft: boolean;
}

const QUEUE_COLUMNS =
  "id, status, body, body_parts, no_reply_reason, suggested_actions, applied_actions, send_error, sent_body, discard_reason, regenerate_instruction, previous_draft_id, created_at, decided_at, decided_by, sendable_until, conversation_id, contact_id, channel_id, burst_message_ids, run_id, agent_runs(routing, error), contacts!inner(id, display_name, avatar_url, instagram_username, setter_id, vendedor_id, do_not_contact, do_not_contact_reason), channels(id, platform, messaging_window_hours), conversations(agent_disabled_by_tag_id)";

/** Lo que se lee del run que dejo el borrador: la regla y, si fallo, el error. */
interface AgentRunJoin {
  routing: Record<string, unknown> | null;
  error: string | null;
}

interface RawDraft {
  id: string;
  status: AgentDraftStatus;
  body: string | null;
  body_parts: unknown;
  no_reply_reason: string | null;
  suggested_actions: unknown;
  applied_actions: unknown;
  send_error: string | null;
  sent_body: string | null;
  discard_reason: string | null;
  regenerate_instruction: string | null;
  previous_draft_id: string | null;
  created_at: string;
  decided_at: string | null;
  decided_by: string | null;
  sendable_until: string | null;
  conversation_id: string;
  contact_id: string;
  channel_id: string;
  burst_message_ids: string[] | null;
  run_id: string | null;
  agent_runs: AgentRunJoin | AgentRunJoin[] | null;
  contacts: {
    id: string;
    display_name: string | null;
    avatar_url: string | null;
    instagram_username: string | null;
    setter_id: string | null;
    vendedor_id: string | null;
    do_not_contact: boolean;
    do_not_contact_reason: string | null;
  } | null;
  channels: { id: string; platform: string; messaging_window_hours: number | null } | null;
  conversations?: { agent_disabled_by_tag_id: string | null } | null;
}

/** PostgREST devuelve el join como objeto o como array de uno, segun el caso. */
function runJoin(raw: RawDraft): AgentRunJoin | null {
  return (Array.isArray(raw.agent_runs) ? raw.agent_runs[0] : raw.agent_runs) ?? null;
}

function toRow(raw: RawDraft, now: Date, messages: Map<string, { text: string | null; created_at: string }>): DraftQueueRow {
  const platform = raw.channels?.platform ?? "";
  const hours = raw.channels ? messagingWindowHours(raw.channels) : 0;
  return {
    id: raw.id,
    status: raw.status,
    body: raw.body,
    bodyParts: Array.isArray(raw.body_parts) ? raw.body_parts.filter((p): p is string => typeof p === "string") : [],
    noReplyReason: raw.no_reply_reason,
    suggestedActions: parseSuggestedActions(raw.suggested_actions),
    appliedActions: parseAppliedActions(raw.applied_actions),
    sendError: raw.send_error,
    sentBody: raw.sent_body,
    discardReason: raw.discard_reason,
    regenerateInstruction: raw.regenerate_instruction,
    previousDraftId: raw.previous_draft_id,
    createdAt: raw.created_at,
    decidedAt: raw.decided_at,
    decidedBy: raw.decided_by,
    sendableUntil: raw.sendable_until,
    routing: runJoin(raw)?.routing ?? null,
    runError: runJoin(raw)?.error ?? null,
    windowHours: hours,
    window: windowInfo(raw.sendable_until, hours, now),
    conversationId: raw.conversation_id,
    agentOffByTag: Boolean(raw.conversations?.agent_disabled_by_tag_id),
    ownerId: draftOwner(raw.contacts),
    contact: {
      id: raw.contact_id,
      name: raw.contacts?.display_name ?? null,
      avatarUrl: raw.contacts?.avatar_url ?? null,
      username: raw.contacts?.instagram_username ?? null,
      doNotContact: raw.contacts?.do_not_contact ?? false,
      doNotContactReason: raw.contacts?.do_not_contact_reason ?? null,
    },
    channel: { id: raw.channel_id, platform, label: platform ? platformLabel(platform) : "Canal" },
    burst: (raw.burst_message_ids ?? [])
      .map((id) => {
        const m = messages.get(id);
        return m ? { id, text: m.text, createdAt: m.created_at } : null;
      })
      .filter((m): m is { id: string; text: string | null; createdAt: string } => m !== null)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
  };
}

async function loadBurstMessages(user: Db, raws: RawDraft[]): Promise<Map<string, { text: string | null; created_at: string }>> {
  const ids = [...new Set(raws.flatMap((r) => r.burst_message_ids ?? []))].slice(0, 1000);
  if (ids.length === 0) return new Map();
  const { data, error } = await user.from("messages").select("id, text, created_at").in("id", ids);
  if (error) console.error("[drafts] no pude leer los mensajes de la cola:", error.message);
  return new Map((data ?? []).map((m) => [m.id, { text: m.text, created_at: m.created_at }]));
}

export async function loadDraftQueue(
  user: Db,
  args: { workspaceId: string; userId: string; filters: DraftFilters; now?: Date },
): Promise<DraftQueue> {
  const now = args.now ?? new Date();
  const f = args.filters;

  const { count: anyCount } = await user
    .from("agent_drafts")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", args.workspaceId);
  const anyDraft = (anyCount ?? 0) > 0;

  if (f.estado === "pendientes") {
    let query = user
      .from("agent_drafts")
      .select(QUEUE_COLUMNS)
      .eq("workspace_id", args.workspaceId)
      .in("status", LIVE_DRAFT_STATUSES)
      .limit(LIVE_FETCH_LIMIT);
    if (f.canales.length) query = query.in("channel_id", f.canales);
    if (f.contacto) query = query.eq("contact_id", f.contacto);
    const { data, error } = await query;
    if (error) {
      console.error("[drafts] no pude leer la cola:", error.message);
      return { rows: [], total: 0, aboutToExpire: 0, anyDraft };
    }
    const raws = ((data ?? []) as unknown as RawDraft[]).filter((r) => matchesAnyOwner(draftOwner(r.contacts), f.quienes, args.userId));
    const aboutToExpire = raws.filter((r) => {
      const hours = r.channels ? messagingWindowHours(r.channels) : 0;
      return isAboutToExpire(windowInfo(r.sendable_until, hours, now));
    }).length;
    const filtered = raws
      .filter((r) => {
        if (!f.ventana) return true;
        const info = windowInfo(r.sendable_until, r.channels ? messagingWindowHours(r.channels) : 0, now);
        return f.ventana === "por-vencer" ? isAboutToExpire(info) : info.level === "closed";
      })
      .sort((a, b) => compareQueue(a, b, now));
    const pageRaws = filtered.slice((f.page - 1) * DRAFTS_PAGE_SIZE, f.page * DRAFTS_PAGE_SIZE);
    const messages = await loadBurstMessages(user, pageRaws);
    return { rows: pageRaws.map((r) => toRow(r, now, messages)), total: filtered.length, aboutToExpire, anyDraft };
  }

  // Historial: todos los estados, del mas nuevo al mas viejo, paginado en la base.
  let query = user
    .from("agent_drafts")
    .select(QUEUE_COLUMNS, { count: "exact" })
    .eq("workspace_id", args.workspaceId)
    .order("created_at", { ascending: false })
    .range((f.page - 1) * DRAFTS_PAGE_SIZE, f.page * DRAFTS_PAGE_SIZE - 1);
  if (f.canales.length) query = query.in("channel_id", f.canales);
  if (f.contacto) query = query.eq("contact_id", f.contacto);
  const owner = ownerOrFilter(f.quienes, args.userId);
  if (owner) query = query.or(owner, { referencedTable: "contacts" });
  const { data, error, count } = await query;
  if (error) {
    console.error("[drafts] no pude leer el historial:", error.message);
    return { rows: [], total: 0, aboutToExpire: 0, anyDraft };
  }
  const raws = (data ?? []) as unknown as RawDraft[];
  const messages = await loadBurstMessages(user, raws);
  return { rows: raws.map((r) => toRow(r, now, messages)), total: count ?? raws.length, aboutToExpire: 0, anyDraft };
}

/** El borrador vivo de una conversacion, para mostrarlo arriba del campo de escritura. */
export async function loadLiveDraft(user: Db, conversationId: string, now: Date = new Date()): Promise<DraftQueueRow | null> {
  const { data, error } = await user
    .from("agent_drafts")
    .select(QUEUE_COLUMNS)
    .eq("conversation_id", conversationId)
    .in("status", LIVE_DRAFT_STATUSES)
    .maybeSingle();
  if (error) {
    console.error("[drafts] no pude leer el borrador de la conversacion:", error.message);
    return null;
  }
  if (!data) return null;
  const raw = data as unknown as RawDraft;
  const messages = await loadBurstMessages(user, [raw]);
  return toRow(raw, now, messages);
}

/**
 * La ultima sugerencia que una PERSONA descarto (A1), para poder recuperarla.
 *
 * Solo cuentan las descartadas a mano y con texto: las que se retiraron solas
 * (alguien respondio, se cerro la conversacion: motivo `auto:`) o fueron
 * reemplazadas por otra no sirven, y una sin texto no tiene nada que recuperar.
 * Si despues entro un mensaje nuevo del contacto, la sugerencia respondia a
 * otra cosa: tampoco se ofrece.
 */
export async function loadLastDiscardedDraft(user: Db, conversationId: string, now: Date = new Date()): Promise<DraftQueueRow | null> {
  const { data, error } = await user
    .from("agent_drafts")
    .select(QUEUE_COLUMNS)
    .eq("conversation_id", conversationId)
    .eq("status", "discarded")
    .not("body", "is", null)
    .order("decided_at", { ascending: false, nullsFirst: false })
    .limit(5);
  if (error) {
    console.error("[drafts] no pude leer la sugerencia descartada:", error.message);
    return null;
  }
  const raw = ((data ?? []) as unknown as RawDraft[]).find(
    (d) => (d.body ?? "").trim() !== "" && !(d.discard_reason ?? "").startsWith("auto:"),
  );
  if (!raw) return null;

  const { data: newer, error: newerError } = await user
    .from("messages")
    .select("id")
    .eq("conversation_id", conversationId)
    .eq("direction", "inbound")
    .gt("created_at", raw.created_at)
    .limit(1);
  if (newerError) {
    console.error("[drafts] no pude comprobar si hay mensajes nuevos:", newerError.message);
    return null;
  }
  if ((newer ?? []).length > 0) return null;

  const messages = await loadBurstMessages(user, [raw]);
  return toRow(raw, now, messages);
}

/**
 * El ultimo borrador que vencio sin enviarse en esta conversacion (00260), para
 * mostrarlo en el hilo como "no enviado, la ventana vencio" y poder copiarlo.
 *
 * Solo mientras sigue siendo la ultima palabra: si despues entro o salio
 * cualquier mensaje (el lead volvio a escribir, o alguien le contesto desde la
 * app), ya no viene al caso y no se muestra.
 */
export async function loadLastExpiredDraft(user: Db, conversationId: string, now: Date = new Date()): Promise<DraftQueueRow | null> {
  const { data, error } = await user
    .from("agent_drafts")
    .select(QUEUE_COLUMNS)
    .eq("conversation_id", conversationId)
    .eq("status", "expired")
    .not("body", "is", null)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) {
    console.error("[drafts] no pude leer el borrador vencido:", error.message);
    return null;
  }
  const raw = ((data ?? []) as unknown as RawDraft[])[0];
  if (!raw || (raw.body ?? "").trim() === "") return null;

  const { data: newer, error: newerError } = await user
    .from("messages")
    .select("id")
    .eq("conversation_id", conversationId)
    .gt("created_at", raw.created_at)
    .limit(1);
  if (newerError) {
    console.error("[drafts] no pude comprobar si hay mensajes nuevos:", newerError.message);
    return null;
  }
  if ((newer ?? []).length > 0) return null;

  const messages = await loadBurstMessages(user, [raw]);
  return toRow(raw, now, messages);
}
