/**
 * Caracterizacion del receptor de Evolution (WhatsApp) — como funciona HOY.
 *
 * Se escribe ANTES de tocar de donde sale el token (F4 de la etapa 2: pasa de
 * las variables de entorno a Vault, por workspace, con fallback a las
 * variables). Este archivo es la red: los codigos de respuesta y el camino del
 * mensaje tienen que quedar iguales despues del cambio.
 *
 * Nada llama afuera: Evolution, Supabase y todo el pipeline del mensaje estan
 * simulados.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { memoryDb } from "@/lib/agent/testing/memory-db";

// `after()` necesita el contexto de un request de Next, que en un test no
// existe. Se junta la tarea y el test la corre cuando quiere: asi las
// afirmaciones sobre el procesamiento son deterministas.
const afterTasks: Array<() => Promise<void> | void> = [];
vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: (fn: () => Promise<void> | void) => void afterTasks.push(fn) };
});

const storeEvolutionMedia = vi.fn();
const describeWhatsappMessage = vi.fn();
vi.mock("@/lib/evolution-media", async (importOriginal) => {
  // describeWhatsappMessage es puro (normaliza el nodo de Baileys) y se quiere
  // el de verdad: es lo que fija que una foto con caption conserve la foto.
  const actual = await importOriginal<typeof import("@/lib/evolution-media")>();
  return { ...actual, storeEvolutionMedia };
});

// El registro del toque (F85) tiene sus propios tests: aca se prueba que la ruta
// lo llame con lo correcto y que un fallo suyo no frene nada. La lectura del
// anuncio de Baileys corre de verdad.
const recordInboundTouch = vi.fn();
vi.mock("@/lib/contacts/touch-inbound", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/contacts/touch-inbound")>();
  return { ...actual, recordInboundTouch };
});

const getEvolutionConfig = vi.fn();
vi.mock("@/lib/evolution-config", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/evolution-config")>();
  return { ...actual, getEvolutionConfig };
});

const createServiceClient = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createServiceClient }));

const upsertContactForSender = vi.fn();
vi.mock("@/lib/inbox-sync", () => ({ upsertContactForSender }));

const claimWebhookEvent = vi.fn();
const upsertConversation = vi.fn();
const insertMessage = vi.fn();
const applyOptOut = vi.fn();
const runInboundAutomation = vi.fn();
const pauseSequencesOnReply = vi.fn();
vi.mock("@/lib/inbound", () => ({
  claimWebhookEvent,
  upsertConversation,
  insertMessage,
  applyOptOut,
  runInboundAutomation,
  pauseSequencesOnReply,
}));

const maybeScheduleAgentTurn = vi.fn();
vi.mock("@/lib/agent/dispatch", () => ({ maybeScheduleAgentTurn }));

const discardPendingDrafts = vi.fn();
const supersedePendingDrafts = vi.fn();
vi.mock("@/lib/agent/drafts/lifecycle", () => ({ discardPendingDrafts, supersedePendingDrafts }));

// Marcar un borrado "para todos" (00356) es una RPC: aca se prueba que la ruta la llame con lo correcto.
const markMessageDeletedForEveryone = vi.fn();
vi.mock("@/lib/messages/revoke-inbound", () => ({ markMessageDeletedForEveryone }));

// Las tildes (00558): guardar el aviso es una RPC; aca se prueba que la ruta la llame con lo correcto.
const recordMessageReceipts = vi.fn();
vi.mock("@/lib/messages/receipts-record", () => ({ recordMessageReceipts }));

// Reconectar sin repetir (00544): lo de la base tiene sus propios tests; aca se prueba
// que la ruta elija el camino correcto.
const whatsappMessageAlreadyStored = vi.fn();
const saveLateWhatsappMessage = vi.fn();
vi.mock("@/lib/whatsapp-history/late-inbound", () => ({ whatsappMessageAlreadyStored, saveLateWhatsappMessage }));
const scheduleWhatsappGapSync = vi.fn();
vi.mock("@/lib/whatsapp-history/gap-sync", () => ({ scheduleWhatsappGapSync }));

/** El reloj de los tests: unos segundos despues de la fecha de los mensajes de ejemplo. */
const FIXTURE_NOW = new Date(1_760_000_000 * 1000 + 5_000);

const TOKEN = "token-de-prueba";
const WS = "ws-1";
const CHANNEL_ID = "ch-1";
const INSTANCE = "ssa-abcd1234";

function channelRow(extra: Record<string, unknown> = {}) {
  return {
    id: CHANNEL_ID,
    workspace_id: WS,
    platform: "whatsapp",
    provider: "evolution",
    evolution_instance: INSTANCE,
    late_account_id: `evolution:${INSTANCE}`,
    username: "wa",
    is_active: true,
    connection_status: "connected",
    webhook_secret: null,
    ...extra,
  };
}

function db(channels: Array<Record<string, unknown>> = [channelRow()]) {
  const memory = memoryDb({ channels });
  createServiceClient.mockResolvedValue(memory.client);
  return memory;
}

