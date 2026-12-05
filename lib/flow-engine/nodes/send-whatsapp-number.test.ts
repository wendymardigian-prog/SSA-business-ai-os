/**
 * D3: «Enviar WhatsApp a un número». Evolution está simulado (nada sale de verdad). Se prueba el contrato del paso: el
 * número fijo y el de una variable, lo que se saltea con su motivo (variable vacía, número inválido, sin canal, contacto
 * «no contactar», tope por hora), el envío a un número desconocido sin crear nada, el envío a un contacto con conversación
 * (queda guardado ahí) y que un mismo paso en la misma sesión nunca mande dos veces al mismo número.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb, type MemoryDb } from "@/lib/agent/testing/memory-db";
import type { FlowExecutionContext } from "../types";

const sendText = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => ({ id: "wamid-1" })));
/** ¿Tiene WhatsApp? Lo que contesta Evolution antes de abrirle el chat a un contacto que nunca escribió. */
const checkWhatsappNumber = vi.hoisted(() =>
  vi.fn(async (_config: unknown, _instance: unknown, phone: string): Promise<{ exists: boolean; jid: string | null }> => ({ exists: true, jid: `${phone.replace("+", "")}@s.whatsapp.net` })),
);
vi.mock("@/lib/evolution-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/evolution-client")>("@/lib/evolution-client");
  return { ...actual, sendText, checkWhatsappNumber, sendMedia: vi.fn(async () => ({ id: "wamid-media" })), sendWhatsAppAudio: vi.fn(async () => ({ id: "wamid-audio" })) };
});
const evolutionConfig = vi.hoisted(() => ({ value: { baseUrl: "https://evo.test", apiKey: "k", instancePrefix: "t" } as { baseUrl: string; apiKey: string; instancePrefix: string } | null }));
vi.mock("@/lib/evolution-config", () => ({
  getEvolutionConfig: vi.fn(async () => evolutionConfig.value),
  getEvolutionConfigStrict: vi.fn(async () => (evolutionConfig.value ? { kind: "ok", config: evolutionConfig.value } : { kind: "missing" })),
}));

const { sendWhatsAppNumberNode, resolveWhatsAppTarget } = await import("./send-whatsapp-number");
const { WHATSAPP_HOURLY_LIMIT } = await import("@/lib/channels/whatsapp-limits");

const WS = "ws-1";
const CH = "ch-wa";

let allowSend = true;
let db: MemoryDb;
let skipped: string[] = [];

function world(extra: Record<string, Array<Record<string, unknown>>> = {}) {
  allowSend = true;
  return memoryDb(
    {
      channels: [
        { id: CH, workspace_id: WS, provider: "evolution", platform: "whatsapp", evolution_instance: "inst-1", late_account_id: null, email_address: null, is_active: true },
        { id: "ch-ig", workspace_id: WS, provider: "zernio", platform: "instagram", evolution_instance: null, late_account_id: "acc", email_address: null, is_active: true },
        { id: "ch-otro", workspace_id: "ws-otro", provider: "evolution", platform: "whatsapp", evolution_instance: "inst-x", late_account_id: null, email_address: null, is_active: true },
      ],
      contacts: [
        { id: "c-ana", workspace_id: WS, phone: "+5491122334455", do_not_contact: false },
        { id: "c-dnc", workspace_id: WS, phone: "+5491199998888", do_not_contact: true },
        { id: "c-sinconv", workspace_id: WS, phone: "+5491100001111", do_not_contact: false },
      ],
      conversations: [{ id: "conv-ana", workspace_id: WS, channel_id: CH, contact_id: "c-ana" }],
      contact_channels: [{ channel_id: CH, contact_id: "c-ana", platform_sender_id: "5491122334455@s.whatsapp.net" }],
      flow_send_claims: [],
      analytics_events: [],
      messages: [],
      ...extra,
    },
    {
      unique: {
        flow_send_claims: (a, b) => a.session_id === b.session_id && a.node_id === b.node_id && a.target === b.target,
        contact_channels: (a, b) => a.channel_id === b.channel_id && a.platform_sender_id === b.platform_sender_id,
      },
      rpc: {
        // La función única de contactos en modo `find_only`: solo busca por teléfono.
        find_or_create_contact: (args, d) => {
          const identity = (args.p_identity ?? {}) as { phone?: string };
          const found = d.rows("contacts").find((c) => c.phone === identity.phone && c.workspace_id === args.p_workspace_id);
          if (args.p_mode !== "find_only") throw new Error("este paso nunca crea contactos");
          return { contact_id: found?.id ?? null, created: false, matched_by: found ? "phone" : null, conflicts: [], status: found ? "found" : "not_found" };
        },
        claim_automated_send: () => allowSend,
      },
    },
  );
}

