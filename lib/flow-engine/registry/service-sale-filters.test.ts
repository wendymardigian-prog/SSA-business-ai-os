// @plantilla-quitar(servicios)
/**
 * Los disparadores de Servicios con los filtros de la venta («Estado de pago de la venta», «Financiamiento») y las
 * variables `{{sale.*}}` de un flujo de servicio. La venta se lee de la base: acá, una base en memoria.
 */
import { describe, expect, it } from "vitest";
import { memoryDb } from "@/lib/agent/testing/memory-db";
import "./index";
import { getTrigger } from "./registry";

function setup(opts: { saleId?: string | null; sale?: Record<string, unknown> | null } = {}) {
  const saleId = opts.saleId === undefined ? "sa1" : opts.saleId;
  const db = memoryDb({
    services: [{ id: "s1", workspace_id: "ws", status: "active", product_snapshot: { product_name: "Programa", variant_name: "6 meses" }, starts_on: null, ends_on: null, light: "green", sale_id: saleId }],
    service_phases: [],
    sales: opts.sale === null ? [] : [{ id: "sa1", workspace_id: "ws", status: "paid", financing_type: "installments", final_amount: 1000, product_snapshot: { product_name: "Programa" }, attribution: {}, attribution_type: "last_touch", vendedor_id: null, setter_id: null, ...(opts.sale ?? {}) }],
    payments: [{ sale_id: "sa1", amount: 400, status: "paid" }],
  });
  // `svcSchema` pide `.schema("app_servicio")`: en memoria, la misma base.
  const client = Object.assign(Object.create(db.client as object), { schema: () => db.client });
  return (config: Record<string, unknown>) =>
    ({
      supabase: client,
      event: { id: "ev-1", workspace_id: "ws", event_type: "service_created", contact_id: null, member_user_id: null, payload: { service_id: "s1", product_id: "p1", variant_id: "v1" } },
      config,
      trigger: { id: "tr-1", flow_id: "flow-1", channel_id: null, type: "service_created", config, priority: 45, is_active: true },
      booking: null,
    }) as never;
}

describe("Servicios: filtros por la venta", () => {
  const def = getTrigger("service_created")!;

  it("sin filtros de venta arranca, aunque el servicio no tenga venta", async () => {
    expect(await def.eventMatches!(setup({ saleId: null })({}))).toBe(true);
  });
  it("estado de pago que coincide arranca; el que no, no", async () => {
    expect(await def.eventMatches!(setup()({ sale_statuses: ["paid"] }))).toBe(true);
    expect(await def.eventMatches!(setup()({ sale_statuses: ["pending_payment"] }))).toBe(false);
  });
  it("financiamiento", async () => {
    expect(await def.eventMatches!(setup()({ financing_types: ["installments"] }))).toBe(true);
    expect(await def.eventMatches!(setup()({ financing_types: ["full"] }))).toBe(false);
  });
  it("con un filtro de venta y sin venta (o borrada), no arranca", async () => {
    expect(await def.eventMatches!(setup({ saleId: null })({ sale_statuses: ["paid"] }))).toBe(false);
    expect(await def.eventMatches!(setup({ sale: null })({ sale_statuses: ["paid"] }))).toBe(false);
  });
  it("los filtros del servicio se siguen mirando primero", async () => {
    expect(await def.eventMatches!(setup()({ product_ids: ["p9"], sale_statuses: ["paid"] }))).toBe(false);
  });
});

describe("Servicios: variables de la venta", () => {
  it("el flujo recibe {{sale.*}} y conserva sale.id", async () => {
    const def = getTrigger("service_created")!;
    const vars = (await def.variablesFor!(setup()({}))) as { sale?: Record<string, string>; service?: Record<string, string> };
    expect(vars.sale?.id).toBe("sa1");
    expect(vars.sale?.status).toBe("Pagada");
    expect(vars.sale?.financing_type).toBeTruthy();
    expect(vars.sale?.balance).toBeTruthy();
    expect(vars.service?.product).toBe("Programa");
  });
  it("el esquema ofrece el grupo «De la venta» en «Solo si…» y «Condiciones»", async () => {
    const def = getTrigger("service_created")!;
    const schema = await def.variableSchema!({}, {} as never);
    const paths = schema.map((f) => f.path);
    expect(paths).toContain("sale.status");
    expect(paths).toContain("sale.financing_type");
    expect(paths.some((p) => p.startsWith("payment."))).toBe(false);
    expect(paths).not.toContain("sale.from_status");
  });
});
