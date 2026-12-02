/**
 * Un mensaje de WhatsApp que llega TARDE al receptor, o que ya teniamos.
 *
 * Al reconectar un numero, WhatsApp vuelve a mandar mensajes viejos. Antes cada uno
 * pasaba por el camino de un mensaje en vivo: sumaba un «no leido», reabria el chat,
 * lo subia arriba de la lista con un texto viejo y volvia a disparar automatizaciones
 * y el agente (aunque el mensaje no se guardara dos veces).
 *
 * - Uno que ya esta guardado no hace nada (`whatsappMessageAlreadyStored`).
 * - Uno tardio que no teniamos se guarda como historia, con su fecha real, por el
 *   mismo camino que la importacion (`saveHistoricChat`), y el chat queda «no leido»
 *   solo si ese mensaje es el ultimo y nadie le contesto (`note_late_inbound`, 00544).
 *
 * Nada de esto dispara automatizaciones, el agente, toques de atribucion, la pausa de
 * secuencias ni la deteccion de «no contactar»: es historia.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { applyConversationRules } from "@/lib/conversations/assignment";
import type { WhatsappSender } from "@/lib/whatsapp-sender";
import type { ChatImportPlan, ImportedMessage } from "./import-chat";
import { saveHistoricChat, type HistoricChannel } from "./run-import";

type Db = SupabaseClient<Database>;

/**
 * ¿Ese mensaje ya esta guardado en alguna conversacion de ESTE canal? Ante un error de
 * la base dice que no: el mensaje sigue su camino y el indice unico evita duplicarlo.
 */
export async function whatsappMessageAlreadyStored(
  service: Db,
  channel: Pick<HistoricChannel, "id" | "workspace_id">,
  platformMessageId: string,
): Promise<boolean> {
  try {
    const { data, error } = await service
      .from("messages")
      .select("id, conversations!inner(channel_id)")
      .eq("workspace_id", channel.workspace_id)
      .eq("platform_message_id", platformMessageId)
      .eq("conversations.channel_id", channel.id)
      .limit(1);
    if (error) {
      console.error("[whatsapp-late] no pude mirar si el mensaje ya estaba:", error.message);
      return false;
    }
    return (data ?? []).length > 0;
  } catch (err) {
    console.error("[whatsapp-late] no pude mirar si el mensaje ya estaba:", err instanceof Error ? err.message : err);
    return false;
  }
}

/**
 * Deja la conversacion «no leida» y abierta si el ultimo mensaje es uno de estos
 * entrantes (00544). Devuelve cuantos sumo. Nunca lanza: lo peor es un no leido menos.
 */
export async function noteLateInbound(service: Db, conversationId: string, platformMessageIds: string[]): Promise<number> {
  if (platformMessageIds.length === 0) return 0;
  try {
    const { data, error } = await service.rpc("note_late_inbound", {
      p_conversation_id: conversationId,
      p_platform_message_ids: platformMessageIds,
    });
    if (error) {
      console.error("[whatsapp-late] no pude marcar el no leido:", error.message);
      return 0;
    }
    return typeof data === "number" ? data : 0;
  } catch (err) {
    console.error("[whatsapp-late] no pude marcar el no leido:", err instanceof Error ? err.message : err);
    return 0;
  }
}

export interface SavedLateMessage {
  conversationId: string;
  contactId: string;
  /** El id de la fila, si se guardo ahora (para bajar la media). */
  messageId: string | null;
  unreadAdded: number;
}

/**
 * Guarda los mensajes de un chat como historia y decide el no leido. Si la conversacion
 * nacio con esto y quedo esperando respuesta, corren las reglas de asignacion (es un
 * lead esperando). Lo usan el receptor y la recuperacion del hueco.
 */
export async function saveLateChat(
  service: Db,
  channel: HistoricChannel,
  plan: ChatImportPlan,
  now: Date,
): Promise<(SavedLateMessage & { messages: number; createdConversation: boolean }) | null> {
  const saved = await saveHistoricChat(service, channel, plan, now);
  if (!saved) return null;
  const unreadAdded = await noteLateInbound(service, saved.conversationId, saved.newInboundIds);
  if (saved.createdConversation && unreadAdded > 0) {
    await applyConversationRules(service, {
      workspaceId: channel.workspace_id,
      conversationId: saved.conversationId,
    });
  }
  return {
    conversationId: saved.conversationId,
    contactId: saved.contactId,
    messageId: null,
    unreadAdded,
    messages: saved.messages,
    createdConversation: saved.createdConversation,
  };
}

/** Un solo mensaje tardio que llego por el webhook. null si no se pudo resolver el contacto. */
export async function saveLateWhatsappMessage(
  service: Db,
  input: {
    channel: HistoricChannel;
    sender: WhatsappSender;
    name: string;
    message: ImportedMessage;
    preview: string;
    now: Date;
  },
): Promise<SavedLateMessage | null> {
  const plan: ChatImportPlan = {
    sender: input.sender,
    name: input.name,
    messages: [input.message],
    lastAt: input.message.createdAt,
    preview: input.preview,
  };
  const saved = await saveLateChat(service, input.channel, plan, input.now);
  if (!saved) return null;

  let messageId: string | null = null;
  if (saved.messages > 0) {
    const { data } = await service
      .from("messages")
      .select("id")
      .eq("conversation_id", saved.conversationId)
      .eq("platform_message_id", input.message.platformMessageId)
      .maybeSingle();
    messageId = (data as { id: string } | null)?.id ?? null;
  }
  return { conversationId: saved.conversationId, contactId: saved.contactId, messageId, unreadAdded: saved.unreadAdded };
}