const ctx = (over: Partial<FlowExecutionContext> = {}): FlowExecutionContext => ({
  triggerId: "t",
  flowId: "flow-1",
  channelId: "",
  contactId: null,
  conversationId: "",
  workspaceId: WS,
  incomingMessage: {},
  variables: { webhook: { body: { telefono: "+54 9 11 5555-0000", nombre: "Lead Nuevo" } } },
  onStepSkipped: (s) => skipped.push(s.label),
  ...over,
});

const run = (data: Parameters<typeof sendWhatsAppNumberNode.execute>[0]["data"], context = ctx(), sessionId = "sess-1", nodeId = "n1") =>
  sendWhatsAppNumberNode.execute({
    supabase: db.client,
    node: { id: nodeId, type: "action", position: { x: 0, y: 0 }, data: { label: "Avisar a Ana" } } as never,
    data,
    context,
    sessionId,
    runtime: { executeFlow: async () => {} },
  } as never);

const events = (type: string) => db.rows("analytics_events").filter((e) => e.event_type === type);

beforeEach(() => {
  sendText.mockClear();
  evolutionConfig.value = { baseUrl: "https://evo.test", apiKey: "k", instancePrefix: "t" };
  skipped = [];
  db = world();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("resolveWhatsAppTarget (puro)", () => {
  it("un número fijo se normaliza", () => {
    expect(resolveWhatsAppTarget({ to: "fixed", fixedPhone: "+54 9 11 2233-4455" }, {})).toEqual({ ok: true, phone: "+5491122334455" });
    expect(resolveWhatsAppTarget({ fixedPhone: "0054 9 11 2233 4455" }, {})).toEqual({ ok: true, phone: "+5491122334455" });
  });
  it("el número de una variable, con o sin llaves", () => {
    const vars = { webhook: { body: { telefono: "(+57) 300 123 4567" } } };
    expect(resolveWhatsAppTarget({ to: "variable", toVariable: "{{webhook.body.telefono}}" }, vars)).toEqual({ ok: true, phone: "+573001234567" });
    expect(resolveWhatsAppTarget({ to: "variable", toVariable: "webhook.body.telefono" }, vars)).toEqual({ ok: true, phone: "+573001234567" });
  });
  it("variable vacía, sin elegir, número inválido o corto: se rechaza con el motivo", () => {
    expect(resolveWhatsAppTarget({ to: "variable", toVariable: "{{webhook.body.nada}}" }, {})).toMatchObject({ ok: false, reason: expect.stringContaining("no existe o está vacía") });
    expect(resolveWhatsAppTarget({ to: "variable", toVariable: "" }, {})).toMatchObject({ ok: false });
    expect(resolveWhatsAppTarget({ to: "fixed", fixedPhone: "" }, {})).toMatchObject({ ok: false, reason: expect.stringContaining("Falta") });
    expect(resolveWhatsAppTarget({ to: "fixed", fixedPhone: "12345" }, {})).toMatchObject({ ok: false, reason: expect.stringContaining("no es válido") });
    expect(resolveWhatsAppTarget({ to: "fixed", fixedPhone: "hola" }, {})).toMatchObject({ ok: false });
  });
});

describe("Enviar WhatsApp a un número", () => {
  it("no necesita contacto y se reconoce por su alias de acción", () => {
    expect(sendWhatsAppNumberNode.needsContact).toBe(false);
    expect(sendWhatsAppNumberNode.aliases).toEqual([{ nodeType: "action", actionType: "send_whatsapp_number" }]);
  });

  it("a un número fijo que no es de nadie: manda con Evolution, sin crear contacto ni conversación, y queda en el historial", async () => {
    await run({ to: "fixed", fixedPhone: "+54 9 11 7777-0000", channelId: CH, text: "Nuevo lead: {{webhook.body.nombre}}" });
    expect(sendText).toHaveBeenCalledTimes(1);
    expect(sendText.mock.calls[0].slice(1)).toEqual(["inst-1", "+5491177770000", "Nuevo lead: Lead Nuevo"]);
    expect(db.rows("contacts")).toHaveLength(3); // no se creó nadie
    expect(db.rows("conversations")).toHaveLength(1);
    expect(db.rows("messages")).toHaveLength(0);
    expect(events("whatsapp_number_sent")).toEqual([
      expect.objectContaining({ workspace_id: WS, flow_id: "flow-1", contact_id: null, metadata: expect.objectContaining({ nodeId: "n1", to: "+5491177770000", text: "Nuevo lead: Lead Nuevo", result: "sent" }) }),
    ]);
  });

  it("el número de una variable", async () => {
    await run({ to: "variable", toVariable: "{{webhook.body.telefono}}", channelId: CH, text: "Hola" });
    expect(sendText.mock.calls[0].slice(2, 3)).toEqual(["+5491155550000"]);
  });

  it("variable vacía: se saltea con el motivo, avisa y no manda", async () => {
    await run({ to: "variable", toVariable: "{{webhook.body.no_existe}}", channelId: CH, text: "Hola" });
    expect(sendText).not.toHaveBeenCalled();
    expect(events("node_skipped")).toEqual([expect.objectContaining({ metadata: expect.objectContaining({ nodeId: "n1", nodeType: "send_whatsapp_number", reason: expect.stringContaining("no existe o está vacía") }) })]);
    expect(skipped).toEqual(["Avisar a Ana"]);
    expect(db.rows("flow_send_claims")).toHaveLength(0);
  });

  it("número inválido: se saltea con el motivo", async () => {
    await run({ to: "fixed", fixedPhone: "123", channelId: CH, text: "Hola" });
    expect(sendText).not.toHaveBeenCalled();
    expect(events("node_skipped")[0].metadata).toMatchObject({ reason: expect.stringContaining("no es válido") });
  });

  it("sin canal, con un canal que no es de WhatsApp o de otro workspace: se saltea", async () => {
    for (const channelId of [undefined, "ch-ig", "ch-otro", "no-existe"]) {
      db = world();
      skipped = [];
      await run({ to: "fixed", fixedPhone: "+5491177770000", channelId, text: "Hola" });
      expect(sendText).not.toHaveBeenCalled();
      expect(events("node_skipped"), String(channelId)).toHaveLength(1);
      expect(skipped).toHaveLength(1);
    }
  });

  it("un canal de WhatsApp desconectado se saltea", async () => {
    db.rows("channels").find((c) => c.id === CH)!.is_active = false;
    await run({ to: "fixed", fixedPhone: "+5491177770000", channelId: CH, text: "Hola" });
    expect(sendText).not.toHaveBeenCalled();
    expect(events("node_skipped")).toHaveLength(1);
  });

  it("mensaje vacío: se saltea", async () => {
    await run({ to: "fixed", fixedPhone: "+5491177770000", channelId: CH, text: "   " });
    expect(sendText).not.toHaveBeenCalled();
    expect(events("node_skipped")[0].metadata).toMatchObject({ reason: expect.stringContaining("vacío") });
  });

  it("el número de un contacto marcado «no contactar»: no se manda y queda anotado", async () => {
    await run({ to: "fixed", fixedPhone: "+54 9 11 9999-8888", channelId: CH, text: "Hola" });
    expect(sendText).not.toHaveBeenCalled();
    expect(events("node_skipped")[0]).toMatchObject({ contact_id: "c-dnc", metadata: expect.objectContaining({ reason: expect.stringContaining("no contactar") }) });
  });

  it("el número de un contacto con conversación en ese canal: el mensaje queda guardado en su conversación", async () => {
    await run({ to: "fixed", fixedPhone: "+5491122334455", channelId: CH, text: "Hola Ana" });
    expect(sendText).toHaveBeenCalledTimes(1);
    expect(db.rows("messages")).toEqual([expect.objectContaining({ conversation_id: "conv-ana", direction: "outbound", text: "Hola Ana", status: "sent", sent_by_flow_id: "flow-1", sent_by_node_id: "n1" })]);
    expect(events("whatsapp_number_sent")[0]).toMatchObject({ contact_id: "c-ana" });
    expect(db.rows("conversations")).toHaveLength(1);
  });

  it("un contacto sin conversación en ese canal (agendó y nunca escribió): se le abre el chat y el mensaje queda guardado ahí", async () => {
    await run({ to: "fixed", fixedPhone: "+5491100001111", channelId: CH, text: "Hola, te confirmo la llamada" });
    expect(checkWhatsappNumber).toHaveBeenCalledTimes(1);
    expect(sendText).toHaveBeenCalledTimes(1);
    const conv = db.rows("conversations").find((c) => c.contact_id === "c-sinconv");
    expect(conv).toMatchObject({ channel_id: CH, workspace_id: WS });
    expect(db.rows("contact_channels")).toContainEqual(expect.objectContaining({ contact_id: "c-sinconv", channel_id: CH, platform_sender_id: "+5491100001111" }));
    expect(db.rows("messages")).toEqual([
      expect.objectContaining({ conversation_id: conv?.id, direction: "outbound", text: "Hola, te confirmo la llamada", status: "sent", sent_by_flow_id: "flow-1", sent_by_node_id: "n1" }),
    ]);
    expect(events("whatsapp_number_sent")[0]).toMatchObject({ contact_id: "c-sinconv" });
  });

  it("si ese número no tiene WhatsApp, o no se puede comprobar, sale igual como antes: directo y sin abrir chat", async () => {
    checkWhatsappNumber.mockResolvedValueOnce({ exists: false, jid: null });
    await run({ to: "fixed", fixedPhone: "+5491100001111", channelId: CH, text: "Hola" });
    checkWhatsappNumber.mockRejectedValueOnce(new Error("evolution caído"));
    await run({ to: "fixed", fixedPhone: "+5491100001111", channelId: CH, text: "Hola" }, ctx(), "sess-2");
    expect(sendText).toHaveBeenCalledTimes(2);
    expect(db.rows("conversations")).toHaveLength(1);
    expect(db.rows("messages")).toHaveLength(0);
    expect(events("whatsapp_number_sent")).toHaveLength(2);
  });

  it("si el número ya está vinculado a OTRO contacto en ese canal, no se toca su chat: sale directo", async () => {
    db = world({
      contact_channels: [
        { channel_id: CH, contact_id: "c-ana", platform_sender_id: "5491122334455@s.whatsapp.net" },
        { channel_id: CH, contact_id: "c-otro", platform_sender_id: "+5491100001111" },
      ],
    });
    await run({ to: "fixed", fixedPhone: "+5491100001111", channelId: CH, text: "Hola" });
    expect(sendText).toHaveBeenCalledTimes(1);
    expect(db.rows("conversations")).toHaveLength(1);
    expect(db.rows("messages")).toHaveLength(0);
  });

  it("nunca dos veces: el mismo paso, en la misma sesión y al mismo número, manda una sola", async () => {
    const data = { to: "fixed" as const, fixedPhone: "+5491177770000", channelId: CH, text: "Hola" };
    await run(data);
    await run(data);
    expect(sendText).toHaveBeenCalledTimes(1);
    expect(events("node_skipped")[0].metadata).toMatchObject({ duplicate: true });
    expect(db.rows("flow_send_claims")).toHaveLength(1);
  });

  it("otra sesión, otro paso u otro número SÍ mandan", async () => {
    const data = { to: "fixed" as const, fixedPhone: "+5491177770000", channelId: CH, text: "Hola" };
    await run(data, ctx(), "sess-1", "n1");
    await run(data, ctx(), "sess-2", "n1");
    await run(data, ctx(), "sess-1", "n2");
    await run({ ...data, fixedPhone: "+5491177771111" }, ctx(), "sess-1", "n1");
    expect(sendText).toHaveBeenCalledTimes(4);
  });

  it("el tope por hora del canal: sin lugar no se manda y queda anotado", async () => {
    allowSend = false;
    await run({ to: "fixed", fixedPhone: "+5491177770000", channelId: CH, text: "Hola" });
    expect(sendText).not.toHaveBeenCalled();
    expect(events("node_skipped")[0].metadata).toMatchObject({ rate_limited: true });
    const call = db.rpcCalls.find((c) => c.name === "claim_automated_send");
    expect(call?.args).toEqual({ p_channel_id: CH, p_limit: WHATSAPP_HOURLY_LIMIT });
    expect(WHATSAPP_HOURLY_LIMIT).toBe(200);
  });

  it("si Evolution rechaza el envío, no lanza: queda anotado como fallido", async () => {
    sendText.mockRejectedValueOnce(new Error("instance closed"));
    await run({ to: "fixed", fixedPhone: "+5491177770000", channelId: CH, text: "Hola" });
    expect(events("whatsapp_number_failed")).toHaveLength(1);
    expect(events("whatsapp_number_sent")).toHaveLength(0);
  });

  it("sin configuración de WhatsApp en el entorno, se saltea", async () => {
    evolutionConfig.value = null;
    await run({ to: "fixed", fixedPhone: "+5491177770000", channelId: CH, text: "Hola" });
    expect(sendText).not.toHaveBeenCalled();
    expect(events("node_skipped")).toHaveLength(1);
  });

  it("un error de la base al buscar el contacto NO se toma como «no es de nadie»: no se manda", async () => {
    db = memoryDb({ channels: db.rows("channels"), flow_send_claims: [], analytics_events: [] }, { rpc: { find_or_create_contact: () => { throw new Error("db caida"); }, claim_automated_send: () => true } });
    await run({ to: "fixed", fixedPhone: "+5491177770000", channelId: CH, text: "Hola" });
    expect(sendText).not.toHaveBeenCalled();
    expect(events("node_skipped")[0].metadata).toMatchObject({ reason: expect.stringContaining("No pude comprobar") });
  });

  it("nunca crea contactos: solo usa la búsqueda find_only", async () => {
    await run({ to: "fixed", fixedPhone: "+5491177770000", channelId: CH, text: "Hola" });
    const modes = db.rpcCalls.filter((c) => c.name === "find_or_create_contact").map((c) => c.args.p_mode);
    expect(modes).toEqual(["find_only"]);
  });
});

describe("horario de envío", () => {
  // Costa Rica es UTC-6 y no tiene horario de verano.
  const worldWithZone = () => {
    db = world({ workspaces: [{ id: WS, timezone: "America/Costa_Rica" }], scheduled_jobs: [], flow_sessions: [{ id: "sess-1" }] });
  };
  const withWindow = { to: "fixed" as const, fixedPhone: "+5491177770000", channelId: CH, text: "Hola", windowEnabled: true, windowFrom: "08:00", windowTo: "21:00" };

  it("fuera del horario no manda: deja el paso para cuando abre, sin reservar ni gastar el tope", async () => {
    worldWithZone();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-10T05:00:00Z")); // 23:00 en Costa Rica
    try {
      await run(withWindow);
    } finally {
      vi.useRealTimers();
    }
    expect(sendText).not.toHaveBeenCalled();
    // Vuelve a correr ESTE paso mañana a las 08:00 (14:00 UTC).
    const jobs = db.rows("scheduled_jobs");
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ type: "resume_flow", run_at: "2026-11-10T14:00:00.000Z" });
    expect((jobs[0].payload as { rerunNode?: boolean }).rerunNode).toBe(true);
    // No reservó el envío ni pidió lugar en el tope por hora: al volver puede mandar.
    expect(db.rows("flow_send_claims")).toHaveLength(0);
    expect(db.rpcCalls.filter((c) => c.name === "claim_automated_send")).toHaveLength(0);
    expect(events("node_deferred")).toHaveLength(1);
    expect(events("node_skipped")).toHaveLength(0);
  });

  it("dentro del horario manda como siempre", async () => {
    worldWithZone();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-09T21:00:00Z")); // 15:00 en Costa Rica
    try {
      await run(withWindow);
    } finally {
      vi.useRealTimers();
    }
    expect(sendText).toHaveBeenCalledTimes(1);
    expect(db.rows("scheduled_jobs")).toHaveLength(0);
  });

  it("al volver (rerun) dentro del horario manda una sola vez", async () => {
    worldWithZone();
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-11-10T05:00:00Z"));
      await run(withWindow);
      vi.setSystemTime(new Date("2026-11-10T14:00:00Z")); // abre la ventana
      await run(withWindow);
    } finally {
      vi.useRealTimers();
    }
    expect(sendText).toHaveBeenCalledTimes(1);
    expect(db.rows("flow_send_claims")).toHaveLength(1);
  });

  it("sin el horario prendido, sale a cualquier hora (igual que antes)", async () => {
    worldWithZone();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-10T09:00:00Z")); // 03:00 en Costa Rica
    try {
      await run({ to: "fixed", fixedPhone: "+5491177770000", channelId: CH, text: "Hola" });
    } finally {
      vi.useRealTimers();
    }
    expect(sendText).toHaveBeenCalledTimes(1);
    expect(db.rows("scheduled_jobs")).toHaveLength(0);
  });

  it("un horario mal armado no frena el envío: sale como siempre", async () => {
    worldWithZone();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-10T09:00:00Z"));
    try {
      await run({ ...withWindow, windowFrom: "21:00", windowTo: "08:00" });
    } finally {
      vi.useRealTimers();
    }
    expect(sendText).toHaveBeenCalledTimes(1);
  });
});

