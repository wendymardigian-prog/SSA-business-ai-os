/**
 * Lo que hacen en comun los receptores de webhooks de canales.
 *
 * Hay uno por proveedor porque los payloads no se parecen en nada
 * (app/api/webhooks/late para Zernio, app/api/webhooks/evolution para WhatsApp),
 * pero lo que pasa despues de entender el mensaje es identico: resolver el
 * contacto, actualizar la conversacion, guardar el mensaje, mirar si el lead
 * pidio que no le escriban mas y recien ahi evaluar automatizaciones.
 *
 * Las decisiones que tienen que valer igual para todos los canales viven en la
 * base, no aca: find_or_link_contact (migracion 00025) para la deduplicacion
 * cross-canal y apply_opt_out_check (00027) para el "no contactar". Este modulo
 * las llama, no las reimplementa.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, MessageOrigin } from "@/lib/types/database";
import { executeFlow, findWaitingSession, resumeSession } from "@/lib/flow-engine/engine";
import { matchTrigger } from "@/lib/flow-engine/trigger-matcher";
import type { IncomingMessage } from "@/lib/flow-engine/types";
import { fromZernioAttachments, toAttachmentsColumn, type ChatAttachment } from "@/lib/messages/attachments";
import { isNewerThanLastInbound, outboundCountsAsAnswered } from "@/lib/inbox/unread";
import { applyConversationRules } from "@/lib/conversations/assignment";
import { upsertContactForSender } from "@/lib/inbox-sync";
import { previewForMessage } from "@/lib/message-preview";
import { fallbackContactName } from "@/lib/contacts/anonymous";
import { recordExternalStartTouch } from "@/lib/contacts/touch-external-start";
import type { TouchAccount } from "@/lib/inbox/accounts";

type Db = SupabaseClient<Database>;

export type ChannelRow = Database["public"]["Tables"]["channels"]["Row"];

/**
 * Reserva el id de un evento antes de procesarlo.
 *
 * `false` significa que otra entrega del mismo evento ya lo reclamo: los
 * proveedores reintentan con el mismo id cuando nuestro 200 no llega a tiempo,
 * y sin esto un reintento volveria a disparar el flow (llegaron a salir DMs
 * duplicados por eso). Un evento sin id se procesa igual, no se descarta.
 *
 * Ante un error de base que no sea "clave duplicada" devuelve true: preferimos
 * arriesgar un duplicado antes que perder un mensaje del lead.
 */
export async function claimWebhookEvent(
  supabase: Db,
  eventId: string | null | undefined,
): Promise<boolean> {
  if (!eventId) return true;

  const { error } = await supabase.from("webhook_events").insert({ event_id: eventId });
  if (!error) return true;
  if (error.code === "23505") return false;

  console.error("[inbound] no pude reservar el evento:", error.message);
  return true;
}

export interface UpsertConversationInput {
  supabase: Db;
  channel: Pick<ChannelRow, "id" | "workspace_id" | "platform">;
  contactId: string;
  /** Id de la conversacion en Zernio. Null para WhatsApp, que no tiene equivalente. */
  externalConversationId?: string | null;
  preview: string;
  at: string;
  /** Un mensaje que mandamos nosotros no suma no leidos. */
  incrementUnread: boolean;
}

/**
 * Encuentra o crea la conversacion de este contacto en este canal.
 *
 * Cada canal conserva SU conversacion: la clave es (channel_id, contact_id), asi
 * que un mismo lead que escribe por Instagram y por WhatsApp tiene un solo
 * contacto y dos hilos separados.
 */
