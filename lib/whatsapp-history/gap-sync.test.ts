import { beforeEach, describe, expect, it, vi } from "vitest";
import { EvolutionError, type EvolutionStoredMessage } from "@/lib/evolution-client";

const saveLateChat = vi.fn();
vi.mock("./late-inbound", () => ({ saveLateChat }));

const {
  GAP_PASS_DELAYS_MS,
  GAP_RETRY_DELAYS_MS,
  groupByChat,
  runWhatsappGapSync,
  scheduleWhatsappGapSync,
  WHATSAPP_GAP_SYNC_JOB,
} = await import("./gap-sync");

const NOW = new Date("2026-12-02T15:00:00.000Z");
const CONFIG = { baseUrl: "https://evo.test", apiKey: "k", instancePrefix: "ssa" };

/** Un cliente de base minimo: cada tabla devuelve lo que se le da, encadene lo que encadene. */
function fakeDb(tables: Record<string, { data: unknown; error?: { message: string } | null }>) {
  return {
    from(table: string) {
      const result = tables[table] ?? { data: null, error: null };
      const chain: Record<string, unknown> = {};
      for (const method of ["select", "eq", "not", "lte", "order", "limit", "in", "is"]) {
        chain[method] = () => chain;
      }
      chain.maybeSingle = async () => ({ data: result.data, error: result.error ?? null });
      chain.then = (resolve: (v: unknown) => unknown) => resolve({ data: result.data, error: result.error ?? null });
      return chain;
    },
  } as never;
}

function channel(extra: Record<string, unknown> = {}) {
  return {
    id: "ch-1",
    workspace_id: "ws-1",
    platform: "whatsapp",
    provider: "evolution",
    is_active: true,
    evolution_instance: "ssa-abc",
    inbox_import: null,
    ...extra,
  };
}

const ts = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);

function record(id: string, remoteJid: string, iso: string, fromMe = false): EvolutionStoredMessage {
  return {
    key: { id, remoteJid, fromMe },
    pushName: fromMe ? null : "Persona de prueba",
    message: { conversation: `texto ${id}` },
    messageTimestamp: ts(iso),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  saveLateChat.mockResolvedValue({ conversationId: "conv-1", contactId: "c-1", messageId: null, unreadAdded: 1, messages: 1, createdConversation: false });
});

describe("scheduleWhatsappGapSync", () => {
  it("encola dos pasadas desde una hora antes del ultimo mensaje", async () => {
    const schedule = vi.fn().mockResolvedValue({ id: "j" });
    const outcome = await scheduleWhatsappGapSync(
      fakeDb({ conversations: { data: [{ last_message_at: "2026-12-02T10:00:00.000Z" }] } }),
      { id: "ch-1", workspace_id: "ws-1" },
      { now: () => NOW, schedule },
    );
    expect(outcome).toBe("scheduled");
    expect(schedule).toHaveBeenCalledTimes(GAP_PASS_DELAYS_MS.length);
    const [, type, payload, runAt, key] = schedule.mock.calls[0];
    expect(type).toBe(WHATSAPP_GAP_SYNC_JOB);
    expect(payload).toEqual({ workspaceId: "ws-1", channelId: "ch-1", since: "2026-12-02T09:00:00.000Z", pass: 0 });
    expect((runAt as Date).getTime()).toBe(NOW.getTime() + GAP_PASS_DELAYS_MS[0]);
    expect(key).toContain("ch-1");
  });

  it("un canal sin mensajes no encola nada (eso es «Importar historial»)", async () => {
    const schedule = vi.fn();
    const outcome = await scheduleWhatsappGapSync(fakeDb({ conversations: { data: [] } }), { id: "ch-1", workspace_id: "ws-1" }, { now: () => NOW, schedule });
    expect(outcome).toBe("no_history");
    expect(schedule).not.toHaveBeenCalled();
  });

  it("una pasada que ya estaba en la cola no es un error", async () => {
    const schedule = vi.fn().mockRejectedValue({ code: "23505" });
    const outcome = await scheduleWhatsappGapSync(
      fakeDb({ conversations: { data: [{ last_message_at: "2026-12-02T10:00:00.000Z" }] } }),
      { id: "ch-1", workspace_id: "ws-1" },
      { now: () => NOW, schedule },
    );
    expect(outcome).toBe("scheduled");
  });

  it("nunca lanza: si la base falla, avisa que no pudo", async () => {
    const outcome = await scheduleWhatsappGapSync(
      fakeDb({ conversations: { data: null, error: { message: "caida" } } }),
      { id: "ch-1", workspace_id: "ws-1" },
      { now: () => NOW, schedule: vi.fn() },
    );
    expect(outcome).toBe("failed");
  });
});