describe("«No mandar si ya le escribiste»", () => {
  const START = "2026-11-12T20:00:00.000Z";
  const data = { to: "fixed" as const, fixedPhone: "+54 9 11 2233-4455", channelId: CH, text: "Hola, vi que agendaste", skipIfTeamWrote: true };
  const conversations = [{ id: "conv-ana", workspace_id: WS, channel_id: CH, contact_id: "c-ana", platform: "whatsapp" }];
  const sessions = [{ id: "sess-1", created_at: START }];
  const msg = (origin: string, created_at: string, direction = "outbound") => ({ id: `m-${origin}-${created_at}`, conversation_id: "conv-ana", direction, origin, created_at });

  it("si le escribiste desde el teléfono después de que arrancó, no sale y queda el motivo", async () => {
    db = world({ conversations, flow_sessions: sessions, messages: [msg("external", "2026-11-12T20:30:00.000Z")] });
    await run(data);
    expect(sendText).not.toHaveBeenCalled();
    expect(events("node_skipped")).toEqual([expect.objectContaining({ contact_id: "c-ana", metadata: expect.objectContaining({ team_wrote: true }) })]);
  });

  it("lo mismo si le escribieron desde la bandeja", async () => {
    db = world({ conversations, flow_sessions: sessions, messages: [msg("user", "2026-11-12T20:05:00.000Z")] });
    await run(data);
    expect(sendText).not.toHaveBeenCalled();
  });

  it("no frenan: lo que escribiste antes de que arrancara, automatizaciones, difusiones, el agente ni lo que escribió el contacto", async () => {
    db = world({
      conversations,
      flow_sessions: sessions,
      messages: [msg("external", "2026-11-12T19:59:00.000Z"), msg("flow", "2026-11-12T20:10:00.000Z"), msg("broadcast", "2026-11-12T20:11:00.000Z"), msg("agent", "2026-11-12T20:12:00.000Z"), msg("external", "2026-11-12T20:13:00.000Z", "inbound")],
    });
    await run(data);
    expect(sendText).toHaveBeenCalledTimes(1);
  });

  it("con la opción apagada sale aunque ya le hayas escrito", async () => {
    db = world({ conversations, flow_sessions: sessions, messages: [msg("external", "2026-11-12T20:30:00.000Z")] });
    await run({ ...data, skipIfTeamWrote: false });
    expect(sendText).toHaveBeenCalledTimes(1);
  });

  it("cuenta las horas antes de que arrancara si se las pusiste (le pasaste el link y agendó al rato)", async () => {
    db = world({ conversations, flow_sessions: sessions, messages: [msg("external", "2026-11-12T19:30:00.000Z")] });
    await run({ ...data, teamWroteHoursBefore: 1 });
    expect(sendText).not.toHaveBeenCalled();
    expect(events("node_skipped")).toEqual([expect.objectContaining({ metadata: expect.objectContaining({ team_wrote: true }) })]);
  });

  it("lo de antes de esas horas no frena", async () => {
    db = world({ conversations, flow_sessions: sessions, messages: [msg("external", "2026-11-12T18:30:00.000Z")] });
    await run({ ...data, teamWroteHoursBefore: 1 });
    expect(sendText).toHaveBeenCalledTimes(1);
  });

  it("la misma persona guardada dos veces (+52 y +521): si le escribiste en el otro contacto, tampoco sale", async () => {
    db = world({
      contacts: [
        { id: "c-agenda", workspace_id: WS, phone: "+525511112222", do_not_contact: false },
        { id: "c-wpp", workspace_id: WS, phone: "+5215511112222", do_not_contact: false },
      ],
      conversations: [{ id: "conv-wpp", workspace_id: WS, channel_id: CH, contact_id: "c-wpp", platform: "whatsapp" }],
      flow_sessions: sessions,
      messages: [{ id: "m1", conversation_id: "conv-wpp", direction: "outbound", origin: "external", created_at: "2026-11-12T20:30:00.000Z" }],
    });
    await run({ ...data, fixedPhone: "+52 55 1111 2222" });
    expect(sendText).not.toHaveBeenCalled();
    expect(events("node_skipped")).toEqual([expect.objectContaining({ contact_id: "c-agenda", metadata: expect.objectContaining({ team_wrote: true }) })]);
  });

  it("un número que no es de ningún contacto pero le escribiste con el otro formato: tampoco sale", async () => {
    db = world({
      contacts: [{ id: "c-wpp", workspace_id: WS, phone: "+5491133334444", do_not_contact: false }],
      conversations: [{ id: "conv-wpp", workspace_id: WS, channel_id: CH, contact_id: "c-wpp", platform: "whatsapp" }],
      flow_sessions: sessions,
      messages: [{ id: "m1", conversation_id: "conv-wpp", direction: "outbound", origin: "user", created_at: "2026-11-12T20:30:00.000Z" }],
    });
    await run({ ...data, fixedPhone: "+54 11 3333 4444" });
    expect(sendText).not.toHaveBeenCalled();
  });
});