function post(body: unknown, headers: Record<string, string> = { "x-webhook-token": TOKEN }) {
  return new Request("https://app.test/api/webhooks/evolution", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

/** El handler de la ruta, importado despues de los mocks. */
async function callRoute(request: Request) {
  const { POST } = await import("./route");
  // NextRequest y Request son compatibles para lo que usa el handler.
  return POST(request as never);
}

async function runAfter() {
  while (afterTasks.length) await afterTasks.shift()!();
}

const message = (over: Record<string, unknown> = {}) => ({
  event: "messages.upsert",
  instance: INSTANCE,
  data: {
    key: { remoteJid: "5491122223333@s.whatsapp.net", fromMe: false, id: "msg-1" },
    pushName: "Lead de prueba",
    message: { conversation: "hola, me interesa" },
    messageType: "conversation",
    messageTimestamp: 1_760_000_000,
    ...over,
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  // Solo la fecha: los mensajes de ejemplo tienen que llegar «en vivo».
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(FIXTURE_NOW);
  whatsappMessageAlreadyStored.mockResolvedValue(false);
  saveLateWhatsappMessage.mockResolvedValue({ conversationId: "conv-1", contactId: "contact-1", messageId: "row-late", unreadAdded: 0 });
  scheduleWhatsappGapSync.mockResolvedValue("scheduled");
  afterTasks.length = 0;
  process.env.EVOLUTION_WEBHOOK_TOKEN = TOKEN;
  claimWebhookEvent.mockResolvedValue(true);
  upsertContactForSender.mockResolvedValue({ contactId: "contact-1", existed: true });
  upsertConversation.mockResolvedValue({ id: "conv-1", isAutomationPaused: false });
  // Desde F4 devuelve el id: la ingesta de media vuelve sobre la fila cuando
  // el archivo termina de bajar.
  insertMessage.mockResolvedValue({ stored: true, id: "msg-1" });
  storeEvolutionMedia.mockResolvedValue({ items: [], stored: 0, failed: 0 });
  getEvolutionConfig.mockResolvedValue({ baseUrl: "https://evo.test", apiKey: "k", instancePrefix: "ssa" });
  applyOptOut.mockResolvedValue({ matched: false });
  runInboundAutomation.mockResolvedValue({ claimedBy: null });
  markMessageDeletedForEveryone.mockResolvedValue(1);
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
});

describe("webhook de Evolution: una persona sin telefono (@lid)", () => {
  // EL ARREGLO (30/10/2026): WhatsApp a veces identifica a la persona con un @lid en
  // vez del numero. Antes estos mensajes se descartaban y la conversacion, que se
  // veia en el celular, nunca entraba al sistema.
  it("ya no se descarta: crea el contacto por su @lid, con su nombre y sin telefono, y sigue el camino de siempre", async () => {
    db();
    const res = await callRoute(post(message({ key: { remoteJid: "98765432101234@lid", fromMe: false, id: "m-lid" } })));

    expect(await res.json()).toEqual({ ok: true, queued: true });
    await runAfter();
    expect(upsertContactForSender).toHaveBeenCalledWith(
      expect.objectContaining({
        senderId: "98765432101234@lid",
        senderName: "Lead de prueba",
        senderPhone: null,
        senderUsername: null,
      }),
    );
    expect(insertMessage).toHaveBeenCalledWith(expect.objectContaining({ direction: "inbound", platformMessageId: "m-lid" }));
    expect(runInboundAutomation).toHaveBeenCalledWith(
      expect.objectContaining({ incomingMessage: expect.objectContaining({ sender: expect.objectContaining({ id: "98765432101234@lid" }) }) }),
    );
    expect(maybeScheduleAgentTurn).toHaveBeenCalled();
  });

  it("un @lid sin nombre ni numero queda con un nombre generico, no con el id", async () => {
    db();
    await callRoute(post(message({ key: { remoteJid: "98765432101234@lid", fromMe: false, id: "m" }, pushName: undefined })));
    await runAfter();

    expect(upsertContactForSender).toHaveBeenCalledWith(expect.objectContaining({ senderName: "Contacto de WhatsApp" }));
  });

  it("con el telefono real al lado (remoteJidAlt), la identidad es el telefono", async () => {
    db();
    await callRoute(
      post(message({ key: { remoteJid: "98765432101234@lid", remoteJidAlt: "5491122223333@s.whatsapp.net", fromMe: false, id: "m" } })),
    );
    await runAfter();

    expect(upsertContactForSender).toHaveBeenCalledWith(
      expect.objectContaining({ senderId: "+5491122223333", senderPhone: "+5491122223333" }),
    );
  });

  it("si la persona ya entro SOLO con su @lid y ahora llega con los dos, sigue en el mismo contacto y suma el telefono", async () => {
    const memory = memoryDb({
      channels: [channelRow()],
      contact_channels: [{ id: "cc-lid", channel_id: CHANNEL_ID, contact_id: "contact-lid", platform_sender_id: "98765432101234@lid" }],
    });
    createServiceClient.mockResolvedValue(memory.client);
    await callRoute(
      post(message({ key: { remoteJid: "98765432101234@lid", remoteJidAlt: "5491122223333@s.whatsapp.net", fromMe: false, id: "m" } })),
    );
    await runAfter();

    expect(upsertContactForSender).toHaveBeenCalledWith(
      expect.objectContaining({ senderId: "98765432101234@lid", senderPhone: "+5491122223333" }),
    );
  });

  it("lo que mandamos desde el celular a un @lid tambien se guarda, como saliente externo", async () => {
    db();
    await callRoute(post(message({ key: { remoteJid: "98765432101234@lid", fromMe: true, id: "m-out" } })));
    await runAfter();

    expect(upsertContactForSender).toHaveBeenCalledWith(
      // pushName es NUESTRO nombre: no va a la ficha del lead.
      expect.objectContaining({ senderId: "98765432101234@lid", senderName: "Contacto de WhatsApp" }),
    );
    expect(insertMessage).toHaveBeenCalledWith(expect.objectContaining({ direction: "outbound", origin: "external" }));
    expect(runInboundAutomation).not.toHaveBeenCalled();
  });
});

describe("webhook de Evolution: el token", () => {
  it("con el token correcto acepta el mensaje y responde 200", async () => {
    db();
    const res = await callRoute(post(message()));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, queued: true });
  });

  it("con un token equivocado responde 401 sin procesar el mensaje", async () => {
    // Desde F4 el token es por workspace, y para saber de que workspace es
    // este mensaje hay que buscar el canal por su instancia. Por eso la ruta
    // consulta la base ANTES de validar el token, que es lo unico que cambio:
    // el codigo sigue siendo 401 y no se escribe ni se procesa nada.
    db();
    const res = await callRoute(post(message(), { "x-webhook-token": "otro" }));

    expect(res.status).toBe(401);
    await runAfter();
    expect(insertMessage).not.toHaveBeenCalled();
    expect(claimWebhookEvent).not.toHaveBeenCalled();
  });

  it("sin el header responde 401", async () => {
    db();
    const res = await callRoute(post(message(), {}));

    expect(res.status).toBe(401);
  });

  it("sin token configurado en el entorno responde 500, no 401", async () => {
    // El 401 mentiria: no es que el que llama se equivoco, es que falta
    // configurar el sistema.
    delete process.env.EVOLUTION_WEBHOOK_TOKEN;
    db();
    const res = await callRoute(post(message()));

    expect(res.status).toBe(500);
  });
});

describe("webhook de Evolution: que mensajes procesa", () => {
  it("un cuerpo que no es JSON responde 400", async () => {
    db();
    const res = await callRoute(post("{no soy json"));

    expect(res.status).toBe(400);
  });

  it("una instancia que no es nuestra se ignora con 200", async () => {
    // El mismo Evolution puede estar compartido con otro sistema.
    db([channelRow({ evolution_instance: "otra-instancia" })]);
    const res = await callRoute(post(message()));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, skipped: "instancia desconocida" });
    expect(claimWebhookEvent).not.toHaveBeenCalled();
  });

  it("una instancia que no es nuestra y sin token en el entorno se ignora con 200, no 500", async () => {
    // Con un 500 Evolution reintenta cada aviso 10 veces (8/11/2026: una conexión vieja del mismo número).
    delete process.env.EVOLUTION_WEBHOOK_TOKEN;
    db([channelRow({ evolution_instance: "otra-instancia" })]);
    const res = await callRoute(post(message(), {}));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, skipped: "instancia desconocida" });
    expect(claimWebhookEvent).not.toHaveBeenCalled();
  });

  it("un evento que no nos interesa se ignora con 200", async () => {
    db();
    const res = await callRoute(post({ event: "CHATS_SET", instance: INSTANCE }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, skipped: "chats.set" });
  });

  it("un mensaje de grupo no se procesa: no hay un lead detras", async () => {
    db();
    const res = await callRoute(
      post(message({ key: { remoteJid: "123-456@g.us", fromMe: false, id: "m" } })),
    );

    expect(await res.json()).toEqual({ ok: true, skipped: "no es una conversacion con una persona" });
  });

  it("un estado o un canal de WhatsApp tampoco: no son una persona", async () => {
    db();
    for (const remoteJid of ["status@broadcast", "1203630011@newsletter"]) {
      const res = await callRoute(post(message({ key: { remoteJid, fromMe: false, id: "m" } })));
      expect(await res.json()).toEqual({ ok: true, skipped: "no es una conversacion con una persona" });
    }
  });

  it("el mismo mensaje dos veces se procesa una sola vez", async () => {
    db();
    claimWebhookEvent.mockResolvedValueOnce(false);
    const res = await callRoute(post(message()));

    expect(await res.json()).toEqual({ ok: true, skipped: "evento repetido" });
    await runAfter();
    expect(insertMessage).not.toHaveBeenCalled();
  });

  it("la idempotencia usa el id del canal y del mensaje", async () => {
    db();
    await callRoute(post(message()));

    expect(claimWebhookEvent).toHaveBeenCalledWith(expect.anything(), `evolution:${CHANNEL_ID}:msg-1`);
  });
});