export async function upsertConversation({
  supabase,
  channel,
  contactId,
  externalConversationId = null,
  preview,
  at,
  incrementUnread,
}: UpsertConversationInput): Promise<{ id: string; isAutomationPaused: boolean } | null> {
  const { data: existing } = await supabase
    .from("conversations")
    .select("id, is_automation_paused")
    .eq("channel_id", channel.id)
    .eq("contact_id", contactId)
    .maybeSingle();

  if (existing) {
    if (incrementUnread) {
      // increment_unread (migracion 00003) suma el no leido, pisa el preview y
      // reabre la conversacion en una sola operacion, sin leer y volver a
      // escribir desde aca.
      await supabase.rpc("increment_unread", { conv_id: existing.id, preview });
    } else {
      await supabase
        .from("conversations")
        .update({ last_message_at: at, last_message_preview: preview, status: "open" })
        .eq("id", existing.id);
    }

    // Se completa solo si estaba vacio: el id de Zernio no cambia, y pisarlo
    // con el de otra entrega romperia la lectura del hilo.
    if (externalConversationId) {
      await supabase
        .from("conversations")
        .update({ late_conversation_id: externalConversationId })
        .eq("id", existing.id)
        .is("late_conversation_id", null);
    }

    return { id: existing.id, isAutomationPaused: existing.is_automation_paused };
  }

  const { data: created, error } = await supabase
    .from("conversations")
    .insert({
      workspace_id: channel.workspace_id,
      channel_id: channel.id,
      contact_id: contactId,
      platform: channel.platform,
      late_conversation_id: externalConversationId,
      status: "open",
      last_message_at: at,
      last_message_preview: preview,
      unread_count: incrementUnread ? 1 : 0,
    })
    .select("id, is_automation_paused")
    .single();

  if (error?.code === "23505") {
    // Otra llegada de la misma persona la creo en el mismo instante (por
    // ejemplo `conversation.started` y el primer `message.received` juntos): la
    // tabla admite una por persona y canal. Se usa esa: devolver null aca hacia
    // que el mensaje que llego segundo no se guardara nunca. Las reglas de
    // asignacion ya corrieron en la que gano.
    const { data: winner } = await supabase
      .from("conversations")
      .select("id, is_automation_paused")
      .eq("channel_id", channel.id)
      .eq("contact_id", contactId)
      .maybeSingle();
    if (winner) {
      if (externalConversationId) {
        await supabase
          .from("conversations")
          .update({ late_conversation_id: externalConversationId })
          .eq("id", winner.id)
          .is("late_conversation_id", null);
      }
      return { id: winner.id, isAutomationPaused: winner.is_automation_paused };
    }
  }

  if (error || !created) {
    console.error("[inbound] no pude crear la conversacion:", error?.message);
    return null;
  }

  // Conversacion NUEVA: las reglas de asignacion por cuenta (00255). Nunca
  // lanza: si falla, la conversacion queda sin responsable, como antes.
  await applyConversationRules(supabase, { workspaceId: channel.workspace_id, conversationId: created.id });

  return { id: created.id, isAutomationPaused: created.is_automation_paused };
}

/**
 * Guarda el mensaje en la tabla local.
 *
 * Desde la Fase 3 lo usan TODOS los canales, no solo los que no tenian donde
 * mas vivir. Antes los mensajes de Zernio se leian de Zernio y esta tabla
 * quedaba vacia para ellos; ahora se guardan en paralelo (dual-write) porque el
 * agente de IA lee el historial de la base y los dashboards se arman con un
 * GROUP BY sobre esta tabla. La bandeja sigue leyendo de Zernio: lo que cambio
 * es que ademas se guarda, no de donde se lee.
 *
 * Se guarda el texto, los metadatos y el LINK a la media (lo que viene en
 * attachments), nunca el archivo pesado.
 *
 * `workspaceId` es opcional: si no viene, lo completa el trigger
 * messages_fill_workspace_id desde la conversacion (migracion 00053).
 *
 * Devuelve false si el mensaje ya estaba, por el indice unico
 * (conversation_id, platform_message_id) de la migracion 00019. Eso es lo que
 * evita duplicar el eco de un mensaje que ya guardamos al enviarlo, y lo que
 * hace que el backfill se pueda correr dos veces sin miedo.
 *
 * Los mensajes de Zernio tienen DOS ids y se guardan los dos, en columnas
 * distintas, porque sirven para cosas distintas:
 *
 * - `platformMessageId` lleva el id de ZERNIO (`message.id`). Es el que
 *   deduplica: el mismo que usan recordSend al enviar y toInboxMessage al leer,
 *   y el unico que devuelve el endpoint de historial del backfill. Mezclar los
 *   dos espacios de ids dejaria el indice unico sin efecto — el mismo mensaje
 *   entraria dos veces con dos ids distintos.
 * - `platformNativeMessageId` lleva el de la plataforma
 *   (`message.platformMessageId`, el que asigna Meta). No lo usa nada del
 *   sistema, pero es el unico handle para un pedido de borrado o un reclamo de
 *   soporte contra Meta, y el backfill no lo devuelve: lo que no se guarde
 *   cuando entra el webhook no se recupera nunca.
 */
/**
 * El resultado de guardar un mensaje.
 *
 * `stored` es lo unico que mira la mayoria de los llamadores: false puede ser
 * "ya estaba" (el eco de algo que mandamos) o "fallo", y para el receptor los
 * dos significan lo mismo. `id` lo necesita la ingesta de media, que tiene que
 * volver sobre la fila cuando el archivo termina de bajar.
 */
