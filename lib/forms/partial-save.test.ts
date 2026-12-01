import { describe, expect, it, vi } from "vitest";
import type { FormField } from "./fields";
import type { LoadedForm } from "./submit";
import { savePartial, type PartialPorts, type PartialRow } from "./partial-save";

const VERSION = "33333333-3333-4333-8333-333333333333";
const SID = "44444444-4444-4444-8444-444444444444";

const fields: FormField[] = [
  { id: "1", key: "name", type: "short_text", label: "Nombre", required: true },
  { id: "2", key: "email", type: "email", label: "Email", required: true },
  { id: "3", key: "src", type: "hidden", label: "src", required: false, hidden: { source: "attribution", param: "utm_source" } },
  { id: "4", key: "secret", type: "hidden", label: "secret", required: false, hidden: { source: "fixed", value: "x" } },
];

const form = {
  id: "form-1",
  workspaceId: "ws-1",
  name: "Contacto",
  type: "custom",
  slug: "contacto",
  versionId: VERSION,
  versionNumber: 1,
  fields,
  workspaceTimezone: "UTC",
} as unknown as LoadedForm;

function ports(overrides: Partial<PartialPorts> = {}) {
  const saved: PartialRow[] = [];
  const scheduled: Array<{ partialId: string; minutes: number }> = [];
  const p: PartialPorts = {
    limit: async (spec) => ({ allowed: true, count: 1, max: spec.max }),
    limitKeys: { ip: (ip) => `ip:${ip}`, session: (f, s) => `s:${f}:${s}` },
    hashIp: () => "hash",
    loadForm: async () => form,
    save: async (row) => {
      saved.push(row);
      return { ok: true, id: "partial-1" };
    },
    scheduleAbandonCheck: async (input) => {
      scheduled.push(input);
    },
    abandonMinutes: async () => 30,
    ...overrides,
  };
  return { p, saved, scheduled };
}

const input = (payload: unknown) => ({ slug: "contacto", ip: "1.2.3.4", userAgent: "ua", cookieHeader: null, payload });

describe("savePartial", () => {
  it("guarda lo válido con la atribución y agenda el chequeo de sin terminar", async () => {
    const { p, saved, scheduled } = ports();
    const out = await savePartial(p, input({ session_id: SID, version_id: VERSION, answers: { name: "Ana", email: "mal", secret: "no" }, attribution: { utm_source: "ig", entry_url: "https://x.com/?utm_source=ig" } }));
    expect(out).toEqual({ status: 204, result: "saved" });
    expect(saved[0].answers).toEqual({ name: { label: "Nombre", type: "short_text", value: "Ana" }, src: { label: "src", type: "hidden", value: "ig" } });
    expect(saved[0].answeredCount).toBe(1);
    expect(saved[0].attribution).toMatchObject({ utm_source: "ig" });
    expect(saved[0].meta).toMatchObject({ ip_hash: "hash", origin: "public_page" });
    expect(JSON.stringify(saved[0].meta)).not.toContain("1.2.3.4");
    expect(scheduled).toEqual([{ partialId: "partial-1", formId: "form-1", minutes: 30 }]);
  });

  it("sin nada respondido no crea una fila", async () => {
    const { p, saved } = ports();
    expect(await savePartial(p, input({ session_id: SID, answers: { email: "mal" } }))).toEqual({ status: 204, result: "empty" });
    expect(saved).toHaveLength(0);
  });

  it("una visita que solo vio preguntas se guarda para las métricas, pero no agenda «sin terminar»", async () => {
    const { p, saved, scheduled } = ports();
    expect(await savePartial(p, input({ session_id: SID, answers: {}, seen_fields: ["name", "email", "secret"] }))).toEqual({ status: 204, result: "saved" });
    expect(saved[0]).toMatchObject({ answeredCount: 0, seenFields: ["name", "email"], answeredFields: [] });
    expect(scheduled).toHaveLength(0);
  });

  it("el honeypot se ignora en silencio", async () => {
    const { p, saved } = ports();
    expect(await savePartial(p, input({ session_id: SID, answers: { name: "Bot" }, honeypot: "spam" }))).toEqual({ status: 204, result: "ignored" });
    expect(saved).toHaveLength(0);
  });

  it("una versión vieja no se guarda; un pedido raro es 400", async () => {
    const { p } = ports();
    expect((await savePartial(p, input({ session_id: SID, version_id: "55555555-5555-4555-8555-555555555555", answers: { name: "A" } }))).status).toBe(409);
    expect((await savePartial(p, input({ session_id: "x", answers: {} }))).status).toBe(400);
  });

  it("una visita que ya envió no se vuelve a escribir ni agenda nada", async () => {
    const scheduleAbandonCheck = vi.fn(async () => undefined);
    const { p } = ports({ save: async () => ({ ok: false, reason: "completed" }), scheduleAbandonCheck });
    expect(await savePartial(p, input({ session_id: SID, answers: { name: "Ana" } }))).toEqual({ status: 204, result: "completed" });
    expect(scheduleAbandonCheck).not.toHaveBeenCalled();
  });

  it("respeta los topes y un formulario que no está", async () => {
    const limited = ports({ limit: async (spec) => ({ allowed: false, count: 999, max: spec.max }) });
    expect((await savePartial(limited.p, input({ session_id: SID, answers: { name: "Ana" } }))).status).toBe(429);
    const missing = ports({ loadForm: async () => null });
    expect((await savePartial(missing.p, input({ session_id: SID, answers: { name: "Ana" } }))).status).toBe(404);
  });
});