describe("webhook de Evolution: el camino del mensaje del lead", () => {
  it("guarda el entrante, pausa secuencias, evalua opt-out, automatiza y agenda al agente", async () => {
    db();
    await callRoute(post(message()));
    await runAfter();

    expect(upsertContactForSender).toHaveBeenCalledWith(
      expect.objectContaining({ senderPhone: "+5491122223333", senderName: "Lead de prueba" }),
    );
    expect(insertMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: "conv-1",
        direction: "inbound",
        text: "hola, me interesa",
        platformMessageId: "msg-1",
        workspaceId: WS,
        origin: null,
      }),
    );
    expect(supersedePendingDrafts).toHaveBeenCalledWith(expect.anything(), "conv-1");
    expect(pauseSequencesOnReply).toHaveBeenCalled();
    expect(applyOptOut).toHaveBeenCalled();
    expect(runInboundAutomation).toHaveBeenCalled();
    expect(maybeScheduleAgentTurn).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ workspaceId: WS, channelId: CHANNEL_ID, conversationId: "conv-1" }),
    );
  });

  it("si el lead pidio que no le escriban, no se automatiza ni se agenda al agente", async () => {
    db();
    applyOptOut.mockResolvedValue({ matched: true });
    await callRoute(post(message({ message: { conversation: "stop" } })));
    await runAfter();

    expect(insertMessage).toHaveBeenCalled();
    expect(runInboundAutomation).not.toHaveBeenCalled();
    expect(maybeScheduleAgentTurn).not.toHaveBeenCalled();
  });

  it("un mensaje sin texto guarda el adjunto normalizado (F1, F4)", async () => {
    db();
    await callRoute(
      post(message({ message: { imageMessage: { url: "x", mimetype: "image/jpeg" } }, messageType: "imageMessage" })),
    );
    await runAfter();

    // Antes se guardaba el nodo crudo de Baileys, que la burbuja no entiende.
    expect(insertMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        attachments: {
          v: 2,
          items: [expect.objectContaining({ kind: "image", mime: "image/jpeg", status: "pending" })],
        },
      }),
    );
  });

  it("EL ARREGLO (F4): una imagen CON caption guarda el texto Y el adjunto", async () => {
    db();
    await callRoute(
      post(
        message({
          message: { imageMessage: { url: "x", mimetype: "image/jpeg", caption: "mira el presupuesto" } },
          messageType: "imageMessage",
        }),
      ),
    );
    await runAfter();

    const insert = insertMessage.mock.calls[0][0];
    // Hasta ahora era `attachments: text ? null : data.message`: con caption,
    // la media se perdia sin que nada lo indicara.
    expect(insert.text).toBe("mira el presupuesto");
    expect(insert.attachments.items).toEqual([expect.objectContaining({ kind: "image", status: "pending" })]);
    expect(storeEvolutionMedia).toHaveBeenCalled();
  });

  it("una nota de voz guarda su duracion y su mime, y se le pide el archivo a Evolution (F4)", async () => {
    db();
    await callRoute(
      post(
        message({
          message: { audioMessage: { mimetype: "audio/ogg; codecs=opus", seconds: 12, ptt: true } },
          messageType: "audioMessage",
        }),
      ),
    );
    await runAfter();

    expect(insertMessage.mock.calls[0][0].attachments.items).toEqual([
      expect.objectContaining({ kind: "voice", durationSeconds: 12, mime: "audio/ogg", status: "pending" }),
    ]);
    expect(storeEvolutionMedia).toHaveBeenCalledWith(
      // El WebMessageInfo `{ key, message }`: con `data.message` solo Evolution contesta 400.
      expect.objectContaining({
        messageId: "msg-1",
        webMessage: {
          key: expect.objectContaining({ id: "msg-1" }),
          message: expect.objectContaining({ audioMessage: expect.anything() }),
        },
        instance: INSTANCE,
      }),
    );
    // Y el preview de la lista lo dice con palabras.
    expect(upsertConversation).toHaveBeenCalledWith(expect.objectContaining({ preview: "🎤 Nota de voz" }));
  });

  it("una ubicacion se guarda como etiqueta y NO se le pide ningun archivo (F4)", async () => {
    db();
    await callRoute(
      post(
        message({
          message: { locationMessage: { degreesLatitude: -34.6, degreesLongitude: -58.4 } },
          messageType: "locationMessage",
        }),
      ),
    );
    await runAfter();

    expect(insertMessage.mock.calls[0][0].attachments.items).toEqual([
      expect.objectContaining({ kind: "location", status: "none" }),
    ]);
    // Si se intentara bajar, el spinner quedaria girando para siempre.
    expect(storeEvolutionMedia).not.toHaveBeenCalled();
  });

  it("sin configuracion de Evolution no se rompe: el mensaje queda guardado (F4)", async () => {
    db();
    getEvolutionConfig.mockResolvedValue(null);

    await callRoute(
      post(message({ message: { audioMessage: { mimetype: "audio/ogg", ptt: true } }, messageType: "audioMessage" })),
    );
    await runAfter();

    expect(insertMessage).toHaveBeenCalled();
    expect(storeEvolutionMedia).not.toHaveBeenCalled();
  });

  it("un mensaje de texto pelado no pide ningun archivo", async () => {
    db();
    await callRoute(post(message()));
    await runAfter();

    expect(insertMessage.mock.calls[0][0].attachments).toBeNull();
    expect(storeEvolutionMedia).not.toHaveBeenCalled();
  });
});