export interface InsertedMessage {
  stored: boolean;
  id: string | null;
  /** true si no se guardo porque ese mensaje YA estaba (indice unico), no por un error. */
  duplicate?: boolean;
}

export async function insertMessage({
  supabase,
  conversationId,
  direction,
  text,
  platformMessageId,
  attachments = null,
  createdAt,
  sentByUserId = null,
  workspaceId = null,
  status = "delivered",
  quickReplyPayload = null,
  postbackPayload = null,
  callbackData = null,
  platformNativeMessageId = null,
  origin = null,
  email = null,
  originContext = null,
}: {
  supabase: Db;
  conversationId: string;
  direction: "inbound" | "outbound";
  text: string | null;
  platformMessageId: string | null;
  attachments?: unknown;
  createdAt: string;
  sentByUserId?: string | null;
  workspaceId?: string | null;
  status?: Database["public"]["Tables"]["messages"]["Row"]["status"];
  quickReplyPayload?: string | null;
  postbackPayload?: string | null;
  callbackData?: string | null;
  platformNativeMessageId?: string | null;
  /**
   * De donde vino un entrante: historia, mencion, anuncio (00189, lista blanca de `lib/messages/origin-context.ts`).
   * Guardarlo NUNCA puede impedir guardar el mensaje: si el insert falla con esta columna, se reintenta sin ella.
   */
  originContext?: unknown;
  /**
   * Origen del saliente (F2). Los entrantes van con null. El eco de WhatsApp
   * (`fromMe`) entra por acá como `external`.
   */
  origin?: MessageOrigin | null;
  /**
   * Las cabeceras del correo (00087). Solo en el canal de email.
   *
   * Van por aca y no por un insert aparte para que `messages` siga
   * teniendo un solo lugar que la escribe: dos caminos serian dos lugares
   * donde olvidarse del `workspace_id` o del CHECK de `origin`.
   */
  email?: {
    subject?: string | null;
    messageId?: string | null;
    inReplyTo?: string | null;
    references?: string | null;
    from?: string | null;
    to?: string[] | null;
    cc?: string[] | null;
    /** Lo que el correo citó al responder (00293). `text` guarda solo lo nuevo. */
    quotedText?: string | null;
  } | null;
}): Promise<InsertedMessage> {
  const row = {
    conversation_id: conversationId,
    direction,
    text,
    platform_message_id: platformMessageId,
    platform_native_message_id: platformNativeMessageId,
    attachments: attachments as never,
    sent_by_user_id: sentByUserId,
    quick_reply_payload: quickReplyPayload,
    postback_payload: postbackPayload,
    callback_data: callbackData,
    status,
    origin: direction === "outbound" ? origin : null,
    created_at: createdAt,
    ...(workspaceId ? { workspace_id: workspaceId } : {}),
    ...(email
      ? {
          email_subject: email.subject ?? null,
          email_message_id: email.messageId ?? null,
          email_in_reply_to: email.inReplyTo ?? null,
          email_references: email.references ?? null,
          email_from: email.from ?? null,
          email_to: (email.to ?? null) as never,
          email_cc: (email.cc ?? null) as never,
          ...(email.quotedText ? { email_quoted_text: email.quotedText } : {}),
        }
      : {}),
  };
  // El id hace falta para la media (F3): el mensaje se guarda con el adjunto
  // en `pending`, se baja el archivo y recien despues se actualiza la fila.
  // Sin el id habria que volver a buscar el mensaje por su
  // platform_message_id, que es una consulta de mas en el camino mas caliente.
  const insertRow = (extra: Record<string, unknown>) =>
    supabase.from("messages").insert({ ...row, ...extra } as never).select("id").single();

  let { data, error } = await insertRow(originContext ? { origin_context: originContext } : {});
  // El contexto de origen es informacion de apoyo: si guardarlo falla, el mensaje se guarda igual (Extra L, F19).
  if (error && error.code !== "23505" && originContext) {
    console.error("[inbound] no pude guardar el contexto de origen, reintento sin el:", error.message);
    ({ data, error } = await insertRow({}));
  }

  if (!error) {
    // Una respuesta nuestra (o que salio de afuera de la app) apaga el "no
    // leido": ver lib/inbox/unread.ts. Nunca puede hacer fallar el guardado.
    if (direction === "outbound" && outboundCountsAsAnswered(origin, sentByUserId)) {
      await clearUnreadIfAnswered(supabase, conversationId, createdAt);
    }
    return { stored: true, id: data?.id ?? null };
  }
  if (error.code === "23505") return { stored: false, id: null, duplicate: true };

  // Sin el texto del mensaje: el error de Postgres puede traer la fila entera.
  console.error("[inbound] no pude guardar el mensaje:", error.message);
  return { stored: false, id: null };
}

