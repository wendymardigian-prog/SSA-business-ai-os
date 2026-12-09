import { describe, expect, it } from "vitest";
import { memoryDb } from "@/lib/agent/testing/memory-db";
import { applyAuditFilters, auditFilters, ENTITY_TYPE_LABELS, entityHref, pickEntityTypes, pickPersonIds } from "./audit-query";
import { COMMISSION_ACTION_LABELS } from "./audit-history";
import { buildHistoryQuery, runHistoryQuery } from "./audit-history";

describe("auditFilters", () => {
  it("sin nada, sin filtros", () => {
    expect(auditFilters({})).toEqual([]);
  });
  it("cada filtro pasa por la función compartida", () => {
    expect(auditFilters({ entityType: "sale" })).toEqual([{ column: "entity_type", op: "eq", value: "sale" }]);
    expect(auditFilters({ entityId: "e1" })).toEqual([{ column: "entity_id", op: "eq", value: "e1" }]);
    expect(auditFilters({ actorType: "system" })).toEqual([{ column: "actor_type", op: "eq", value: "system" }]);
    expect(auditFilters({ performedBy: "u1" })).toEqual([{ column: "performed_by", op: "eq", value: "u1" }]);
    expect(auditFilters({ fromIso: "2026-10-01T06:00:00Z", toIso: "2026-10-08T06:00:00Z" })).toEqual([{ column: "performed_at", op: "gte", value: "2026-10-01T06:00:00Z" }, { column: "performed_at", op: "lt", value: "2026-10-08T06:00:00Z" }]);
    expect(auditFilters({ actorLabel: "Job de mora" })).toEqual([{ column: "actor_label", op: "ilike", value: "%Job de mora%" }]);
    expect(auditFilters({ cursor: "2026-10-05T00:00:00Z" })).toEqual([{ column: "performed_at", op: "lt", value: "2026-10-05T00:00:00Z" }]);
  });
  it("una acción exacta filtra por igualdad; una parte, por prefijo", () => {
    expect(auditFilters({ action: "sale.created" })).toEqual([{ column: "action", op: "eq", value: "sale.created" }]);
    expect(auditFilters({ action: "sale." })).toEqual([{ column: "action", op: "ilike", value: "sale.%" }]);
    expect(auditFilters({ action: "pay" })).toEqual([{ column: "action", op: "ilike", value: "pay%" }]);
  });
  it("un tipo de actor desconocido se ignora y los comodines del texto no se cuelan", () => {
    expect(auditFilters({ actorType: "inventado" as never })).toEqual([]);
    expect(auditFilters({ actorLabel: "a%b_c" })[0].value).toBe("%a b c%");
  });
});

describe("Actividad: tipo de entidad y persona con varias opciones", () => {
  const U1 = "11111111-1111-4111-8111-111111111111";
  const U2 = "22222222-2222-4222-8222-222222222222";
  it("un link viejo con un solo valor es una lista de uno", () => {
    expect(pickEntityTypes("sale")).toEqual(["sale"]);
    expect(pickPersonIds(U1)).toEqual([U1]);
  });
  it("acepta la lista con comas y la clave repetida", () => {
    expect(pickEntityTypes("sale,payment")).toEqual(["sale", "payment"]);
    expect(pickEntityTypes(["sale", "payment"])).toEqual(["sale", "payment"]);
    expect(pickPersonIds(`${U1},${U2}`)).toEqual([U1, U2]);
    expect(pickPersonIds([U1, U2])).toEqual([U1, U2]);
  });
  it("lo inválido se descarta", () => {
    expect(pickEntityTypes("sale,a)or(b,Venta Grande,")).toEqual(["sale"]);
    expect(pickPersonIds(`u1,${U2},x)y`)).toEqual([U2]);
    expect(pickEntityTypes(undefined)).toEqual([]);
  });
  it("se arman como «cualquiera de estos»; vacío no filtra", () => {
    expect(auditFilters({ entityTypes: ["sale", "payment"], performedByIds: [U1] })).toEqual([
      { column: "entity_type", op: "in", value: ["sale", "payment"] },
      { column: "performed_by", op: "in", value: [U1] },
    ]);
    expect(auditFilters({ entityTypes: [], performedByIds: [] })).toEqual([]);
  });
});