describe("webhook de Evolution: lo que se manda desde el telefono", () => {
  it("se guarda como saliente externo y no dispara nada", async () => {
    db();
    await callRoute(post(message({ key: { remoteJid: "5491122223333@s.whatsapp.net", fromMe: true, id: "m2" } })));
    await runAfter();

    expect(insertMessage).toHaveBeenCalledWith(
      expect.objectContaining({ direction: "outbound", origin: "external" }),
    );
    // Es una respuesta real por otro lado: el borrador pendiente se descarta,
    // no se reemplaza.
    expect(discardPendingDrafts).toHaveBeenCalled();
    expect(supersedePendingDrafts).not.toHaveBeenCalled();
    expect(pauseSequencesOnReply).not.toHaveBeenCalled();
    expect(applyOptOut).not.toHaveBeenCalled();
    expect(runInboundAutomation).not.toHaveBeenCalled();
    expect(maybeScheduleAgentTurn).not.toHaveBeenCalled();
  });

  it("no usa nuestro nombre para la ficha del lead", async () => {
    db();
    await callRoute(
      post(
        message({
          key: { remoteJid: "5491122223333@s.whatsapp.net", fromMe: true, id: "m3" },
          pushName: "Ana",
        }),
      ),
    );
    await runAfter();

    expect(upsertContactForSender).toHaveBeenCalledWith(
      expect.objectContaining({ senderName: "+5491122223333" }),
    );
  });
});

describe("webhook de Evolution: el estado de la conexion", () => {
  it("state open deja el canal conectado y limpia el aviso de caida", async () => {
    const memory = db();
    const res = await callRoute(post({ event: "connection.update", instance: INSTANCE, data: { state: "open" } }));

    expect(await res.json()).toEqual({ ok: true, state: "open" });
    const channel = memory.rows("channels")[0];
    expect(channel.connection_status).toBe("connected");
    expect(channel.is_active).toBe(true);
    expect(channel.last_error).toBeNull();
    expect(channel.disconnected_notified_at).toBeNull();
  });

  it("state close con motivo 401 pide volver a escanear el QR", async () => {
    const memory = db();
    await callRoute(
      post({ event: "connection.update", instance: INSTANCE, data: { state: "close", statusReason: 401 } }),
    );

    const channel = memory.rows("channels")[0];
    expect(channel.connection_status).toBe("disconnected");
    expect(String(channel.last_error)).toContain("QR");
  });

  it("state connecting queda en conectando", async () => {
    const memory = db();
    await callRoute(post({ event: "connection.update", instance: INSTANCE, data: { state: "connecting" } }));

    expect(memory.rows("channels")[0].connection_status).toBe("connecting");
  });
});