/** Un mensaje viejo que entra por una importacion (ver `insertHistoricMessages`). */
export interface HistoricMessageRow {
  conversation_id: string;
  workspace_id: string;
  direction: "inbound" | "outbound";
  text: string | null;
  platform_message_id: string;
  attachments: unknown;
  status: "delivered";
  origin: "external" | null;
  created_at: string;
}

/**
 * Guarda una tanda de mensajes de historial y devuelve cuantos entraron. A
 * diferencia de `insertMessage`, no toca los no leidos: es historia. Si otra
 * llegada guardo uno de la tanda mientras tanto, el indice unico rechaza la tanda
 * entera y se reintenta de a uno. Un error de la base lanza: quien importa decide.
 */
export async function insertHistoricMessages(supabase: Db, rows: HistoricMessageRow[]): Promise<number> {
  if (rows.length === 0) return 0;
  const { data, error } = await supabase.from("messages").insert(rows as never).select("id");
  if (!error) return (data ?? []).length;
  if (error.code !== "23505") throw new Error(`no pude guardar el historial: ${error.message}`);

  let stored = 0;
  for (const row of rows) {
    const single = await supabase.from("messages").insert(row as never).select("id");
    if (!single.error) stored += 1;
    else if (single.error.code !== "23505") throw new Error(`no pude guardar el historial: ${single.error.message}`);
  }
  return stored;
}

/**
 * Pone el "no leido" en cero porque ya se respondio, salvo que el lead haya
 * escrito DESPUES de esa respuesta (un eco que llega tarde no tapa nada).
 *
 * Nunca lanza: es un reflejo sobre un mensaje que ya se guardo.
 */
async function clearUnreadIfAnswered(supabase: Db, conversationId: string, outboundAt: string): Promise<void> {
  try {
    const { data: lastInbound, error: inboundError } = await supabase
      .from("messages")
      .select("created_at")
      .eq("conversation_id", conversationId)
      .eq("direction", "inbound")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    // Si no se pudo mirar, no se apaga: un "no leido" de mas se ve y se arregla
    // con un clic; uno apagado de mas esconde a un lead sin responder.
    if (inboundError) {
      console.error("[inbound] no pude mirar el ultimo entrante:", inboundError.message);
      return;
    }
    if (!isNewerThanLastInbound(outboundAt, lastInbound?.created_at ?? null)) return;

    const { error } = await supabase
      .from("conversations")
      .update({ unread_count: 0 })
      .eq("id", conversationId)
      .gt("unread_count", 0);
    if (error) console.error("[inbound] no pude apagar el no leido:", error.message);
  } catch (err) {
    console.error("[inbound] fallo al apagar el no leido:", err instanceof Error ? err.message : "error");
  }
}

/**
 * Guarda un mensaje ENTRANTE. Siempre: de todos los canales conectados.
 *
 * Es la unica puerta por la que pasan los entrantes de los receptores, y existe
 * por dos motivos que no conviene repetir en cada webhook:
 *
 * 1. **No puede tumbar el webhook.** Envuelve todo en try/catch: si el guardado
 *    falla, se loguea y el receptor sigue su curso. Un mensaje que no se pudo
 *    guardar es un problema; un webhook que devuelve 500 y hace que el proveedor
 *    reintente y vuelva a disparar los flows es un problema peor.
 *
 * 2. Deja un solo lugar donde mirar cuando alguien pregunte por que un mensaje
 *    no quedo guardado.
 *
 * **Ya no hay interruptor.** Los entrantes de Instagram (Zernio) se guardaban
 * solo si `workspaces.persist_zernio_inbound` estaba prendido, para poder
 * apagarlo sin deploy mientras se confirmaban los terminos de Zernio y Meta.
 * Se decidio que todo mensaje de todo canal conectado se guarda siempre: el
 * agente lee el historial de esta tabla y los dashboards cuentan sobre ella.
 * La columna sigue en la base sin leerse (se borra mas adelante) y
 * `scripts/purge-zernio-inbound.mjs` sigue sirviendo para borrar lo guardado
 * de Zernio si algun dia hiciera falta.
 *
 * Devuelve `true` solo si la fila quedo escrita ahora. `false` puede ser
 * "ya estaba" o "fallo": ningun llamador necesita distinguirlos, y los dos
 * significan lo mismo para el receptor (seguir).
 */