describe("el historial de una entidad sigue haciendo lo mismo", () => {
  const rows = [
    { id: "1", entity_type: "sale", entity_id: "s1", action: "sale.created", performed_at: "2026-10-03T10:00:00Z", performed_by: "u1", actor_type: "user" },
    { id: "2", entity_type: "sale", entity_id: "s1", action: "sale.updated", performed_at: "2026-10-02T10:00:00Z", performed_by: "u1", actor_type: "user" },
    { id: "3", entity_type: "sale", entity_id: "s2", action: "sale.created", performed_at: "2026-10-04T10:00:00Z", performed_by: "u1", actor_type: "user" },
    { id: "4", entity_type: "payment", entity_id: "s1", action: "payment.paid", performed_at: "2026-10-05T10:00:00Z", performed_by: null, actor_type: "system" },
  ];
  it("trae solo la entidad pedida, de la más nueva a la más vieja, con su cursor", async () => {
    const db = memoryDb({ audit_log: rows });
    const first = await runHistoryQuery(db.client as never, buildHistoryQuery({ entityType: "sale", entityId: "s1", pageSize: 1 }));
    expect(first.ok && first.page.rows.map((r) => r.id)).toEqual(["1"]);
    expect(first.ok && first.page.nextCursor).toBe("2026-10-03T10:00:00Z");
    const second = await runHistoryQuery(db.client as never, buildHistoryQuery({ entityType: "sale", entityId: "s1", cursor: "2026-10-03T10:00:00Z", pageSize: 1 }));
    expect(second.ok && second.page.rows.map((r) => r.id)).toEqual(["2"]);
    expect(second.ok && second.page.nextCursor).toBeNull();
  });
  it("applyAuditFilters aplica los filtros a una consulta real", async () => {
    const db = memoryDb({ audit_log: rows });
    const { data } = await applyAuditFilters(db.client.from("audit_log").select("id") as never, auditFilters({ actorType: "system" })) as unknown as { data: Array<{ id: string }> };
    expect(data.map((r) => r.id)).toEqual(["4"]);
    const many = (await applyAuditFilters(db.client.from("audit_log").select("id") as never, auditFilters({ entityTypes: ["payment", "meta_ad"] }))) as unknown as { data: Array<{ id: string }> };
    expect(many.data.map((r) => r.id)).toEqual(["4"]);
  });
});

describe("entityHref", () => {
  it("lleva a la entidad cuando tiene pantalla; el pago, a su venta", () => {
    expect(entityHref("sale", "s1")).toBe("/dashboard/ventas/s1");
    expect(entityHref("payment", "p1", { sale_id: "s9" })).toBe("/dashboard/ventas/s9");
    expect(entityHref("payment", "p1", {})).toBeNull();
    expect(entityHref("contact", "c1")).toBe("/dashboard/contacts/c1");
    expect(entityHref("product", "x")).toBe("/dashboard/settings/productos/x");
    expect(entityHref("tag", "t")).toBeNull();
  });
});

describe("Comisiones en el historial", () => {
  it("la comisión lleva a su ficha y las dos entidades tienen nombre", () => {
    expect(entityHref("commission", "c1")).toBe("/dashboard/finanzas/comisiones?commission=c1");
    expect(entityHref("commission_rule", "r1")).toBeNull();
    expect(ENTITY_TYPE_LABELS.commission).toBe("Comisión");
    expect(ENTITY_TYPE_LABELS.commission_rule).toBe("Regla de comisión");
  });

  it("cada acción de comisiones tiene su texto en español, sin guiones bajos", () => {
    const actions = Object.keys(COMMISSION_ACTION_LABELS);
    expect(actions).toEqual(expect.arrayContaining(["commission.voided", "commission.person_assigned", "commission.payout_assigned", "commission.adjustment_created", "commission.roles_updated", "commission_rule.created", "commission_rule.updated", "commission_rule.paused", "commission_rule.archived", "commission_rule.reordered"]));
    for (const text of Object.values(COMMISSION_ACTION_LABELS)) expect(text).not.toMatch(/_/);
  });
});
