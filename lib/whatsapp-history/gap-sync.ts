/**
 * Al reconectar un numero de WhatsApp, traer SOLO lo que falta del rato desconectado.
 *
 * Cuando se vuelve a escanear el QR, WhatsApp le manda a Evolution el historial
 * reciente, pero ese paquete no llega por el webhook: queda en la base de Evolution.
 * Este trabajo (`whatsapp_gap_sync`) lo lee desde el ultimo mensaje que teniamos (con
 * un margen, `gapWindowStart`) y guarda los que no estan, por el mismo camino que la
 * importacion: con su fecha real, sin automatizaciones ni agente. El chat queda «no
 * leido» solo si su ultimo mensaje es uno de los recuperados y nadie le contesto
 * (`note_late_inbound`, 00544). Lo que ya teniamos no se toca.
 *
 * Corre dos veces (a los 2 y a los 15 minutos de reconectar): WhatsApp manda el
 * historial de a poco. Volver a correr no duplica (indice unico por conversacion e id).
 *
 * No lanza por un fallo de Evolution: reagenda a 1, 5 y 15 minutos y despues se rinde
 * (queda «Importar historial» con su boton). Un error de la base si lanza.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { getEvolutionConfig } from "@/lib/evolution-config";
import {
  EvolutionError,
  findRecentStoredMessagesPage,
  type EvolutionConfig,
  type EvolutionStoredMessage,
} from "@/lib/evolution-client";
import { scheduleJob } from "@/lib/scheduler";
import { resolveWhatsappSender } from "@/lib/whatsapp-sender";
import { planChatImport } from "./import-chat";
import { canStartWhatsappImport, parseWhatsappImportState } from "./import-state";
import { gapWindowStart } from "./late-message";
import { saveLateChat } from "./late-inbound";
import { whatsappTimestampToIso } from "./review";

type Db = SupabaseClient<Database>;

export const WHATSAPP_GAP_SYNC_JOB = "whatsapp_gap_sync";

/** Las dos pasadas despues de reconectar. */
export const GAP_PASS_DELAYS_MS = [2 * 60_000, 15 * 60_000] as const;
/** Reintentos ante un fallo de Evolution. */
export const GAP_RETRY_DELAYS_MS = [60_000, 5 * 60_000, 15 * 60_000] as const;
export const GAP_PAGE_SIZE = 200;
export const GAP_MAX_PAGES = 50;

export interface WhatsappGapSyncPayload {
  workspaceId: string;
  channelId: string;
  /** Desde cuando se busca (ISO): se fija al reconectar, antes de que entren mensajes nuevos. */
  since: string;
  pass: number;
  attempt?: number;
}

export interface WhatsappGapSyncDeps {
  now?: () => Date;
  getConfig?: (service: Db, workspaceId: string) => Promise<EvolutionConfig | null>;
  findMessages?: typeof findRecentStoredMessagesPage;
  schedule?: typeof scheduleJob;
}

function jobKey(payload: WhatsappGapSyncPayload): string {
  return `${WHATSAPP_GAP_SYNC_JOB}:${payload.channelId}:${payload.since}:${payload.pass}:${payload.attempt ?? 0}`;
}

async function enqueue(
  service: Db,
  payload: WhatsappGapSyncPayload,
  runAt: Date,
  schedule: typeof scheduleJob,
): Promise<void> {
  try {
    await schedule(service, WHATSAPP_GAP_SYNC_JOB, payload as unknown as Record<string, unknown>, runAt, jobKey(payload));
  } catch (err) {
    // Ya estaba en la cola (misma clave): no hace falta otra.
    if ((err as { code?: string } | null)?.code === "23505") return;
    throw err;
  }
}

/**
 * El ultimo mensaje que teniamos de este canal ANTES de ahora. Se lee de las
 * conversaciones (barato) y antes de que entren los mensajes de la reconexion.
 */