describe("phoneVariants y lookbackFrom (puros)", async () => {
  const { phoneVariants, lookbackFrom, normalizeHoursBefore } = await import("../team-wrote");
  it("México y Argentina con y sin el dígito del celular; los demás países tal cual", () => {
    expect(phoneVariants("+525511112222").sort()).toEqual(["+525511112222", "+5215511112222"].sort());
    expect(phoneVariants("+5215511112222").sort()).toEqual(["+525511112222", "+5215511112222"].sort());
    expect(phoneVariants("+5491133334444").sort()).toEqual(["+541133334444", "+5491133334444"].sort());
    expect(phoneVariants("+573001234567")).toEqual(["+573001234567"]);
    expect(phoneVariants("")).toEqual([]);
  });
  it("las horas antes restan al arranque; vacío, negativo o basura es 0; tope una semana", () => {
    expect(lookbackFrom("2026-11-12T20:00:00.000Z", 2)).toBe("2026-11-12T18:00:00.000Z");
    expect(lookbackFrom("2026-11-12T20:00:00.000Z", undefined)).toBe("2026-11-12T20:00:00.000Z");
    expect(normalizeHoursBefore(-3)).toBe(0);
    expect(normalizeHoursBefore("abc")).toBe(0);
    expect(normalizeHoursBefore(1000)).toBe(168);
  });
});
