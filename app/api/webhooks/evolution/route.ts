/**
 * Receptor de los webhooks de Evolution API (WhatsApp por Baileys).
 *
 * Evolution manda estos eventos que nos importan:
 * - messages.upsert: mensaje nuevo, del lead o mandado desde el celular (o de un grupo activado)
 * - connection.update: la sesion se abrio, se esta abriendo o se cayo
 * - call: una llamada (00258)
 * - group-participants.update: alguien entro o salio de un grupo (Grupos de WhatsApp, 00280)
 * - messages.delete / messages.edited: un mensaje se borro "para todos" (00356; ver lib/messages/revoke.ts)
 * - messages.update: un mensaje nuestro le llego o lo leyo (00558; ver lib/messages/receipts.ts)
 *
 * Autenticacion: esta URL es publica, asi que se exige el header
 * x-webhook-token, el mismo que se configura al crear la instancia
 * (lib/evolution-client.ts). Sin eso, cualquiera que descubra la URL podria
 * inyectar mensajes falsos en la bandeja.
 *
 * Desde la Fase 3 los mensajes de todos los canales se guardan en la tabla
 * local, siempre (ya no hay interruptor). Lo que sigue distinguiendo a WhatsApp
 * es de donde se LEE: Evolution no tiene una API donde vivan los mensajes, asi
 * que nuestra base es la fuente de verdad del hilo (en Instagram la bandeja se
 * lo sigue pidiendo a Zernio).
 */

import { NextRequest, NextResponse } from "next/server";
import { after } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { collectSentSticker } from "@/lib/stickers/library";
import { callLabel, parseCallEvent, type ParsedCallEvent } from "@/lib/whatsapp-calls/event";
import { notifyMissedCall } from "@/lib/whatsapp-calls/notify";
import { upsertContactForSender } from "@/lib/inbox-sync";
import { touchAccountOf } from "@/lib/inbox/accounts";
import { refreshWhatsappIdentity } from "@/lib/whatsapp-identity";
import { previewForMessage } from "@/lib/message-preview";
import { hasDownloadableMedia, toAttachmentsColumn } from "@/lib/messages/attachments";
import { describeWhatsappMessage, storeEvolutionMedia, whatsappWebMessage } from "@/lib/evolution-media";
import { afterMediaStored } from "@/lib/chat-media/after-stored";
import { fromBaileysMessage, recordInboundTouch } from "@/lib/contacts/touch-inbound";
import { adOriginOfBaileys, buildOriginContext } from "@/lib/messages/origin-context";
import { inheritedContentContext, resolveInboundOriginExtras } from "@/lib/attribution/inbound-origin";
import { getEvolutionConfig } from "@/lib/evolution-config";
import { fetchProfilePictureUrl } from "@/lib/evolution-client";
import { maybeStoreContactAvatar } from "@/lib/contacts/avatar";
import { resolveWhatsappSender, type WhatsappMessageKey, type WhatsappSender } from "@/lib/whatsapp-sender";
import { handleWhatsappReaction, parseBaileysReaction } from "@/lib/messages/reactions-inbound";
import { parseBaileysPollVote } from "@/lib/messages/poll-votes";
import { parseWhatsappRevoke, protocolMessageOf, revokeSource } from "@/lib/messages/revoke";
import { markMessageDeletedForEveryone } from "@/lib/messages/revoke-inbound";
import { groupReceipts, parseEvolutionReceipts, receiptTime } from "@/lib/messages/receipts";
import { recordMessageReceipts } from "@/lib/messages/receipts-record";
import { withKnownLid } from "@/lib/whatsapp-known-lid";
import { groupJidOfMessage, parseGroupParticipantsEvent, parseGroupsUpdateEvent } from "@/lib/whatsapp-groups/parse";
import { ensureInboxGroup, handleGroupMessage, handleGroupParticipants, handleGroupsUpdate } from "@/lib/whatsapp-groups/inbound";
import {
  describeAttachment,
  extractText,
  messageTimestamp,
} from "@/lib/evolution-message";
import { constantTimeEquals } from "@/lib/crypto";
import { getEvolutionWebhookToken } from "@/lib/evolution-config";
import {
  applyOptOut,
  pauseSequencesOnReply,
  claimWebhookEvent,
  insertMessage,
  runInboundAutomation,
  upsertConversation,
  type ChannelRow,
} from "@/lib/inbound";
import { maybeScheduleAgentTurn } from "@/lib/agent/dispatch";
import { discardPendingDrafts, supersedePendingDrafts } from "@/lib/agent/drafts/lifecycle";
import { AUTO_DISCARD } from "@/lib/agent/drafts/types";
import { UNKNOWN_WHATSAPP_NAME } from "@/lib/contacts/anonymous";
import { readTextCapped } from "@/lib/http/read-capped";
import { classifyInboundTiming } from "@/lib/whatsapp-history/late-message";
import { saveLateWhatsappMessage, whatsappMessageAlreadyStored } from "@/lib/whatsapp-history/late-inbound";
import { scheduleWhatsappGapSync } from "@/lib/whatsapp-history/gap-sync";