describe("webhook de Evolution: el toque de atribución del mensaje (F85)", () => {
  it("un contacto nuevo: registra el toque de WhatsApp con el mensaje y el contacto", async () => {
    db();
    upsertContactForSender.mockResolvedValue({ contactId: "contact-9", existed: false });

    await callRoute(post(message()));
    await runAfter();

    expect(recordInboundTouch).toHaveBeenCalledTimes(1);
    expect(recordInboundTouch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        contactId: "contact-9",
        conversationId: "conv-1",
        platform: "whatsapp",
        contactExisted: false,
        platformMessageId: "msg-1",
        messageId: "msg-1",
        referral: null,
      }),
    );
  });

  it("un mensaje de un anuncio de 'clic a WhatsApp': pasa el ctwa_clid y el anuncio", async () => {
    db();
    const externalAdReply = { sourceType: "ad", sourceId: "ad-55", ctwaClid: "ctwa-1", title: "Mentoría" };

    await callRoute(
      post(message({ message: { extendedTextMessage: { text: "hola", contextInfo: { externalAdReply } } } })),
    );
    await runAfter();

    expect(recordInboundTouch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        referral: expect.objectContaining({ adId: "ad-55", ctwaClid: "ctwa-1", title: "Mentoría" }),
      }),
    );
  });

  it("F19: el anuncio de 'clic a WhatsApp' se guarda en el contexto de origen del mensaje y llega a las automatizaciones", async () => {
    db();
    const externalAdReply = { sourceType: "ad", sourceId: "ad-55", ctwaClid: "ctwa-1", title: "Mentoría" };

    await callRoute(post(message({ message: { extendedTextMessage: { text: "hola", contextInfo: { externalAdReply } } } })));
    await runAfter();

    expect(insertMessage).toHaveBeenCalledWith(expect.objectContaining({ originContext: { ad: { platform: "whatsapp", ad_id: "ad-55", ctwa_clid: "ctwa-1", source_type: "ad", title: "Mentoría" } } }));
    expect(runInboundAutomation).toHaveBeenCalledWith(expect.objectContaining({ incomingMessage: expect.objectContaining({ fromAd: true, adId: "ad-55", adTitle: "Mentoría" }) }));
  });

  it("F19: un mensaje común no guarda contexto de origen; uno saliente (eco) tampoco", async () => {
    db();
    await callRoute(post(message()));
    await runAfter();
    expect(insertMessage).toHaveBeenCalledWith(expect.objectContaining({ originContext: null }));

    insertMessage.mockClear();
    await callRoute(post(message({ key: { remoteJid: "5491122223333@s.whatsapp.net", fromMe: true, id: "msg-eco2" } })));
    await runAfter();
    expect(insertMessage).toHaveBeenCalledWith(expect.objectContaining({ originContext: null }));
  });

  it("lo que sale desde el teléfono NO es un toque del lead", async () => {
    db();

    await callRoute(post(message({ key: { remoteJid: "5491122223333@s.whatsapp.net", fromMe: true, id: "msg-eco" } })));
    await runAfter();

    expect(recordInboundTouch).not.toHaveBeenCalled();
  });

  it("va DESPUES de guardar el mensaje", async () => {
    db();
    const order: string[] = [];
    insertMessage.mockImplementation(async () => {
      order.push("mensaje");
      return { stored: true, id: "msg-1" };
    });
    recordInboundTouch.mockImplementation(async () => void order.push("toque"));

    await callRoute(post(message()));
    await runAfter();

    expect(order).toEqual(["mensaje", "toque"]);
  });

  it("si el registro LANZA, el mensaje ya está guardado y el flow y el agente corren igual", async () => {
    db();
    recordInboundTouch.mockRejectedValue(new Error("se cayo la atribucion"));

    const response = await callRoute(post(message()));
    await runAfter();

    expect(response.status).toBe(200);
    expect(insertMessage).toHaveBeenCalled();
    expect(runInboundAutomation).toHaveBeenCalled();
    expect(maybeScheduleAgentTurn).toHaveBeenCalled();
  });

  it("el mismo mensaje dos veces registra UN solo toque", async () => {
    db();
    claimWebhookEvent.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    await callRoute(post(message()));
    await callRoute(post(message()));
    await runAfter();

    expect(recordInboundTouch).toHaveBeenCalledTimes(1);
  });
});