export async function persistInboundMessage({
  supabase,
  channel,
  conversationId,
  text,
  platformMessageId,
  attachments = null,
  createdAt,
  quickReplyPayload = null,
  postbackPayload = null,
  callbackData = null,
  platformNativeMessageId = null,
  originContext = null,
}: {
  supabase: Db;
  channel: Pick<ChannelRow, "id" | "workspace_id" | "provider">;
  conversationId: string;
  text: string | null;
  platformMessageId: string | null;
  attachments?: unknown;
  createdAt: string;
  quickReplyPayload?: string | null;
  postbackPayload?: string | null;
  callbackData?: string | null;
  platformNativeMessageId?: string | null;
  /** De donde vino el mensaje (historia, mencion, anuncio): ver `insertMessage`. */
  originContext?: unknown;
}): Promise<InsertedMessage> {
  try {
    return await insertMessage({
      supabase,
      conversationId,
      direction: "inbound",
      text,
      platformMessageId,
      attachments,
      createdAt,
      workspaceId: channel.workspace_id,
      quickReplyPayload,
      postbackPayload,
      callbackData,
      platformNativeMessageId,
      originContext,
    });
  } catch (err) {
    // Nunca lanza: guardar el mensaje no puede hacer fallar la recepcion.
    console.error(
      "[inbound] error inesperado guardando el mensaje entrante:",
      err instanceof Error ? err.message : "desconocido",
    );
    return { stored: false, id: null };
  }
}

/**
 * Frena las secuencias del contacto en ese canal porque contesto (F11).
 *
 * Esto no existia: una secuencia solo se paraba si el lead escribia una frase
 * de baja ("stop", "no me contactes") o si estaba marcado "no contactar". Si
 * contestaba "gracias, lo veo manana", el seguimiento le seguia mandando pasos
 * como si nada — que es exactamente lo contrario de lo que un seguimiento
 * automatico tiene que hacer.
 *
 * La pausa y su entrada en el audit log viven en pause_sequences_on_reply
 * (migracion 00044) para que pasen juntas, en una transaccion, sin importar
 * cual de los dos receptores recibio el mensaje.
 *
 * Se limita al canal del mensaje: un lead que contesta por Instagram no tiene
 * por que frenar el seguimiento que corre por WhatsApp.
 *
 * Nunca lanza: que una pausa falle no puede tumbar la recepcion de un mensaje
 * que ya quedo guardado.
 */
export async function pauseSequencesOnReply({
  supabase,
  contactId,
  channelId,
}: {
  supabase: Db;
  contactId: string;
  channelId: string;
}): Promise<{ paused: number }> {
  const { data, error } = await supabase.rpc("pause_sequences_on_reply", {
    p_contact_id: contactId,
    p_channel_id: channelId,
  });

  if (error) {
    console.error("[inbound] no pude pausar las secuencias:", error.message);
    return { paused: 0 };
  }

  const paused = typeof data === "number" ? data : 0;
  if (paused > 0) {
    console.log(`[inbound] ${paused} secuencia(s) pausadas porque el contacto respondio`);
  }
  return { paused };
}

/**
 * Marca "no contactar" si el mensaje entrante trae una frase de baja.
 *
 * La lista de frases y el marcado viven en apply_opt_out_check (migracion
 * 00027): son configurables por workspace y la regla no puede depender de por
 * que canal escribio el lead.
 *
 * Devuelve `matched: true` cuando quedo marcado. Quien llama tiene que cortar
 * ahi: alguien que acaba de pedir que no le escriban mas no puede recibir una
 * respuesta automatica.
 */
export async function applyOptOut({
  supabase,
  contactId,
  conversationId = null,
  text,
}: {
  supabase: Db;
  contactId: string;
  conversationId?: string | null;
  text: string | null;
}): Promise<{ matched: boolean; phrase: string | null }> {
  if (!text) return { matched: false, phrase: null };

  const { data, error } = await supabase.rpc("apply_opt_out_check", {
    p_contact_id: contactId,
    p_conversation_id: conversationId,
    p_text: text,
  });

  if (error) {
    console.error("[inbound] no pude evaluar el opt-out:", error.message);
    return { matched: false, phrase: null };
  }

  const result = data as { matched?: boolean; phrase?: string } | null;
  if (result?.matched) {
    console.log(`[inbound] contacto marcado como no contactar por "${result.phrase}"`);
  }

  return { matched: Boolean(result?.matched), phrase: result?.phrase ?? null };
}

