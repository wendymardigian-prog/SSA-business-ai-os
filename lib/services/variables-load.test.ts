// @plantilla-quitar(servicios)
import { describe, expect, it } from "vitest";
import { memoryDb } from "@/lib/agent/testing/memory-db";
import { loadServiceVariables, loadServiceVariablesForContacts, mergeServiceVariables, SERVICE_HINT_KEY, serviceRefFromVariables, withoutIds } from "./variables-load";
import { interpolateVariables } from "@/lib/flow-engine/interpolate";

const C1 = "11111111-1111-4111-8111-111111111111";
const C2 = "22222222-2222-4222-8222-222222222222";
const S_OLD = "33333333-3333-4333-8333-333333333333";
const S_NEW = "44444444-4444-4444-8444-444444444444";
const SALE = "55555555-5555-4555-8555-555555555555";
const OWNER = "66666666-6666-4666-8666-666666666666";

function db() {
  const mem = memoryDb({
    services: [
      { id: S_OLD, workspace_id: "ws", contact_id: C1, status: "completed", product_snapshot: { product_name: "Programa", variant_name: "3 meses", duration_type: "months", duration_value: 3 }, product_variant_id: null, starts_on: "2026-01-01", ends_on: "2026-03-31", light: "grey", sale_id: null, owner_user_id: null, created_at: "2026-01-01T00:00:00Z" },
      { id: S_NEW, workspace_id: "ws", contact_id: C1, status: "active", product_snapshot: { product_name: "Programa", variant_name: "6 meses", duration_type: "months", duration_value: 6 }, product_variant_id: null, starts_on: "2026-12-03", ends_on: "2027-06-02", light: "green", sale_id: SALE, owner_user_id: OWNER, created_at: "2026-12-01T00:00:00Z" },
    ],
    service_phases: [{ service_id: S_NEW, name: "Arranque", status: "in_progress" }],
    workspaces: [{ id: "ws", timezone: "UTC" }],
  });
  const client = Object.assign(Object.create(mem.client as object), {
    schema: () => mem.client,
    rpc: async () => ({ data: [{ user_id: OWNER, full_name: "Laura Gómez", meta_name: null }], error: null }),
  });
  return client;
}

describe("loadServiceVariables", () => {
  it("el vigente de la persona: el activo, con fechas legibles, duración, responsable y fase", async () => {
    const vars = await loadServiceVariables(db(), { workspaceId: "ws", contactId: C1 });
    expect(interpolateVariables("{{service.start}} – {{service.end}} · {{service.duration}} · {{service.owner}} · {{service.status_label}} · {{service.phase}}", vars!)).toBe(
      "3 de diciembre de 2026 – 2 de junio de 2027 · 6 meses · Laura Gómez · Activo · Arranque",
    );
    expect((vars!.service as Record<string, unknown>).start_on).toBe("2026-12-03");
  });

  it("el que nombra el flujo gana al vigente", async () => {
    const vars = await loadServiceVariables(db(), { workspaceId: "ws", contactId: C1, serviceId: S_OLD });
    expect(interpolateVariables("{{service.variant}} {{service.status_label}} {{service.owner|sin responsable}}", vars!)).toBe("3 meses Terminado sin responsable");
  });

  it("sin servicios, null; otra persona no ve los de otra", async () => {
    expect(await loadServiceVariables(db(), { workspaceId: "ws", contactId: C2 })).toBeNull();
    expect(await loadServiceVariables(db(), { workspaceId: "otro", contactId: C1 })).toBeNull();
  });

  it("en lote: contacto → su vigente", async () => {
    const map = await loadServiceVariablesForContacts(db(), "ws", [C1, C2]);
    expect([...map.keys()]).toEqual([C1]);
    expect(((map.get(C1)!.service) as Record<string, unknown>).variant).toBe("6 meses");
  });
});

describe("mezclar con las variables de un flujo", () => {
  const loaded = { "service.id": S_NEW, "service.start": "3 de diciembre de 2026", service: { id: S_NEW, start: "3 de diciembre de 2026" }, sale: { id: SALE } };

  it("sin ids si el flujo no nombró el servicio: sus links firmados no cambian", () => {
    const next = mergeServiceVariables({ contact: { first_name: "Ana" } }, loaded, "existing-wins", { withIds: false });
    expect(next).not.toHaveProperty("sale");
    expect(next).not.toHaveProperty("service.id");
    expect((next.service as Record<string, unknown>).id).toBeUndefined();
    expect(interpolateVariables("{{service.start}}", next)).toBe("3 de diciembre de 2026");
    expect(withoutIds(loaded)).not.toHaveProperty("sale");
  });

  it("al arrancar gana lo del disparador; al retomar, lo fresco", () => {
    const prev = { service: { id: S_NEW, start: "viejo" } };
    expect((mergeServiceVariables(prev, loaded, "existing-wins").service as Record<string, unknown>).start).toBe("viejo");
    expect((mergeServiceVariables(prev, loaded, "fresh-wins").service as Record<string, unknown>).start).toBe("3 de diciembre de 2026");
  });

  it("de dónde leer: el servicio nombrado, la venta o la pista de un formulario", () => {
    expect(serviceRefFromVariables({ service: { id: S_NEW } })).toEqual({ serviceId: S_NEW, saleId: null, named: true });
    expect(serviceRefFromVariables({ sale: { id: SALE } })).toEqual({ serviceId: null, saleId: SALE, named: false });
    expect(serviceRefFromVariables({ [SERVICE_HINT_KEY]: { serviceId: null, saleId: SALE } })).toEqual({ serviceId: null, saleId: SALE, named: false });
    expect(serviceRefFromVariables({ service: { id: "no-es-uuid" } }).serviceId).toBeNull();
  });
});