describe("webhook de Evolution: reacciones (A3)", () => {
  const PHONE = "+5491122223333";
  const reactionPayload = (over: { text?: string; fromMe?: boolean; targetId?: string } = {}) => ({
    event: "messages.upsert",
    instance: INSTANCE,
    data: {
      key: { remoteJid: "5491122223333@s.whatsapp.net", fromMe: over.fromMe ?? false, id: "react-evt-1" },
      pushName: "Lead de prueba",
      message: { reactionMessage: { key: { remoteJid: "5491122223333@s.whatsapp.net", fromMe: true, id: over.targetId ?? "msg-orig" }, text: over.text ?? "❤️" } },
      messageType: "reactionMessage",
      messageTimestamp: 1_760_000_000,
    },
  });

  function withConversation() {
    const memory = memoryDb({
      channels: [channelRow()],
      contact_channels: [{ id: "cc-1", channel_id: CHANNEL_ID, contact_id: "contact-1", platform_sender_id: PHONE }],
      conversations: [{ id: "conv-1", channel_id: CHANNEL_ID, contact_id: "contact-1", deleted_at: null, created_at: "2026-10-01T00:00:00Z" }],
      messages: [{ id: "m-1", conversation_id: "conv-1", platform_message_id: "msg-orig", platform_native_message_id: null }],
      message_reactions: [],
    });
    createServiceClient.mockResolvedValue(memory.client);
    return memory;
  }

  it("se guarda como reaccion, NO como mensaje: nada de no leidos, flows, agente ni toques", async () => {
    const memory = withConversation();
    const res = await callRoute(post(reactionPayload()));
    await runAfter();

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, handled: "reaction", outcome: "saved" });
    expect(memory.rows("message_reactions")).toHaveLength(1);
    expect(memory.rows("message_reactions")[0]).toMatchObject({ conversation_id: "conv-1", message_id: "m-1", emoji: "❤️", actor_key: "contact", direction: "in" });

    expect(insertMessage).not.toHaveBeenCalled();
    expect(upsertConversation).not.toHaveBeenCalled();
    expect(upsertContactForSender).not.toHaveBeenCalled();
    expect(applyOptOut).not.toHaveBeenCalled();
    expect(runInboundAutomation).not.toHaveBeenCalled();
    expect(pauseSequencesOnReply).not.toHaveBeenCalled();
    expect(maybeScheduleAgentTurn).not.toHaveBeenCalled();
    expect(recordInboundTouch).not.toHaveBeenCalled();
    expect(claimWebhookEvent).not.toHaveBeenCalled();
  });

  it("quitar la reaccion (texto vacio) la marca como quitada", async () => {
    const memory = withConversation();
    await callRoute(post(reactionPayload({ text: "👍" })));
    await callRoute(post(reactionPayload({ text: "" })));

    expect(memory.rows("message_reactions")).toHaveLength(1);
    expect(memory.rows("message_reactions")[0].removed_at).not.toBeNull();
  });

  it("una reaccion puesta desde el telefono del negocio cuenta como del negocio", async () => {
    const memory = withConversation();
    await callRoute(post(reactionPayload({ fromMe: true })));
    expect(memory.rows("message_reactions")[0]).toMatchObject({ actor_key: "business", direction: "out" });
  });

  it("de un numero sin conversacion no guarda nada y no falla", async () => {
    const memory = memoryDb({ channels: [channelRow()], contact_channels: [], conversations: [], messages: [], message_reactions: [] });
    createServiceClient.mockResolvedValue(memory.client);
    const res = await callRoute(post(reactionPayload()));
    expect(res.status).toBe(200);
    expect(memory.rows("message_reactions")).toHaveLength(0);
    expect(insertMessage).not.toHaveBeenCalled();
  });

  it("un voto de encuesta en un chat privado NO es un mensaje: nada de no leidos, flows, agente ni toques", async () => {
    db();
    const res = await callRoute(
      post({
        event: "messages.upsert",
        instance: INSTANCE,
        data: {
          key: { remoteJid: "5491122223333@s.whatsapp.net", fromMe: false, id: "vote-evt-1" },
          pushName: "Lead de prueba",
          message: { pollUpdateMessage: { pollCreationMessageKey: { id: "poll-1" }, vote: { selectedOptions: ["Lunes"] } } },
          messageType: "pollUpdateMessage",
          messageTimestamp: 1_760_000_000,
        },
      }),
    );
    await runAfter();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, skipped: "voto de encuesta" });
    expect(claimWebhookEvent).not.toHaveBeenCalled();
    expect(insertMessage).not.toHaveBeenCalled();
    expect(upsertConversation).not.toHaveBeenCalled();
    expect(runInboundAutomation).not.toHaveBeenCalled();
    expect(maybeScheduleAgentTurn).not.toHaveBeenCalled();
    expect(recordInboundTouch).not.toHaveBeenCalled();
  });

  it("un mensaje comun sigue el camino de siempre", async () => {
    db();
    const res = await callRoute(post(message()));
    expect(await res.json()).toEqual({ ok: true, queued: true });
  });
});

describe("webhook de Evolution: grupos de WhatsApp (00280)", () => {
  const GROUP_JID = "120363001122334455@g.us";
  const activeGroup = { id: "g-1", workspace_id: WS, channel_id: CHANNEL_ID, group_jid: GROUP_JID, subject: "Comunidad", in_inbox: true, save_contacts: false, unread_count: 0, left_at: null };

  function withGroup(groups: Array<Record<string, unknown>> = [activeGroup]) {
    const memory = memoryDb({
      channels: [channelRow()],
      whatsapp_groups: groups,
      whatsapp_group_messages: [],
      whatsapp_group_members: [],
      whatsapp_group_reactions: [],
      whatsapp_poll_votes: [],
      contact_channels: [],
      automation_events: [],
    });
    createServiceClient.mockResolvedValue(memory.client);
    return memory;
  }

  const groupMessage = () =>
    message({ key: { remoteJid: GROUP_JID, fromMe: false, id: "gmsg-1", participant: "5491122223333@s.whatsapp.net" }, pushName: "Ana", message: { conversation: "hola grupo" } });

  it("un mensaje de un grupo ACTIVADO se guarda en el hilo del grupo, sin pasar por el camino de los chats", async () => {
    const memory = withGroup();
    const res = await callRoute(post(groupMessage()));
    await runAfter();

    expect(await res.json()).toEqual({ ok: true, queued: "group-message" });
    expect(claimWebhookEvent).toHaveBeenCalledWith(expect.anything(), `evolution:${CHANNEL_ID}:${GROUP_JID}:gmsg-1`);
    expect(memory.rows("whatsapp_group_messages")).toHaveLength(1);
    expect(memory.rows("whatsapp_group_messages")[0]).toMatchObject({ text: "hola grupo", sender_name: "Ana" });
    expect(insertMessage).not.toHaveBeenCalled();
    expect(upsertConversation).not.toHaveBeenCalled();
    expect(upsertContactForSender).not.toHaveBeenCalled();
    expect(runInboundAutomation).not.toHaveBeenCalled();
    expect(maybeScheduleAgentTurn).not.toHaveBeenCalled();
  });

  it("un grupo que no estaba guardado entra solo a la bandeja con su mensaje (8/11/2026)", async () => {
    const memory = withGroup([]);
    const res = await callRoute(post(groupMessage()));
    await runAfter();
    expect(await res.json()).toEqual({ ok: true, queued: "group-message" });
    expect(memory.rows("whatsapp_groups")[0]).toMatchObject({ group_jid: GROUP_JID, in_inbox: true });
    expect(memory.rows("whatsapp_group_messages")).toHaveLength(1);
    expect(maybeScheduleAgentTurn).not.toHaveBeenCalled();
  });

  it("el aviso de quien entra se encola y anota al miembro", async () => {
    const memory = withGroup();
    const res = await callRoute(
      post({
        event: "group-participants.update",
        instance: INSTANCE,
        data: { id: GROUP_JID, action: "add", participants: [{ id: "98765432101234@lid", phoneNumber: "5491122223333@s.whatsapp.net" }] },
      }),
    );
    await runAfter();
    expect(await res.json()).toEqual({ ok: true, queued: "group-participants" });
    expect(memory.rows("whatsapp_group_members")[0]).toMatchObject({ group_id: "g-1", participant_id: "+5491122223333", source: "join" });
    expect(insertMessage).not.toHaveBeenCalled();
  });

  it("el mismo aviso con el nombre en mayusculas tambien se entiende", async () => {
    withGroup();
    const res = await callRoute(post({ event: "GROUP_PARTICIPANTS_UPDATE", instance: INSTANCE, data: { id: GROUP_JID, action: "add", participants: [] } }));
    expect(await res.json()).toEqual({ ok: true, queued: "group-participants" });
  });

  it("un aviso de grupo ilegible se ignora con 200", async () => {
    withGroup();
    const res = await callRoute(post({ event: "group-participants.update", instance: INSTANCE, data: { action: "add" } }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, skipped: "aviso de grupo ilegible" });
  });
});