/**
 * El mensaje entrante, tal como lo entiende el motor.
 *
 * Se re-exporta el del flow-engine en vez de mantener una copia: dos
 * definiciones identicas terminan separandose.
 */
export type { IncomingMessage };

/**
 * Palabras clave globales del workspace (suscribir / desuscribir).
 *
 * Devuelve true cuando la palabra se consumio: en ese caso no se evalua ningun
 * trigger, para que un "STOP" no dispare ademas un flow de bienvenida.
 */
export async function handleGlobalKeywords(
  supabase: Db,
  workspaceId: string,
  contactId: string,
  text: string | undefined,
): Promise<boolean> {
  if (!text) return false;

  const { data: workspace } = await supabase
    .from("workspaces")
    .select("global_keywords")
    .eq("id", workspaceId)
    .single();

  if (!workspace?.global_keywords) return false;

  const keywords = workspace.global_keywords as Array<{
    keyword: string;
    action?: string;
    flowId?: string;
  }>;

  const normalizedText = text.toLowerCase().trim();

  for (const kw of keywords) {
    if (normalizedText === kw.keyword.toLowerCase()) {
      if (kw.action === "unsubscribe") {
        await supabase.from("contacts").update({ is_subscribed: false }).eq("id", contactId);
        return true;
      }
      if (kw.action === "subscribe") {
        await supabase.from("contacts").update({ is_subscribed: true }).eq("id", contactId);
        return true;
      }
      return false;
    }
  }

  return false;
}

/**
 * Quien se hizo cargo de un mensaje entrante (Fase 3).
 *
 * Es la base de "un solo respondedor autonomo por mensaje": el agente de IA
 * solo puede actuar si NADIE reclamo el mensaje. `automation_paused` no es un
 * reclamo: significa que los flows no corren en esa conversacion, y el
 * silencio del agente lo gobierna su propio toggle (agent_enabled).
 */
export type InboundAutomationOutcome =
  | { claimed: false; reason: "no_trigger" | "automation_paused" }
  | { claimed: true; by: "global_keyword" }
  | { claimed: true; by: "flow_session"; flowId: string }
  | { claimed: true; by: "flow"; flowId: string; triggerId: string }
  /** Un flow arranco y fallo: igual reclama. El agente no rellena una corrida a medias. */
  | { claimed: true; by: "flow_error"; flowId: string };

/**
 * Evalua automatizaciones para un mensaje entrante: palabras clave globales
 * primero, despues los triggers de flow.
 *
 * Esto es lo que la Edge Function no podia hacer y por lo que la recepcion
 * volvio a la app: el motor de flows vive en Node y no se puede llamar desde
 * Deno. Un mensaje que entraba por ahi quedaba guardado pero no automatizaba
 * nada.
 *
 * Nunca lanza: una automatizacion que falla no puede tumbar la recepcion del
 * mensaje, que ya quedo guardado.
 */
export async function runInboundAutomation({
  supabase,
  channel,
  contactId,
  conversationId,
  isAutomationPaused,
  isFirstMessage,
  incomingMessage,
  lateConversationId,
  lateAccountId,
}: {
  supabase: Db;
  channel: Pick<ChannelRow, "id" | "workspace_id">;
  contactId: string;
  conversationId: string;
  isAutomationPaused: boolean;
  isFirstMessage: boolean;
  incomingMessage: IncomingMessage;
  lateConversationId?: string | null;
  lateAccountId?: string | null;
}): Promise<InboundAutomationOutcome> {
  // Alguien tomo la conversacion a mano: el bot no se mete.
  if (isAutomationPaused) return { claimed: false, reason: "automation_paused" };

  const handled = await handleGlobalKeywords(
    supabase,
    channel.workspace_id,
    contactId,
    incomingMessage.text,
  );
  if (handled) return { claimed: true, by: "global_keyword" };

  // Una conversacion parada en "Esperar respuesta" se retoma con ESTE mensaje,
  // matchee o no un trigger. Va antes del matcher: si no, la sesion solo
  // despertaria cuando algun trigger reclamara el mensaje, y el agente se
  // llevaria las respuestas que el flow estaba esperando.
  const waiting = await findWaitingSession(supabase, {
    contactId,
    channelId: channel.id,
  });
  if (waiting) {
    try {
      await resumeSession(supabase, waiting, {
        // Retomar no dispara un trigger nuevo: flow_started no se vuelve a anotar.
        triggerId: "",
        flowId: waiting.flow_id,
        channelId: channel.id,
        contactId,
        conversationId,
        workspaceId: channel.workspace_id,
        incomingMessage,
        lateConversationId: lateConversationId ?? undefined,
        lateAccountId: lateAccountId ?? undefined,
      });
    } catch (err) {
      console.error("[inbound] error retomando la sesion del flow:", err instanceof Error ? err.message : err);
    }
    return { claimed: true, by: "flow_session", flowId: waiting.flow_id };
  }

  const trigger = await matchTrigger(supabase, {
    channelId: channel.id,
    workspaceId: channel.workspace_id,
    conversationId,
    message: incomingMessage,
    isFirstMessage,
  });
  if (!trigger) return { claimed: false, reason: "no_trigger" };

  try {
    await executeFlow(supabase, {
      triggerId: trigger.id,
      flowId: trigger.flow_id,
      channelId: channel.id,
      contactId,
      conversationId,
      workspaceId: channel.workspace_id,
      incomingMessage,
      lateConversationId: lateConversationId ?? undefined,
      lateAccountId: lateAccountId ?? undefined,
    });
  } catch (err) {
    console.error("[inbound] error ejecutando el flow:", err);
    return { claimed: true, by: "flow_error", flowId: trigger.flow_id };
  }
  return { claimed: true, by: "flow", flowId: trigger.flow_id, triggerId: trigger.id };
}

