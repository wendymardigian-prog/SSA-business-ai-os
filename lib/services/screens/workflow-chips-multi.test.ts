// @plantilla-quitar(servicios)
import { describe, expect, it } from "vitest";
import { remapWorkflowNodes, slotOf, slotsOf } from "./workflow-chips";

const template = {
  phases: [
    { key: "ph_aaaaaa", name: "Bienvenida", items: [{ key: "it_aaaaaa", name: "Llamada de Onboarding" }, { key: "it_bbbbbb", name: "Contrato" }] },
    { key: "ph_bbbbbb", name: "Entrega", items: [{ key: "it_cccccc", name: "Entrega final" }] },
  ],
};
const path = { variantId: "v1", productId: "p1", template };
const t = (config: Record<string, unknown>, triggerType = "service_item_completed") => ({ triggerType, config });

describe("slotsOf: todos los lugares que cubre", () => {
  it("varios pasos: aparece en cada uno de esta variante", () => {
    expect(slotsOf(path, t({ variant_ids: ["v1", "v2"], item_keys: ["it_aaaaaa", "it_cccccc", "it_otra00"] }))).toEqual(["item:it_aaaaaa", "item:it_cccccc"]);
  });
  it("«Contiene» se ubica por el nombre", () => {
    expect(slotsOf(path, t({ product_ids: ["p1"], item_match: "contains", item_name_contains: ["onboarding"] }))).toEqual(["item:it_aaaaaa"]);
    expect(slotsOf(path, t({ variant_id: "v1", phase_match: "contains", phase_name_contains: ["entrega"] }, "service_phase_started"))).toEqual(["phase_start:ph_bbbbbb"]);
  });
  it("otra variante o sin producto elegido: ningún lugar", () => {
    expect(slotsOf(path, t({ variant_ids: ["v2"], item_keys: ["it_aaaaaa"] }))).toEqual([]);
    expect(slotsOf(path, t({ item_keys: ["it_aaaaaa"] }))).toEqual([]);
  });
  it("la config vieja sigue ubicándose", () => {
    expect(slotsOf(path, t({ variant_id: "v1", item_key: "it_bbbbbb" }))).toEqual(["item:it_bbbbbb"]);
  });
});

describe("slotOf: un solo lugar (pausar huérfanos, copiar)", () => {
  it("una clave, vieja o en lista de uno", () => {
    expect(slotOf("v1", t({ variant_id: "v1", item_key: "it_aaaaaa" }))).toBe("item:it_aaaaaa");
    expect(slotOf("v1", t({ variant_id: "v1", item_keys: ["it_aaaaaa"] }))).toBe("item:it_aaaaaa");
  });
  it("varias claves o «Contiene»: no es de un solo lugar", () => {
    expect(slotOf("v1", t({ variant_id: "v1", item_keys: ["it_aaaaaa", "it_bbbbbb"] }))).toBeNull();
    expect(slotOf("v1", t({ variant_id: "v1", item_match: "contains", item_name_contains: ["x"] }))).toBeNull();
  });
});

describe("remapWorkflowNodes con listas", () => {
  it("cambia la clave dentro de `item_keys`", () => {
    const nodes = [{ id: "n", type: "trigger", data: { triggerType: "service_item_completed", item_keys: ["it_aaaaaa"], config: { item_keys: ["it_aaaaaa"] } } }];
    const out = remapWorkflowNodes(nodes, { it_aaaaaa: "it_zzzzzz" });
    expect(out?.[0].data?.item_keys).toEqual(["it_zzzzzz"]);
    expect((out?.[0].data?.config as Record<string, unknown>).item_keys).toEqual(["it_zzzzzz"]);
  });
});