describe("webhook de Evolution: mensajes borrados para todos (00356)", () => {
  function expectNoMessagePath() {
    expect(claimWebhookEvent).not.toHaveBeenCalled();
    expect(insertMessage).not.toHaveBeenCalled();
    expect(upsertConversation).not.toHaveBeenCalled();
    expect(upsertContactForSender).not.toHaveBeenCalled();
    expect(applyOptOut).not.toHaveBeenCalled();
    expect(runInboundAutomation).not.toHaveBeenCalled();
    expect(pauseSequencesOnReply).not.toHaveBeenCalled();
    expect(maybeScheduleAgentTurn).not.toHaveBeenCalled();
    expect(recordInboundTouch).not.toHaveBeenCalled();
  }

  it("el contacto borra un mensaje (messages.edited con el protocolMessage): marca la fila y no es un mensaje", async () => {
    db();
    const res = await callRoute(
      post({
        event: "messages.edited",
        instance: INSTANCE,
        data: { key: { remoteJid: "5491122223333@s.whatsapp.net", fromMe: false, id: "msg-borrado" }, type: "REVOKE" },
      }),
    );
    await runAfter();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, handled: "revoke", marked: 1 });
    expect(markMessageDeletedForEveryone).toHaveBeenCalledWith(expect.anything(), {
      workspaceId: WS,
      channelId: CHANNEL_ID,
      platformMessageId: "msg-borrado",
      source: "contact",
    });
    expectNoMessagePath();
  });

  it("un borrado por la API (messages.delete con la fila de Evolution) usa el id de WhatsApp, no el de Evolution", async () => {
    db();
    await callRoute(
      post({
        event: "MESSAGES_DELETE",
        instance: INSTANCE,
        data: { id: "cuid-de-evolution", key: { remoteJid: "5491122223333@s.whatsapp.net", fromMe: true, id: "3EB0AAAAAAAAAAAAAAAA01" }, status: "DELETED" },
      }),
    );
    expect(markMessageDeletedForEveryone).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ platformMessageId: "3EB0AAAAAAAAAAAAAAAA01", source: "business" }));
    expectNoMessagePath();
  });

  it("un protocolMessage que llega por messages.upsert no entra como mensaje vacio", async () => {
    db();
    const res = await callRoute(
      post(
        message({
          key: { remoteJid: "5491122223333@s.whatsapp.net", fromMe: true, id: "evt-revoke" },
          message: { protocolMessage: { key: { remoteJid: "5491122223333@s.whatsapp.net", fromMe: true, id: "msg-viejo" }, type: 0 } },
          messageType: "protocolMessage",
        }),
      ),
    );
    await runAfter();
    expect(await res.json()).toMatchObject({ handled: "revoke" });
    expect(markMessageDeletedForEveryone).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ platformMessageId: "msg-viejo", source: "business" }));
    expectNoMessagePath();
  });

  it("una edicion (messages.edited con editedMessage) no marca nada ni es un mensaje", async () => {
    db();
    const res = await callRoute(
      post({
        event: "messages.edited",
        instance: INSTANCE,
        data: { key: { remoteJid: "5491122223333@s.whatsapp.net", fromMe: false, id: "msg-1" }, type: 14, editedMessage: { conversation: "otro texto" } },
      }),
    );
    expect(await res.json()).toEqual({ ok: true, skipped: "edicion" });
    expect(markMessageDeletedForEveryone).not.toHaveBeenCalled();
    expectNoMessagePath();
  });

  it("otro aviso del protocolo por messages.upsert (mensajes temporales) se descarta sin guardarse", async () => {
    db();
    const res = await callRoute(
      post(message({ message: { protocolMessage: { type: 3, ephemeralExpiration: 86400 } }, messageType: "protocolMessage" })),
    );
    await runAfter();
    expect(await res.json()).toEqual({ ok: true, skipped: "mensaje del protocolo" });
    expect(markMessageDeletedForEveryone).not.toHaveBeenCalled();
    expectNoMessagePath();
  });

  it("si marcar falla, el webhook igual responde 200", async () => {
    db();
    markMessageDeletedForEveryone.mockResolvedValue(0);
    const res = await callRoute(
      post({ event: "messages.delete", instance: INSTANCE, data: { remoteJid: "5491122223333@s.whatsapp.net", fromMe: false, id: "x", status: "DELETED" } }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, handled: "revoke", marked: 0 });
  });
});