describe("groupByChat", () => {
  it("agrupa por chat y deja afuera grupos, estados y canales", () => {
    const groups = groupByChat([
      record("a", "5491100000001@s.whatsapp.net", "2026-12-02T12:00:00Z"),
      record("b", "5491100000001@s.whatsapp.net", "2026-12-02T12:01:00Z"),
      record("c", "120363000000000000@g.us", "2026-12-02T12:02:00Z"),
      record("d", "status@broadcast", "2026-12-02T12:03:00Z"),
      record("e", "98765432101234@lid", "2026-12-02T12:04:00Z"),
    ]);
    expect([...groups.keys()]).toEqual(["5491100000001@s.whatsapp.net", "98765432101234@lid"]);
    expect(groups.get("5491100000001@s.whatsapp.net")).toHaveLength(2);
  });
});

describe("runWhatsappGapSync", () => {
  const payload = { workspaceId: "ws-1", channelId: "ch-1", since: "2026-12-02T09:00:00.000Z", pass: 0 };

  it("lee de lo mas nuevo hacia atras, se detiene al pasar el inicio y guarda solo lo de la ventana", async () => {
    const findMessages = vi
      .fn()
      .mockResolvedValueOnce({
        total: 4,
        pages: 2,
        records: [
          record("n2", "5491100000001@s.whatsapp.net", "2026-12-02T14:00:00Z"),
          record("n1", "5491100000002@s.whatsapp.net", "2026-12-02T11:00:00Z"),
        ],
      })
      .mockResolvedValueOnce({
        total: 4,
        pages: 2,
        records: [
          record("n0", "5491100000001@s.whatsapp.net", "2026-12-02T09:30:00Z"),
          record("viejo", "5491100000001@s.whatsapp.net", "2026-12-01T09:00:00Z"),
        ],
      });

    const outcome = await runWhatsappGapSync(fakeDb({ channels: { data: channel() } }), payload, {
      now: () => NOW,
      getConfig: async () => CONFIG,
      findMessages,
      schedule: vi.fn(),
    });

    expect(findMessages).toHaveBeenCalledTimes(2);
    expect(saveLateChat).toHaveBeenCalledTimes(2);
    const ids = saveLateChat.mock.calls.flatMap((call) => (call[2] as { messages: Array<{ platformMessageId: string }> }).messages.map((m) => m.platformMessageId));
    expect(ids.sort()).toEqual(["n0", "n1", "n2"]);
    expect(outcome).toEqual({ kind: "done", scanned: 3, chats: 2, messages: 2, unread: 2, truncated: false });
  });

  it("un fallo de Evolution reagenda (1, 5 y 15 minutos) y despues se rinde", async () => {
    const schedule = vi.fn().mockResolvedValue({ id: "j" });
    const findMessages = vi.fn().mockRejectedValue(new EvolutionError("caido", 503));
    const deps = { now: () => NOW, getConfig: async () => CONFIG, findMessages, schedule };

    const first = await runWhatsappGapSync(fakeDb({ channels: { data: channel() } }), payload, deps);
    expect(first).toEqual({ kind: "retry", attempt: 1 });
    expect((schedule.mock.calls[0][3] as Date).getTime()).toBe(NOW.getTime() + GAP_RETRY_DELAYS_MS[0]);

    const last = await runWhatsappGapSync(fakeDb({ channels: { data: channel() } }), { ...payload, attempt: GAP_RETRY_DELAYS_MS.length }, deps);
    expect(last).toEqual({ kind: "gave_up" });
    expect(saveLateChat).not.toHaveBeenCalled();
  });

  it("no corre si hay una importacion completa en curso, ni con el canal apagado", async () => {
    const deps = { now: () => NOW, getConfig: async () => CONFIG, findMessages: vi.fn(), schedule: vi.fn() };
    const running = { kind: "whatsapp_history", run_id: "r", status: "running", cursor: null, step: 0, total: 0, scanned: 0, conversations: 0, messages: 0, failed: 0, retries: 0, started_at: NOW.toISOString(), updated_at: NOW.toISOString() };

    expect(await runWhatsappGapSync(fakeDb({ channels: { data: channel({ inbox_import: running }) } }), payload, deps)).toEqual({ kind: "import_running" });
    expect(await runWhatsappGapSync(fakeDb({ channels: { data: channel({ is_active: false }) } }), payload, deps)).toEqual({ kind: "channel_gone" });
    expect(deps.findMessages).not.toHaveBeenCalled();
  });
});
