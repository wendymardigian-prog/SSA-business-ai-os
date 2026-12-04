// @plantilla-quitar(servicios)
/**
 * Duplicar una variante con Servicios: la copia sale con su servicio, su camino y su portal
 * (`svc_copy_variant_setup`). Sin permiso para copiarlo no se crea nada; si la copia de la
 * configuración falla, la variante queda y vuelve el aviso.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { memoryDb, type MemoryDb } from "@/lib/agent/testing/memory-db";
import { COPY_SETUP_WARNING } from "@/lib/services/variant-copy";

const WS = "00000000-0000-4000-8000-000000000001";
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

let db: MemoryDb;
let role = "admin";
let roleId: string | null = null;
const svcRpc = vi.fn();

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/workspace", () => ({
  getWorkspace: async () => ({ user: { id: "user-1" }, workspace: { id: WS }, role, roleId, supabase: db.client }),
}));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: async () => db.client }));
vi.mock("@/lib/services/db", () => ({ svcRpc: (...args: unknown[]) => svcRpc(...args) }));

const actions = await import("@/lib/actions/products");

const configured = {
  journey_template: { v: 1, phases: [{ key: "ph_a", name: "Onboarding", items: [{ key: "it_a", kind: "checkbox", name: "Bienvenida" }] }] },
  service_settings: { v: 1, mode: "create" },
  portal_settings: { access: true },
};

const variant = (extra: Record<string, unknown> = {}) => ({
  id: U(20), workspace_id: WS, product_id: U(10), name: "Estándar", duration_type: "lifetime", duration_value: null,
  event_date: null, billing_type: "one_time", billing_interval: null, display_order: 0, price: 1497, archived_at: null, ...extra,
});

function seed(extra: Record<string, unknown> = {}, roles: Array<Record<string, unknown>> = []) {
  db = memoryDb({
    products: [{ id: U(10), workspace_id: WS, name: "Programa", product_type: "programa", status: "active", archived_at: null }],
    product_variants: [variant(extra)],
    workspace_roles: roles,
  });
}

beforeEach(() => {
  role = "admin";
  roleId = null;
  svcRpc.mockReset();
  svcRpc.mockResolvedValue({ ok: true, data: { status: "ok", needs_attention: 0 } });
});

describe("duplicar una variante con Servicios", () => {
  it("sin configuración de Servicios no llama a la copia", async () => {
    seed({ journey_template: { v: 1, phases: [] }, service_settings: {}, portal_settings: {} });
    const r = await actions.duplicateVariant(U(20));
    expect(r).toMatchObject({ ok: true });
    expect(svcRpc).not.toHaveBeenCalled();
    expect(db.rows("product_variants")).toHaveLength(2);
  });

  it("con servicio, camino y portal copia las tres partes a la variante nueva", async () => {
    seed(configured);
    const r = await actions.duplicateVariant(U(20));
    expect(r.ok).toBe(true);
    const copy = db.rows("product_variants").find((v) => v.id !== U(20))!;
    expect(svcRpc).toHaveBeenCalledTimes(1);
    expect(svcRpc.mock.calls[0][1]).toBe("svc_copy_variant_setup");
    expect(svcRpc.mock.calls[0][2]).toEqual({ p_from_variant_id: U(20), p_to_variant_id: copy.id, p_parts: ["journey", "service", "portal"] });
    expect(r.ok && r.data.warning).toBeFalsy();
  });

  it("sin permiso para configurar Servicios no crea nada", async () => {
    seed(configured, [{ id: "rol-1", workspace_id: WS, system_role: null, permissions: { keys: ["products.manage"], scopes: {} } }]);
    role = "member";
    roleId = "rol-1";
    const r = await actions.duplicateVariant(U(20));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/configurar Servicios/);
    expect(db.rows("product_variants")).toHaveLength(1);
    expect(svcRpc).not.toHaveBeenCalled();
  });

  it("si la copia de la configuración falla, la variante queda y vuelve el aviso", async () => {
    seed(configured);
    svcRpc.mockResolvedValue({ ok: false, error: { code: null, message: "No se pudo hacer", detail: null } });
    const r = await actions.duplicateVariant(U(20));
    expect(r.ok).toBe(true);
    expect(r.ok && r.data.warning).toBe(COPY_SETUP_WARNING);
    expect(db.rows("product_variants")).toHaveLength(2);
  });
});