interface EvolutionPayload {
  event?: string;
  instance?: string;
  /** La hora del aviso (Evolution la pone en todos los eventos). */
  date_time?: string;
  data?: {
    key?: WhatsappMessageKey & { fromMe?: boolean; id?: string };
    pushName?: string;
    message?: Record<string, unknown>;
    messageType?: string;
    messageTimestamp?: number | string;
    state?: string;
    statusReason?: number;
  };
}

type Db = Awaited<ReturnType<typeof createServiceClient>>;

/** "MESSAGES_UPSERT" y "messages.upsert" son el mismo evento segun la version. */
function normalizeEvent(event: string | undefined): string {
  return (event ?? "").toLowerCase().replace(/_/g, ".");
}

export async function POST(request: NextRequest) {
  try {
    return await handleWebhook(request);
  } catch (err) {
    // Nunca se devuelve el detalle: quien llama es un endpoint publico.
    console.error("[evolution] error procesando el webhook:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

async function handleWebhook(request: NextRequest) {
  // El token es por workspace (F4), asi que primero hay que saber de que
  // workspace es este mensaje, y eso sale de la instancia que viene en el
  // cuerpo. Leer el cuerpo antes de validar no abre nada: lo unico que se hace
  // con el es buscar un canal por su nombre de instancia, y sin token valido
  // no se procesa ni se escribe nada.
  // Tope antes de leerlo entero (y antes de la firma): un pedido enorme sin firma no llega a memoria.
  const body = await readTextCapped(request, 25_000_000);
  if (body === null) return NextResponse.json({ error: "Pedido demasiado grande" }, { status: 413 });
  let payload: EvolutionPayload;
  try {
    payload = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "JSON invalido" }, { status: 400 });
  }

  const instance = payload.instance;
  if (!instance) {
    return NextResponse.json({ ok: true, skipped: "sin instancia" });
  }

  const supabase = await createServiceClient();

  const { data: channel } = await supabase
    .from("channels")
    .select("*")
    .eq("evolution_instance", instance)
    .maybeSingle();

  // Vault del workspace del canal y, si no hay, la variable de entorno: es el
  // camino que deja a WhatsApp funcionando igual que antes mientras la clave
  // no se haya movido. Sin canal conocido queda el token del entorno, que es
  // lo que se validaba siempre.
  const expected = await getEvolutionWebhookToken(supabase, channel?.workspace_id ?? null);
  // Una instancia que no es nuestra y sin token del entorno contra el cual mirarla: no hay nada que proteger (no se
  // procesa ni se escribe nada), asi que se ignora con 200. Con un 500, Evolution reintentaba cada aviso 10 veces
  // (pasó el 8/11/2026 con una conexión vieja del mismo número que seguía apuntando acá).
  if (!channel && !expected) {
    return NextResponse.json({ ok: true, skipped: "instancia desconocida" });
  }
  if (!expected) {
    console.error("[evolution] no hay token de webhook ni en Vault ni en el entorno");
    return NextResponse.json({ error: "Webhook no configurado" }, { status: 500 });
  }

  const provided = request.headers.get("x-webhook-token");
  if (!provided || !constantTimeEquals(provided, expected)) {
    return NextResponse.json({ error: "Token invalido" }, { status: 401 });
  }

  // El mismo Evolution puede estar compartido con otro sistema: una instancia
  // que no es nuestra se ignora sin ruido, no es un error.
  if (!channel) {
    return NextResponse.json({ ok: true, skipped: "instancia desconocida" });
  }

  const event = normalizeEvent(payload.event);

  // Es una sola escritura y no dispara nada: se resuelve en el momento.
  if (event === "connection.update") {
    return handleConnectionUpdate(supabase, channel, payload);
  }

  // Llamadas de WhatsApp (00258): Evolution no las puede atender, solo avisa. Quedan en el
  // hilo y una perdida avisa al responsable. No es un mensaje.
  if (event === "call") {
    const call = parseCallEvent(payload.data);
    // `parseCallEvent` ya prefiere el telefono real (callerPn) a un @lid; si solo hay
    // @lid, la llamada igual se registra en su conversacion.
    const caller = call ? resolveWhatsappSender({ remoteJid: call.fromJid }) : null;
    if (!call || !caller) return NextResponse.json({ ok: true, skipped: "llamada sin remitente utilizable" });
    after(async () => {
      try {
        await processCall(supabase, channel, call, caller);
      } catch (err) {
        console.error("[evolution] error procesando la llamada:", err instanceof Error ? err.message : err);
      }
    });
    return NextResponse.json({ ok: true, queued: "call" });
  }

  // Quien entra o sale de un grupo (Grupos de WhatsApp, 00280). Solo cuenta para los grupos activados; nunca es
  // un mensaje. Evolution lo nombra con guion ("group-participants.update").
  if (event === "group-participants.update" || event === "group.participants.update") {
    const groupEvent = parseGroupParticipantsEvent(payload.data);
    if (!groupEvent) return NextResponse.json({ ok: true, skipped: "aviso de grupo ilegible" });
    after(async () => {
      try {
        await handleGroupParticipants(supabase, channel, groupEvent);
      } catch (err) {
        console.error("[evolution] error procesando los miembros del grupo:", err instanceof Error ? err.message : err);
      }
    });
    return NextResponse.json({ ok: true, queued: "group-participants" });
  }

  // Un grupo nuevo o un cambio de nombre, permisos o comunidad (00344). Solo actualiza los grupos ya guardados.
  if (event === "groups.upsert" || event === "groups.update" || event === "group.update") {
    const updates = parseGroupsUpdateEvent(payload.data);
    if (updates.length === 0) return NextResponse.json({ ok: true, skipped: "aviso de grupo ilegible" });
    after(async () => {
      try {
        await handleGroupsUpdate(supabase, channel, updates);
      } catch (err) {
        console.error("[evolution] error procesando el cambio de grupo:", err instanceof Error ? err.message : err);
      }
    });
    return NextResponse.json({ ok: true, queued: "groups-update" });
  }

  // Que un mensaje nuestro le llego o lo leyo (00558, las tildes de la bandeja). No es un mensaje: solo marca la fila,
  // sin automatizaciones ni agente. Es idempotente (la base solo avanza), asi que no pasa por `claimWebhookEvent`.
  if (event === "messages.update") {
    const receipts = parseEvolutionReceipts(payload.data);
    if (receipts.length === 0) return NextResponse.json({ ok: true, skipped: "aviso sin entrega ni lectura" });
    const at = receiptTime(payload.date_time);
    after(async () => {
      const groups = groupReceipts(receipts);
      for (const kind of ["delivered", "read"] as const) {
        const ids = groups[kind];
        if (!ids?.length) continue;
        await recordMessageReceipts(supabase, { workspaceId: channel.workspace_id, channelId: channel.id, platformIds: ids, kind, at });
      }
    });
    return NextResponse.json({ ok: true, queued: "receipts" });
  }

  // Un mensaje borrado "para todos" (00356). No es un mensaje: marca la fila borrada y el camino termina aca. En la
  // 2.3.7 llega por `messages.delete` y por `messages.edited` (el protocolMessage); si llegara por `messages.upsert`
  // tambien se ataja aca, ANTES de los grupos y del camino de los mensajes: si no, entraria como un mensaje vacio.
  if (event === "messages.delete" || event === "messages.edited" || event === "messages.upsert") {
    const revoke = parseWhatsappRevoke(event, payload.data);
    if (revoke) {
      const marked = await markMessageDeletedForEveryone(supabase, {
        workspaceId: channel.workspace_id,
        channelId: channel.id,
        platformMessageId: revoke.targetId,
        source: revokeSource(revoke, payload.data?.key?.fromMe === true),
      });
      return NextResponse.json({ ok: true, handled: "revoke", marked });
    }
    // Una edicion u otro aviso del protocolo (mensajes temporales, sincronizacion): tampoco es un mensaje.
    if (event !== "messages.upsert") {
      return NextResponse.json({ ok: true, skipped: event === "messages.edited" ? "edicion" : "borrado ilegible" });
    }
    if (protocolMessageOf(payload.data?.message)) {
      return NextResponse.json({ ok: true, skipped: "mensaje del protocolo" });
    }
  }

  if (event !== "messages.upsert") {
    return NextResponse.json({ ok: true, skipped: event || "sin evento" });
  }

  // Un mensaje de un GRUPO: todos los grupos del numero van a la bandeja (8/11/2026). Uno que no estaba guardado se
  // suma en el momento (leyendo su nombre y su comunidad de WhatsApp, despues de responder). No es una conversacion
  // con un lead: no pasa por el agente, ni por los flujos de mensajes, ni suma a la bandeja privada.
  const groupJid = groupJidOfMessage(payload.data?.key);
  if (groupJid) {
    const groupMessageId = payload.data?.key?.id ?? null;
    const claimedGroup = await claimWebhookEvent(supabase, groupMessageId ? `evolution:${channel.id}:${groupJid}:${groupMessageId}` : null);
    if (!claimedGroup) return NextResponse.json({ ok: true, skipped: "evento repetido" });
    after(async () => {
      try {
        const group = await ensureInboxGroup(supabase, channel, groupJid);
        if (!group) return;
        await handleGroupMessage(supabase, channel, group, payload.data ?? {});
      } catch (err) {
        console.error("[evolution] error procesando el mensaje del grupo:", err instanceof Error ? err.message : err);
      }
    });
    return NextResponse.json({ ok: true, queued: "group-message" });
  }

  // Quien es la otra persona: su telefono o, si WhatsApp no lo comparte, su @lid.
  // Antes un @lid se descartaba aca ("sin telefono utilizable") y esa conversacion
  // nunca entraba al sistema. Grupos, estados y canales siguen afuera: no son un lead.
  const resolved = resolveWhatsappSender(payload.data?.key);
  if (!resolved) {
    return NextResponse.json({ ok: true, skipped: "no es una conversacion con una persona" });
  }
  const sender = await withKnownLid(supabase, channel, resolved);

  // Una reaccion NO es un mensaje (A3): se guarda aparte y el camino termina aca. Si siguiera, entraria como un
  // entrante vacio, sumaria un no leido y le daria turno al flow o al agente por algo que nadie dijo.
  const reaction = parseBaileysReaction(payload.data?.message);
  if (reaction) {
    const outcome = await handleWhatsappReaction(supabase, channel, {
      senderId: sender.id,
      reaction,
      fromMe: payload.data?.key?.fromMe === true,
    });
    return NextResponse.json({ ok: true, handled: "reaction", outcome });
  }

  // Un voto de encuesta tampoco es un mensaje: antes entraba como un entrante vacio «📊 Encuesta» (no leido,
  // flujos, agente). En un chat privado no dispara nada: los disparadores de encuestas son de grupos.
  if (parseBaileysPollVote(payload.data?.message)) {
    return NextResponse.json({ ok: true, skipped: "voto de encuesta" });
  }

  const messageId = payload.data?.key?.id ?? null;
  const claimed = await claimWebhookEvent(
    supabase,
    messageId ? `evolution:${channel.id}:${messageId}` : null,
  );
  if (!claimed) {
    return NextResponse.json({ ok: true, skipped: "evento repetido" });
  }

  // Se responde 200 y se procesa despues: resolver el contacto y correr el flow
  // (que manda mensajes y puede llamar a un modelo de IA) no puede pasar antes
  // de contestarle a Evolution.
  after(async () => {
    try {
      await processMessage(supabase, channel, payload, sender);
    } catch (err) {
      console.error("[evolution] error procesando el mensaje:", err);
    }
  });

  return NextResponse.json({ ok: true, queued: true });
}

/**
 * Un evento de llamada: el contacto y la conversacion por el camino de
 * siempre, la transicion en la base (`record_whatsapp_call`, atomica) y, si la
 * llamada RECIEN quedo sin atender, un no leido, el preview y el aviso.
 */
async function processCall(supabase: Db, channel: ChannelRow, call: ParsedCallEvent, caller: WhatsappSender) {
  const sender = await withKnownLid(supabase, channel, caller);
  const contact = await upsertContactForSender({
    supabase,
    channel,
    senderId: sender.id,
    senderName: sender.phone ?? UNKNOWN_WHATSAPP_NAME,
    senderUsername: sender.phone,
    senderPicture: null,
    senderPhone: sender.phone,
    interactionAt: call.at,
  });
  if (!contact) {
    console.error("[evolution] no pude resolver el contacto de la llamada");
    return;
  }

  // Sin tocar el preview ni los no leidos todavia: eso solo si nadie atiende.
  const { data: existing } = await supabase
    .from("conversations")
    .select("id")
    .eq("channel_id", channel.id)
    .eq("contact_id", contact.contactId)
    .maybeSingle();
  const conversationId =
    existing?.id ??
    (
      await upsertConversation({
        supabase,
        channel,
        contactId: contact.contactId,
        preview: `📞 ${callLabel({ status: "ringing", isVideo: call.isVideo })}`,
        at: call.at,
        incrementUnread: false,
      })
    )?.id;
  if (!conversationId) return;

  const { data, error } = await supabase.rpc("record_whatsapp_call", {
    p_workspace_id: channel.workspace_id,
    p_channel_id: channel.id,
    p_conversation_id: conversationId,
    p_call_id: call.callId,
    p_is_video: call.isVideo,
    p_event: call.event,
    p_at: call.at,
  });
  if (error) {
    console.error("[evolution] no pude registrar la llamada:", error.message);
    return;
  }
  const result = (data ?? {}) as { status?: string; became_unanswered?: boolean };
  if (!result.became_unanswered || !result.status) return;

  const label = callLabel({ status: result.status, isVideo: call.isVideo });
  await supabase.rpc("increment_unread", { conv_id: conversationId, preview: `📞 ${label}` });
  await notifyMissedCall(supabase, { workspaceId: channel.workspace_id, conversationId, contactId: contact.contactId, label });
}

async function handleConnectionUpdate(
  supabase: Db,
  channel: ChannelRow,
  payload: EvolutionPayload,
) {
  const state = payload.data?.state;
  const now = new Date().toISOString();

  if (state === "open") {
    // Volvio despues de estar caido: se busca lo que falto (00544). Se fija desde
    // cuando ANTES de marcarlo conectado y de que entren los mensajes nuevos.
    if (channel.connection_status !== "connected") {
      await scheduleWhatsappGapSync(supabase, channel);
    }
    await supabase
      .from("channels")
      .update({
        connection_status: "connected",
        is_active: true,
        last_connected_at: now,
        last_error: null,
        // Se limpia para que la proxima caida vuelva a avisar a los admins
        // (el aviso lo manda /api/cron/whatsapp-health).
        disconnected_notified_at: null,
      })
      .eq("id", channel.id);
    // Varios numeros: el canal pasa a llamarse por su numero ("WhatsApp +54..."). Nunca lanza.
    const config = await getEvolutionConfig(supabase, channel.workspace_id);
    if (config) await refreshWhatsappIdentity(supabase, config, channel);
  } else if (state === "close") {
    // 401 es "cerraron la sesion desde el telefono": no alcanza con esperar,
    // hay que volver a escanear el QR.
    const reason =
      payload.data?.statusReason === 401
        ? "Se cerró la sesión desde el teléfono. Hay que volver a escanear el QR."
        : "WhatsApp se desconectó.";
    await supabase
      .from("channels")
      .update({ connection_status: "disconnected", last_error: reason })
      .eq("id", channel.id);
  } else if (state === "refused") {
    // Evolution corta despues de N codigos QR sin escanear y avisa con "refused". Sin esto el canal quedaba
    // "Conectando" para siempre, y la unica salida es generar un QR nuevo.
    await supabase
      .from("channels")
      .update({
        connection_status: "disconnected",
        last_error: "El código QR venció sin escanearse. Tocá Reconectar para generar uno nuevo.",
      })
      .eq("id", channel.id);
  } else if (state === "connecting") {
    await supabase
      .from("channels")
      .update({ connection_status: "connecting" })
      .eq("id", channel.id);
  }

  return NextResponse.json({ ok: true, state: state ?? null });
}

async function processMessage(
  supabase: Db,
  channel: ChannelRow,
  payload: EvolutionPayload,
  sender: WhatsappSender,
) {
  const data = payload.data;
  const messageId = data?.key?.id ?? null;
  const fromMe = data?.key?.fromMe === true;

  const text = extractText(data?.message);

  // Los adjuntos, normalizados y todavia sin archivo (F1, F4). WhatsApp manda
  // la media cifrada, asi que aca solo salen los metadatos: el archivo se le
  // pide a Evolution mas abajo.
  const attachments = describeWhatsappMessage(data?.message);
  const attachmentsColumn = toAttachmentsColumn(attachments);

  const preview =
    previewForMessage({ text, attachments: attachmentsColumn }) ||
    describeAttachment(data?.messageType) ||
    "";
  const at = messageTimestamp(data?.messageTimestamp);

  // ── Reconectar sin repetir (00544) ────────────────────────────────────────
  // Al reconectar, WhatsApp vuelve a mandar mensajes viejos. El registro de eventos
  // solo recuerda 48 horas, asi que un mensaje que ya tenemos puede volver a pasar:
  // antes sumaba un no leido, reabria el chat y volvia a disparar los bots aunque no
  // se guardara dos veces. Ahora uno que ya esta no hace nada. El eco EN VIVO de un
  // envio nuestro sigue el camino de siempre (descarta los borradores pendientes).
  const timing = classifyInboundTiming(at, new Date());
  if (messageId && (timing === "late" || !fromMe)) {
    if (await whatsappMessageAlreadyStored(supabase, channel, messageId)) return;
  }
  // Uno viejo que no teniamos (llego mientras el numero estaba desconectado) es
  // historia: se guarda con su fecha, sin bots, y solo queda «no leido» si es el
  // ultimo del chat y nadie le contesto.
  if (timing === "late" && messageId) {
    await processLateMessage(supabase, channel, payload, sender, {
      messageId,
      fromMe,
      text,
      attachments,
      attachmentsColumn,
      preview,
      at,
    });
    return;
  }

  const contact = await upsertContactForSender({
    supabase,
    channel,
    // El telefono o, si WhatsApp no lo comparte, el @lid: es la identidad de esta
    // persona en el canal y a donde se le contesta.
    senderId: sender.id,
    // Si el mensaje salio de nuestro telefono, pushName es nuestro nombre, no
    // el del lead: se usa el numero antes que ensuciar la ficha. Sin numero (un
    // @lid), un nombre generico que la persona puede cambiar.
    senderName: (!fromMe && data?.pushName) || sender.phone || UNKNOWN_WHATSAPP_NAME,
    senderUsername: sender.phone,
    senderPicture: null,
    // El telefono es la clave fuerte de deduplicacion: si este lead ya escribio
    // por Instagram y alguien le cargo el numero, se vincula al mismo contacto
    // en vez de crear uno nuevo (find_or_link_contact, migracion 00025). Con un
    // @lid no hay telefono: el contacto se identifica por el canal.
    senderPhone: sender.phone,
    interactionAt: at,
  });

  if (!contact) {
    console.error("[evolution] no pude resolver el contacto del mensaje");
    return;
  }

  const conversation = await upsertConversation({
    supabase,
    channel,
    contactId: contact.contactId,
    preview,
    at,
    incrementUnread: !fromMe,
  });

  if (!conversation) return;

  // Lo que se manda desde el celular tambien se guarda: si la operadora contesta
  // por WhatsApp Web o desde el telefono, el hilo de la bandeja tiene que
  // mostrarlo. El indice unico (conversation_id, platform_message_id) evita
  // duplicar el eco del mensaje que ya guardamos al enviarlo desde la app.
  //
  // No pasa por persistInboundMessage, que es solo para entrantes y ademas
  // consulta el interruptor: este insert cubre las dos direcciones, y para
  // WhatsApp esta tabla es la unica fuente del hilo. Apagar el guardado aca no
  // seria "no guardar", seria vaciar la bandeja.
  // El adjunto se guarda SIEMPRE que haya uno, con o sin caption (F4). Hasta
  // ahora era `attachments: text ? null : data.message`, y como `extractText`
  // devuelve el `caption` de una imagen, **una foto con texto se guardaba sin
  // la foto**: la media se perdia sin que nada lo indicara.
  // Extra I, F35: la respuesta a un DM de una automatización con pieza la hereda. Se resuelve ANTES de guardar para
  // que `origin_context` quede completo; no lanza.
  const baseOrigin = fromMe ? null : buildOriginContext({ platform: channel.platform, baileysMessage: data?.message ?? null });
  const extras = fromMe
    ? { storyPiece: null, inherited: null }
    : await resolveInboundOriginExtras(supabase, {
        workspaceId: channel.workspace_id,
        conversationId: conversation.id,
        platform: channel.platform,
        storyId: null,
        baseOriginContext: baseOrigin,
      });
  const inserted = await insertMessage({
    supabase,
    conversationId: conversation.id,
    direction: fromMe ? "outbound" : "inbound",
    text,
    platformMessageId: messageId,
    attachments: attachmentsColumn,
    createdAt: at,
    workspaceId: channel.workspace_id,
    // El eco de un envío desde el teléfono es un saliente externo (F2). Si el
    // insert propio ya guardó este id, el índice único lo descarta.
    origin: fromMe ? "external" : null,
    // De donde vino un ENTRANTE: el anuncio de "clic a WhatsApp" (`externalAdReply`) y el mensaje citado.
    // Lista blanca; guardarlo nunca frena el mensaje (Extra L, F19).
    originContext: fromMe ? null : buildOriginContext({ platform: channel.platform, baileysMessage: data?.message ?? null, content: inheritedContentContext(extras.inherited) }),
  });

  // ── El toque de atribución (F85) ──────────────────────────────────────────
  // Solo los ENTRANTES: lo que sale desde el teléfono no es el lead escribiendo.
  // Va después de guardar el mensaje y no puede tumbar el webhook: la función
  // atrapa todo. Si el mensaje vino de un anuncio de "clic a WhatsApp", los
  // datos están en `contextInfo.externalAdReply` del mensaje crudo de Baileys.
  if (!fromMe) {
    try {
      await recordInboundTouch(supabase, {
        workspaceId: channel.workspace_id,
        contactId: contact.contactId,
        conversationId: conversation.id,
        platform: channel.platform,
        contactExisted: contact.existed,
        messageAt: new Date(at),
        platformMessageId: messageId,
        messageId: inserted.id ?? null,
        referral: fromBaileysMessage(data?.message),
        inherited: extras.inherited,
        account: touchAccountOf(channel),
      });
    } catch (err) {
      // Cinturón de seguridad: la función ya atrapa todo, pero el lead no se
      // queda sin su flow por una estadística.
      console.error("[evolution] el toque de atribución falló:", err instanceof Error ? err.message : err);
    }
  }

  // ── La media, adentro (F4) ────────────────────────────────────────────────
  // WhatsApp borra la media de su servidor pasado un tiempo, asi que se pide
  // ahora y no en la cola. Va en el after() que ya respondio 200, y
  // storeEvolutionMedia nunca lanza: un archivo que no se pudo traer queda con
  // su motivo en la burbuja.
  if (inserted.stored && inserted.id) {
    await storeMessageMedia(supabase, channel, {
      conversationId: conversation.id,
      messageId: inserted.id,
      data,
      attachments,
      fromMe,
    });
  }

  // Modo borrador (Bloque 2c). Un mensaje del lead deja viejo al borrador
  // pendiente (se reemplaza); uno que la operadora mando desde el celular es
  // una respuesta real por otro lado (se descarta): aprobar despues el
  // borrador le mandaria al lead dos respuestas.
  if (fromMe) {
    await discardPendingDrafts(supabase, conversation.id, { reason: AUTO_DISCARD.answeredElsewhere, decidedBy: null });
  } else {
    await supersedePendingDrafts(supabase, conversation.id);
  }

  // Lo que escribimos nosotros no se evalua: ni marca opt-out ni dispara flows.
  if (fromMe) return;

  // Ese mensaje ya estaba (otra entrega le gano por milisegundos): no se vuelve a
  // evaluar ni a darle turno a los bots.
  if (inserted.duplicate) return;

  // El lead contesto: se frena el seguimiento automatico de este canal (F11).
  // Los de otros canales siguen corriendo, que es lo que hace conviviles a
  // varias secuencias a la vez (F12).
  await pauseSequencesOnReply({
    supabase,
    contactId: contact.contactId,
    channelId: channel.id,
  });

  // Antes de automatizar: si el lead acaba de pedir que dejen de escribirle, no
  // se le contesta con un bot.
  const optOut = await applyOptOut({
    supabase,
    contactId: contact.contactId,
    conversationId: conversation.id,
    text,
  });
  if (optOut.matched) return;

  const automation = await runInboundAutomation({
    supabase,
    channel,
    contactId: contact.contactId,
    conversationId: conversation.id,
    isAutomationPaused: conversation.isAutomationPaused,
    isFirstMessage: !contact.existed,
    incomingMessage: {
      text: text || undefined,
      sender: { id: sender.id, name: data?.pushName || undefined },
      // El anuncio de "clic a WhatsApp", para el filtro «Solo si vino de un anuncio» y {{message_origin.*}}.
      ...(adOriginOfBaileys(data?.message) ?? {}),
    },
  });

  // ── Agente de IA (Fase 3) ─────────────────────────────────────────────────
  // Despues de las automatizaciones, nunca antes: si un flow reclamo el
  // mensaje, el agente se abstiene y lo deja registrado. Es el unico lugar que
  // agenda un turno del agente.
  await maybeScheduleAgentTurn(supabase, {
    workspaceId: channel.workspace_id,
    channelId: channel.id,
    contactId: contact.contactId,
    conversationId: conversation.id,
    automation,
  });

  // ── Foto de perfil (F16) ──────────────────────────────────────────────────
  // Va AL FINAL, despues del turno del agente: es cosmetico, no algo de lo
  // que el agente dependa. resolveSourceUrl solo pega contra Evolution si
  // maybeStoreContactAvatar decide que hace falta -- nunca en cada mensaje.
  if (channel.evolution_instance) {
    const config = await getEvolutionConfig(supabase, channel.workspace_id);
    if (config) {
      const instance = channel.evolution_instance;
      await maybeStoreContactAvatar({
        supabase,
        workspaceId: channel.workspace_id,
        contactId: contact.contactId,
        resolveSourceUrl: () => fetchProfilePictureUrl(config, instance, sender.id),
      });
    }
  }
}

type WhatsappAttachments = ReturnType<typeof describeWhatsappMessage>;

/**
 * La media de un mensaje ya guardado, adentro (F4). WhatsApp borra la media de su
 * servidor pasado un tiempo, asi que se pide ahora y no en la cola. Va en el after()
 * que ya respondio 200, y storeEvolutionMedia nunca lanza: un archivo que no se pudo
 * traer queda con su motivo en la burbuja.
 */
async function storeMessageMedia(
  supabase: Db,
  channel: ChannelRow,
  input: {
    conversationId: string;
    messageId: string;
    data: EvolutionPayload["data"];
    attachments: WhatsappAttachments;
    fromMe: boolean;
  },
) {
  if (!hasDownloadableMedia(input.attachments)) return;
  const config = await getEvolutionConfig(supabase, channel.workspace_id);
  if (!config || !channel.evolution_instance) {
    console.error("[evolution] sin configuracion o sin instancia: no puedo traer la media");
    return;
  }
  const media = await storeEvolutionMedia({
    supabase,
    config,
    instance: channel.evolution_instance,
    workspaceId: channel.workspace_id,
    conversationId: input.conversationId,
    messageId: input.messageId,
    // `{ key, message }`, no `data.message` solo: con el contenido suelto
    // Evolution contesta 400 (whatsappWebMessage explica por que).
    webMessage: whatsappWebMessage(input.data),
    items: input.attachments,
  });

  // Con el archivo adentro: transcribir la nota de voz o encolar la
  // descripcion de la imagen (F7, F8). Va ANTES de agendar el turno del
  // agente: asi el turno arranca con la transcripcion ya hecha.
  await afterMediaStored({ supabase, messageId: input.messageId, items: media.items });

  // Un sticker que mandamos nosotros (desde el celular o desde aca) entra
  // solo a la biblioteca (00257): WhatsApp no deja leer los guardados en el
  // telefono, asi que la biblioteca se arma con el uso. Nunca lanza.
  if (input.fromMe) {
    for (const item of media.items) {
      if (item.kind === "sticker" && item.storagePath) {
        await collectSentSticker(supabase, { workspaceId: channel.workspace_id, storagePath: item.storagePath });
      }
    }
  }
}

/**
 * Un mensaje que llego TARDE y no teniamos (00544): historia. Se guarda con su fecha
 * por el camino de la importacion, el chat queda «no leido» solo si es el ultimo y
 * nadie le contesto, y la media se trae igual. Nada de toques, borradores,
 * secuencias, «no contactar», automatizaciones ni agente.
 */
async function processLateMessage(
  supabase: Db,
  channel: ChannelRow,
  payload: EvolutionPayload,
  sender: WhatsappSender,
  message: {
    messageId: string;
    fromMe: boolean;
    text: string | null;
    attachments: WhatsappAttachments;
    attachmentsColumn: unknown;
    preview: string;
    at: string;
  },
) {
  const data = payload.data;
  const saved = await saveLateWhatsappMessage(supabase, {
    channel,
    sender,
    // Igual que en vivo: en un mensaje nuestro pushName es NUESTRO nombre.
    name: (!message.fromMe && data?.pushName) || sender.phone || UNKNOWN_WHATSAPP_NAME,
    message: {
      platformMessageId: message.messageId,
      direction: message.fromMe ? "outbound" : "inbound",
      text: message.text || null,
      attachments: message.attachmentsColumn,
      createdAt: message.at,
    },
    preview: message.preview,
    now: new Date(),
  });
  if (!saved) {
    console.error("[evolution] no pude resolver el contacto del mensaje tardio");
    return;
  }
  if (saved.messageId) {
    await storeMessageMedia(supabase, channel, {
      conversationId: saved.conversationId,
      messageId: saved.messageId,
      data,
      attachments: message.attachments,
      fromMe: message.fromMe,
    });
  }
}
