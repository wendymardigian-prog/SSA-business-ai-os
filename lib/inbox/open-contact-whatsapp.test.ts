import { beforeEach, describe, expect, it, vi } from "vitest";

const ensureWhatsappChat = vi.fn();
vi.mock("@/lib/inbox/start-whatsapp", () => ({ ensureWhatsappChat: (...args: unknown[]) => ensureWhatsappChat(...args) }));

import { openContactWhatsappChat } from "./open-contact-whatsapp";

type Row = Record<string, unknown>;

/** Un cliente de Supabase de mentira: cada tabla devuelve sus filas filtradas por los `eq` / `in` / `is` que se pidan. */
function fakeClient(tables: Record<string, Row[]>) {
  return {
    from(table: string) {
      let rows = [...(tables[table] ?? [])];
      const builder = {
        select: () => builder,
        eq: (col: string, val: unknown) => ((rows = rows.filter((r) => r[col] === val)), builder),
        in: (col: string, vals: unknown[]) => ((rows = rows.filter((r) => vals.includes(r[col]))), builder),
        is: (col: string, val: unknown) => ((rows = rows.filter((r) => (r[col] ?? null) === val)), builder),
        order: () => builder,
        limit: () => builder,
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        then: (resolve: (v: { data: Row[]; error: null }) => unknown) => resolve({ data: rows, error: null }),
      };
      return builder;
    },
  } as never;
}

const WS = "ws-1";
const WA1 = { id: "ch-1", workspace_id: WS, platform: "whatsapp", provider: "evolution", is_active: true, display_name: "WhatsApp +506 1", username: null, evolution_instance: "i1" };
const WA2 = { ...WA1, id: "ch-2", display_name: "WhatsApp +506 2", evolution_instance: "i2" };
const CONTACT = { id: "c-1", workspace_id: WS, phone: "+50688887777", whatsapp_phone: null, deleted_at: null };
const ALL_REPLY = { channels: { mode: "all", all: { scope: "own_unassigned", reply: true } } } as never;
const NO_REPLY = { channels: { mode: "all", all: { scope: "own_unassigned", reply: false } } } as never;

beforeEach(() => ensureWhatsappChat.mockReset());

describe("openContactWhatsappChat", () => {
  it("si ya hay chat en el número, lo devuelve sin abrir nada", async () => {
    const client = fakeClient({ channels: [WA1], contacts: [CONTACT], conversations: [{ id: "conv-1", channel_id: "ch-1", contact_id: "c-1", deleted_at: null }] });
    const r = await openContactWhatsappChat(client, { workspaceId: WS, permissions: ALL_REPLY, contactId: "c-1" });
    expect(r).toEqual({ ok: true, conversationId: "conv-1" });
    expect(ensureWhatsappChat).not.toHaveBeenCalled();
  });

  it("sin chat y con un solo número, lo abre vacío con el teléfono del contacto", async () => {
    ensureWhatsappChat.mockResolvedValue({ ok: true, conversationId: "conv-new" });
    const client = fakeClient({ channels: [WA1], contacts: [CONTACT], conversations: [] });
    const r = await openContactWhatsappChat(client, { workspaceId: WS, permissions: ALL_REPLY, contactId: "c-1" });
    expect(r).toEqual({ ok: true, conversationId: "conv-new" });
    expect(ensureWhatsappChat).toHaveBeenCalledWith(client, expect.objectContaining({ contactId: "c-1", phone: "+50688887777", preview: "", channel: { id: "ch-1", evolutionInstance: "i1" } }));
  });

  it("el teléfono que se pasa (el de la reunión) gana sobre el del contacto", async () => {
    ensureWhatsappChat.mockResolvedValue({ ok: true, conversationId: "conv-new" });
    const client = fakeClient({ channels: [WA1], contacts: [CONTACT], conversations: [] });
    await openContactWhatsappChat(client, { workspaceId: WS, permissions: ALL_REPLY, contactId: "c-1", phone: "+50611112222" });
    expect(ensureWhatsappChat).toHaveBeenCalledWith(client, expect.objectContaining({ phone: "+50611112222" }));
  });

  it("con varios números y sin chat, pregunta desde cuál", async () => {
    const client = fakeClient({ channels: [WA1, WA2], contacts: [CONTACT], conversations: [] });
    const r = await openContactWhatsappChat(client, { workspaceId: WS, permissions: ALL_REPLY, contactId: "c-1" });
    expect(r).toEqual({ ok: true, pickChannel: [{ id: "ch-1", label: "WhatsApp +506 1" }, { id: "ch-2", label: "WhatsApp +506 2" }] });
  });

  it("con varios números y un chat en uno, usa ese", async () => {
    const client = fakeClient({ channels: [WA1, WA2], contacts: [CONTACT], conversations: [{ id: "conv-2", channel_id: "ch-2", contact_id: "c-1", deleted_at: null }] });
    const r = await openContactWhatsappChat(client, { workspaceId: WS, permissions: ALL_REPLY, contactId: "c-1" });
    expect(r).toEqual({ ok: true, conversationId: "conv-2" });
  });

  it("un rol que no responde por WhatsApp no abre nada", async () => {
    const client = fakeClient({ channels: [WA1], contacts: [CONTACT], conversations: [] });
    const r = await openContactWhatsappChat(client, { workspaceId: WS, permissions: NO_REPLY, contactId: "c-1" });
    expect(r).toEqual({ ok: false, error: "Tu rol no puede escribir por WhatsApp." });
    expect(ensureWhatsappChat).not.toHaveBeenCalled();
  });

  it("un chat borrado de la bandeja no se vuelve a abrir", async () => {
    const client = fakeClient({ channels: [WA1], contacts: [CONTACT], conversations: [{ id: "conv-1", channel_id: "ch-1", contact_id: "c-1", deleted_at: "2026-12-01" }] });
    const r = await openContactWhatsappChat(client, { workspaceId: WS, permissions: ALL_REPLY, contactId: "c-1" });
    expect(r.ok).toBe(false);
    expect(ensureWhatsappChat).not.toHaveBeenCalled();
  });

  it("un contacto de otro negocio o borrado no se encuentra", async () => {
    const client = fakeClient({ channels: [WA1], contacts: [{ ...CONTACT, workspace_id: "otro" }], conversations: [] });
    const r = await openContactWhatsappChat(client, { workspaceId: WS, permissions: ALL_REPLY, contactId: "c-1" });
    expect(r).toEqual({ ok: false, error: "No encontré el contacto." });
  });

  it("si el número no tiene WhatsApp, devuelve el motivo", async () => {
    ensureWhatsappChat.mockResolvedValue({ ok: false, reason: "no_whatsapp", message: "Ese número no tiene WhatsApp." });
    const client = fakeClient({ channels: [WA1], contacts: [CONTACT], conversations: [] });
    const r = await openContactWhatsappChat(client, { workspaceId: WS, permissions: ALL_REPLY, contactId: "c-1" });
    expect(r).toEqual({ ok: false, error: "Ese número no tiene WhatsApp." });
  });
});