/**
 * Guarda el eco de un saliente que salió fuera de la app (F2).
 *
 * Zernio dispara `message.sent` cuando alguien responde desde la app nativa de
 * Instagram, desde ManyChat o desde la app de WhatsApp Business. Hasta ahora la
 * app no se suscribía a ese evento y esos salientes solo aparecían al correr el
 * backfill del historial a mano. Ahora se guardan como `origin = 'external'`.
 *
 * - Busca la conversación local por su id de Zernio (`late_conversation_id`).
 *   Si no existe todavía es una conversación que EMPEZÓ EL NEGOCIO (escribió
 *   primero desde el celular, o una automatización de comentarios mandó el DM) y
 *   la persona todavía no contestó: se crea con `ensureZernioConversation`, con
 *   la persona que Zernio manda en `conversation`. Antes se descartaba y esa
 *   conversación no aparecía hasta que la persona respondiera. Sin `participantId`
 *   no hay a quién atarla y se saltea como antes.
 * - Deduplica por `platform_message_id`: si este saliente es el eco de un envío
 *   propio que ya guardamos (mismo id de Zernio), el índice único lo descarta y
 *   no se marca `external`.
 *
 * Nunca lanza: un fallo al guardar no puede voltear el webhook.
 */
export async function handleMessageSentEcho({
  supabase,
  channel,
  message,
  conversation: zernioConversation = null,
  account = null,
}: {
  supabase: Db;
  channel: Pick<ChannelRow, "id" | "workspace_id" | "platform">;
  message: {
    id?: string | null;
    conversationId?: string | null;
    platformMessageId?: string | null;
    direction?: string | null;
    text?: string | null;
    attachments?: unknown[] | null;
    sentAt?: string | null;
  };
  /** La persona del otro lado, como la manda Zernio en todos los webhooks de la bandeja. */
  conversation?: ZernioWebhookConversation | null;
  /** La cuenta nuestra (para el toque de un contacto que nace con este eco). */
  account?: TouchAccount | null;
}): Promise<{
  stored: boolean;
  reason?: string;
  messageId?: string | null;
  conversationId?: string;
  /** Los adjuntos normalizados, para que el receptor baje los archivos (F3). */
  items?: ChatAttachment[];
}> {
  // Solo ecos de salientes. Un `message.sent` con direction incoming no debería
  // pasar, pero si pasa no es un saliente y no se toca.
  if (message.direction && message.direction !== "outgoing") {
    return { stored: false, reason: "no es saliente" };
  }
  const lateConversationId = message.conversationId;
  if (!lateConversationId) return { stored: false, reason: "sin conversación" };

  // El saliente tambien se normaliza (F3): un audio que la operadora mando
  // desde la app de Instagram tiene que poder escucharse en la bandeja, y su
  // transcripcion le sirve al agente para no repetir lo que ya se dijo.
  const items = fromZernioAttachments(message.attachments ?? null);

  const { data: found } = await supabase
    .from("conversations")
    .select("id")
    .eq("channel_id", channel.id)
    .eq("late_conversation_id", lateConversationId)
    .maybeSingle();

  let conversation: { id: string } | null = found;
  if (!conversation) {
    if (!zernioConversation?.participantId) return { stored: false, reason: "conversación no encontrada" };
    conversation = await ensureZernioConversation({
      supabase,
      channel,
      lateConversationId,
      participant: zernioConversation,
      at: message.sentAt || new Date().toISOString(),
      preview: previewForMessage({ text: message.text ?? null, attachments: toAttachmentsColumn(items) }),
      messageId: message.id ?? null,
      account,
    });
    if (!conversation) return { stored: false, reason: "no pude crear la conversación" };
  }

  const { stored, id } = await insertMessage({
    supabase,
    conversationId: conversation.id,
    direction: "outbound",
    text: message.text ?? null,
    // Mismo espacio de ids que un envío propio: el id de Zernio en
    // platform_message_id (deduplica), el nativo de Meta aparte.
    platformMessageId: message.id ?? null,
    platformNativeMessageId: message.platformMessageId ?? null,
    attachments: toAttachmentsColumn(items),
    createdAt: message.sentAt || new Date().toISOString(),
    workspaceId: channel.workspace_id,
    origin: "external",
  });

  return { stored, messageId: id, conversationId: conversation.id, items };
}