async function lastStoredAt(service: Db, channelId: string, now: Date): Promise<string | null> {
  const { data, error } = await service
    .from("conversations")
    .select("last_message_at")
    .eq("channel_id", channelId)
    .not("last_message_at", "is", null)
    .lte("last_message_at", now.toISOString())
    .order("last_message_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(`no pude leer el ultimo mensaje del canal: ${error.message}`);
  return (data?.[0] as { last_message_at: string | null } | undefined)?.last_message_at ?? null;
}

/**
 * Lo llama el receptor cuando el numero vuelve a quedar conectado. Nunca lanza:
 * no poder encolarlo no puede tumbar el webhook (queda «Importar historial»).
 */
export async function scheduleWhatsappGapSync(
  service: Db,
  channel: { id: string; workspace_id: string },
  deps: WhatsappGapSyncDeps = {},
): Promise<"scheduled" | "no_history" | "failed"> {
  const now = (deps.now ?? (() => new Date()))();
  try {
    const since = gapWindowStart(await lastStoredAt(service, channel.id, now), now);
    if (!since) return "no_history";
    for (let pass = 0; pass < GAP_PASS_DELAYS_MS.length; pass++) {
      await enqueue(
        service,
        { workspaceId: channel.workspace_id, channelId: channel.id, since: since.toISOString(), pass },
        new Date(now.getTime() + GAP_PASS_DELAYS_MS[pass]),
        deps.schedule ?? scheduleJob,
      );
    }
    return "scheduled";
  } catch (err) {
    console.error(
      `[whatsapp-gap] no pude encolar la recuperacion del canal ${channel.id}:`,
      err instanceof Error ? err.message : err,
    );
    return "failed";
  }
}

export type WhatsappGapSyncOutcome =
  | { kind: "channel_gone" }
  | { kind: "import_running" }
  | { kind: "retry"; attempt: number }
  | { kind: "gave_up" }
  | { kind: "done"; scanned: number; chats: number; messages: number; unread: number; truncated: boolean };

/** Los mensajes guardados desde `since`, los mas nuevos primero, hasta el tope de paginas. */
async function readSince(
  config: EvolutionConfig,
  instance: string,
  since: Date,
  find: typeof findRecentStoredMessagesPage,
): Promise<{ records: EvolutionStoredMessage[]; truncated: boolean }> {
  const records: EvolutionStoredMessage[] = [];
  for (let page = 1; page <= GAP_MAX_PAGES; page++) {
    const result = await find(config, instance, page, GAP_PAGE_SIZE);
    let reachedOlder = false;
    for (const record of result.records) {
      const at = whatsappTimestampToIso(record.messageTimestamp);
      if (!at) continue;
      if (new Date(at).getTime() < since.getTime()) reachedOlder = true;
      else records.push(record);
    }
    if (reachedOlder || result.records.length === 0 || page >= result.pages) return { records, truncated: false };
  }
  return { records, truncated: true };
}

/** Agrupa por chat; deja afuera grupos, estados y canales (no son una persona). */
export function groupByChat(records: EvolutionStoredMessage[]): Map<string, EvolutionStoredMessage[]> {
  const chats = new Map<string, EvolutionStoredMessage[]>();
  for (const record of records) {
    const remoteJid = record.key?.remoteJid ?? null;
    if (!remoteJid || !resolveWhatsappSender({ remoteJid })) continue;
    const list = chats.get(remoteJid);
    if (list) list.push(record);
    else chats.set(remoteJid, [record]);
  }
  return chats;
}

export async function runWhatsappGapSync(
  service: Db,
  payload: WhatsappGapSyncPayload,
  deps: WhatsappGapSyncDeps = {},
): Promise<WhatsappGapSyncOutcome> {
  const clock = deps.now ?? (() => new Date());
  const { data: channel, error } = await service
    .from("channels")
    .select("id, workspace_id, platform, provider, is_active, evolution_instance, inbox_import")
    .eq("id", payload.channelId)
    .eq("workspace_id", payload.workspaceId)
    .maybeSingle();
  if (error) throw new Error(`no pude leer el canal ${payload.channelId}: ${error.message}`);
  if (!channel || !channel.is_active || channel.provider !== "evolution" || !channel.evolution_instance) {
    return { kind: "channel_gone" };
  }
  // Una importacion completa corriendo ya trae todo: no se pisan.
  if (!canStartWhatsappImport(parseWhatsappImportState(channel.inbox_import), clock())) {
    return { kind: "import_running" };
  }

  const since = new Date(payload.since);
  if (!Number.isFinite(since.getTime())) return { kind: "gave_up" };

  const config = await (deps.getConfig ?? getEvolutionConfig)(service, channel.workspace_id);
  if (!config) {
    console.error(`[whatsapp-gap] canal ${channel.id}: falta la configuracion de Evolution`);
    return { kind: "gave_up" };
  }

  let read: { records: EvolutionStoredMessage[]; truncated: boolean };
  try {
    read = await readSince(config, channel.evolution_instance, since, deps.findMessages ?? findRecentStoredMessagesPage);
  } catch (err) {
    if (!(err instanceof EvolutionError)) throw err;
    const attempt = payload.attempt ?? 0;
    console.error(`[whatsapp-gap] canal ${channel.id}: Evolution fallo (${err.status ?? "sin codigo"}): ${err.message}`);
    if (attempt >= GAP_RETRY_DELAYS_MS.length) return { kind: "gave_up" };
    await enqueue(
      service,
      { ...payload, attempt: attempt + 1 },
      new Date(clock().getTime() + GAP_RETRY_DELAYS_MS[attempt]),
      deps.schedule ?? scheduleJob,
    );
    return { kind: "retry", attempt: attempt + 1 };
  }

  const historic = {
    id: channel.id,
    workspace_id: channel.workspace_id,
    platform: channel.platform,
  };
  let chats = 0;
  let messages = 0;
  let unread = 0;
  for (const [remoteJid, records] of groupByChat(read.records)) {
    const plan = planChatImport({ remoteJid }, records);
    if (!plan) continue;
    const saved = await saveLateChat(service, historic, plan, clock());
    if (!saved) continue;
    if (saved.messages > 0) chats += 1;
    messages += saved.messages;
    unread += saved.unreadAdded;
  }

  if (messages > 0 || read.truncated) {
    console.log(
      `[whatsapp-gap] canal ${channel.id}, pasada ${payload.pass}: ${messages} mensajes recuperados en ${chats} chats` +
        (read.truncated ? " (se corto en el tope de paginas)" : ""),
    );
  }
  return { kind: "done", scanned: read.records.length, chats, messages, unread, truncated: read.truncated };
}