describe("webhook de Evolution: reconectar sin repetir ni perder (00544)", () => {
  it("un mensaje que ya teniamos no hace nada: ni no leido, ni guardar, ni bots", async () => {
    db();
    whatsappMessageAlreadyStored.mockResolvedValue(true);
    vi.setSystemTime(new Date(1_760_000_000 * 1000 + 3 * 24 * 60 * 60_000));

    await callRoute(post(message()));
    await runAfter();

    expect(whatsappMessageAlreadyStored).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ id: CHANNEL_ID }), "msg-1");
    expect(upsertContactForSender).not.toHaveBeenCalled();
    expect(upsertConversation).not.toHaveBeenCalled();
    expect(insertMessage).not.toHaveBeenCalled();
    expect(saveLateWhatsappMessage).not.toHaveBeenCalled();
    expect(runInboundAutomation).not.toHaveBeenCalled();
    expect(maybeScheduleAgentTurn).not.toHaveBeenCalled();
    expect(recordInboundTouch).not.toHaveBeenCalled();
  });

  it("un entrante en vivo que ya estaba tampoco vuelve a disparar nada", async () => {
    db();
    whatsappMessageAlreadyStored.mockResolvedValue(true);

    await callRoute(post(message()));
    await runAfter();

    expect(upsertConversation).not.toHaveBeenCalled();
    expect(runInboundAutomation).not.toHaveBeenCalled();
  });

  it("un mensaje viejo que no teniamos se guarda como historia, sin no leido de vivo ni bots", async () => {
    db();
    vi.setSystemTime(new Date(1_760_000_000 * 1000 + 2 * 60 * 60_000));

    await callRoute(post(message()));
    await runAfter();

    expect(saveLateWhatsappMessage).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        name: "Lead de prueba",
        message: expect.objectContaining({
          platformMessageId: "msg-1",
          direction: "inbound",
          text: "hola, me interesa",
          createdAt: new Date(1_760_000_000 * 1000).toISOString(),
        }),
      }),
    );
    expect(upsertConversation).not.toHaveBeenCalled();
    expect(insertMessage).not.toHaveBeenCalled();
    expect(applyOptOut).not.toHaveBeenCalled();
    expect(pauseSequencesOnReply).not.toHaveBeenCalled();
    expect(runInboundAutomation).not.toHaveBeenCalled();
    expect(maybeScheduleAgentTurn).not.toHaveBeenCalled();
    expect(recordInboundTouch).not.toHaveBeenCalled();
    expect(supersedePendingDrafts).not.toHaveBeenCalled();
  });

  it("el eco viejo de un mensaje nuestro se guarda como saliente, con nuestro nombre afuera", async () => {
    db();
    vi.setSystemTime(new Date(1_760_000_000 * 1000 + 2 * 60 * 60_000));

    await callRoute(post(message({ key: { remoteJid: "5491122223333@s.whatsapp.net", fromMe: true, id: "eco-1" } })));
    await runAfter();

    expect(saveLateWhatsappMessage).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        name: "+5491122223333",
        message: expect.objectContaining({ platformMessageId: "eco-1", direction: "outbound" }),
      }),
    );
    expect(discardPendingDrafts).not.toHaveBeenCalled();
  });

  it("el eco EN VIVO de un envio nuestro sigue el camino de siempre (no se mira si ya estaba)", async () => {
    db();
    await callRoute(post(message({ key: { remoteJid: "5491122223333@s.whatsapp.net", fromMe: true, id: "eco-2" } })));
    await runAfter();

    expect(whatsappMessageAlreadyStored).not.toHaveBeenCalled();
    expect(insertMessage).toHaveBeenCalled();
    expect(discardPendingDrafts).toHaveBeenCalled();
  });

  it("si otra entrega gano por milisegundos (duplicado), el entrante no dispara los bots", async () => {
    db();
    insertMessage.mockResolvedValue({ stored: false, id: null, duplicate: true });

    await callRoute(post(message()));
    await runAfter();

    expect(insertMessage).toHaveBeenCalled();
    expect(applyOptOut).not.toHaveBeenCalled();
    expect(runInboundAutomation).not.toHaveBeenCalled();
    expect(maybeScheduleAgentTurn).not.toHaveBeenCalled();
  });

  it("al volver a conectarse busca lo que falto; si ya estaba conectado, no", async () => {
    db([channelRow({ connection_status: "disconnected" })]);
    await callRoute(post({ event: "connection.update", instance: INSTANCE, data: { state: "open" } }));
    expect(scheduleWhatsappGapSync).toHaveBeenCalledTimes(1);
    expect(scheduleWhatsappGapSync).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ id: CHANNEL_ID }));

    scheduleWhatsappGapSync.mockClear();
    db([channelRow({ connection_status: "connected" })]);
    await callRoute(post({ event: "connection.update", instance: INSTANCE, data: { state: "open" } }));
    expect(scheduleWhatsappGapSync).not.toHaveBeenCalled();
  });
});

describe("webhook de Evolution: entregado y leido (00558)", () => {
  it("un aviso de lectura marca el mensaje y no es un mensaje", async () => {
    db();
    const res = await callRoute(
      post({
        event: "MESSAGES_UPDATE",
        instance: INSTANCE,
        date_time: "2026-12-07T11:35:00.000Z",
        data: { keyId: "wamid-1", remoteJid: "5491122223333@s.whatsapp.net", fromMe: true, status: "READ", messageId: "evo-db-id" },
      }),
    );
    await runAfter();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, queued: "receipts" });
    expect(recordMessageReceipts).toHaveBeenCalledTimes(1);
    expect(recordMessageReceipts).toHaveBeenCalledWith(expect.anything(), {
      workspaceId: WS,
      channelId: CHANNEL_ID,
      platformIds: ["wamid-1"],
      kind: "read",
      at: "2026-12-07T11:35:00.000Z",
    });
    expect(claimWebhookEvent).not.toHaveBeenCalled();
    expect(insertMessage).not.toHaveBeenCalled();
    expect(upsertConversation).not.toHaveBeenCalled();
    expect(runInboundAutomation).not.toHaveBeenCalled();
    expect(maybeScheduleAgentTurn).not.toHaveBeenCalled();
  });

  it("un SERVER_ACK o un aviso de un mensaje del contacto se ignora", async () => {
    db();
    const res = await callRoute(
      post({
        event: "messages.update",
        instance: INSTANCE,
        data: [
          { keyId: "a", remoteJid: "5491122223333@s.whatsapp.net", fromMe: true, status: "SERVER_ACK" },
          { keyId: "b", remoteJid: "5491122223333@s.whatsapp.net", fromMe: false, status: "READ" },
        ],
      }),
    );
    await runAfter();
    expect(await res.json()).toEqual({ ok: true, skipped: "aviso sin entrega ni lectura" });
    expect(recordMessageReceipts).not.toHaveBeenCalled();
    expect(insertMessage).not.toHaveBeenCalled();
  });
});