/** La persona del otro lado de una conversacion, como la manda Zernio en sus webhooks de la bandeja. */
export interface ZernioWebhookConversation {
  id?: string | null;
  participantId?: string | null;
  participantName?: string | null;
  participantUsername?: string | null;
  participantPicture?: string | null;
  status?: string | null;
}

/**
 * Encuentra o crea la conversacion de Zernio de una persona que todavia no escribio:
 * una que empezo el negocio (el eco `message.sent` del primer mensaje) o que Zernio
 * avisa como nueva (`conversation.started`).
 *
 * - El contacto se resuelve con `upsertContactForSender` (la regla unica,
 *   `find_or_link_contact`): nunca por nombre. Sin tocar `last_interaction_at` de
 *   un contacto que ya existia, porque la persona no hizo nada todavia.
 * - Si esa persona ya tiene su conversacion en el canal (con otro id de Zernio, o
 *   sin id), se usa esa y se completa el id si faltaba. No se reabre ni se mueve.
 * - Si no, se crea con `upsertConversation` sin no leidos: un mensaje nuestro no
 *   es uno para leer. Pasa por las reglas de asignacion como cualquier
 *   conversacion nueva.
 *
 * - Si el contacto NACE aca, queda con su origen: un toque "chat iniciado fuera del
 *   sistema" (`recordExternalStartTouch`), y se encola el vinculo con sus comentarios.
 *   Sin eso quedaba sin ningun toque, y su primer DM real tampoco lo dejaba.
 *
 * No dispara automatizaciones ni el agente. Devuelve null si no se pudo.
 */
export async function ensureZernioConversation({
  supabase,
  channel,
  lateConversationId,
  participant,
  at,
  preview,
  messageId = null,
  account = null,
}: {
  supabase: Db;
  channel: Pick<ChannelRow, "id" | "workspace_id" | "platform">;
  lateConversationId: string;
  participant: ZernioWebhookConversation;
  at: string;
  preview: string;
  /** El id de Zernio del mensaje del negocio que la empezo, si lo hay (queda en el toque). */
  messageId?: string | null;
  /** La cuenta nuestra (queda en el toque). */
  account?: TouchAccount | null;
}): Promise<{ id: string } | null> {
  const participantId = participant.participantId;
  if (!participantId) return null;

  const contact = await upsertContactForSender({
    supabase: supabase as unknown as SupabaseClient,
    channel,
    senderId: participantId,
    senderName: fallbackContactName(participant.participantName, participant.participantUsername, participantId),
    senderPicture: participant.participantPicture || null,
    senderUsername: participant.participantUsername || null,
    interactionAt: at,
    stampExisting: false,
  });
  if (!contact) return null;

  if (!contact.existed) {
    await recordExternalStartTouch(supabase, {
      workspaceId: channel.workspace_id,
      contactId: contact.contactId,
      platform: channel.platform,
      lateConversationId,
      occurredAt: at,
      messageId,
      account,
    });
  }

  const { data: existing } = await supabase
    .from("conversations")
    .select("id")
    .eq("channel_id", channel.id)
    .eq("contact_id", contact.contactId)
    .maybeSingle();

  if (existing) {
    await supabase
      .from("conversations")
      .update({ late_conversation_id: lateConversationId })
      .eq("id", existing.id)
      .is("late_conversation_id", null);
    return { id: existing.id };
  }

  const created = await upsertConversation({
    supabase,
    channel,
    contactId: contact.contactId,
    externalConversationId: lateConversationId,
    preview,
    at,
    incrementUnread: false,
  });
  return created ? { id: created.id } : null;
}
