// @plantilla-quitar(servicios)
import { describe, expect, it } from "vitest";
import { keyFilterMatchesEvent, nameInTemplate, nameMatches, parseNameTexts, readKeyFilter, writeKeyFilter } from "./key-filter";
import { serviceEventMatches } from "./automation";

const ev = (extra: Record<string, unknown> = {}) => ({ service_id: "s1", product_id: "p1", variant_id: "v1", ...extra });

describe("readKeyFilter / writeKeyFilter", () => {
  it("la clave vieja de un solo valor se lee como «Es cualquiera de» uno", () => {
    expect(readKeyFilter({ item_key: "it_aaaaaa" }, "item")).toEqual({ mode: "any_of", keys: ["it_aaaaaa"], texts: [] });
  });
  it("la lista nueva gana a la clave vieja", () => {
    expect(readKeyFilter({ item_key: "it_old000", item_keys: ["it_aaaaaa", "it_bbbbbb"] }, "item").keys).toEqual(["it_aaaaaa", "it_bbbbbb"]);
  });
  it("«Contiene» lee sus textos y no sus claves", () => {
    expect(readKeyFilter({ phase_match: "contains", phase_name_contains: ["onboarding"], phase_key: "ph_aaaaaa" }, "phase")).toEqual({ mode: "contains", keys: [], texts: ["onboarding"] });
  });
  it("escribir borra la clave vieja y deja una sola fuente", () => {
    expect(writeKeyFilter("item", { mode: "any_of", keys: ["it_aaaaaa", "it_aaaaaa"], texts: [] })).toEqual({ item_match: null, item_name_contains: null, item_keys: ["it_aaaaaa"], item_key: null });
    expect(writeKeyFilter("phase", { mode: "contains", keys: [], texts: [" bienvenida "] })).toEqual({ phase_match: "contains", phase_name_contains: ["bienvenida"], phase_keys: null, phase_key: null });
    expect(writeKeyFilter("item", { mode: "any_of", keys: [], texts: [] }).item_keys).toBeNull();
  });
  it("ida y vuelta", () => {
    const f = { mode: "any_of" as const, keys: ["it_aaaaaa", "it_bbbbbb"], texts: [] };
    expect(readKeyFilter(writeKeyFilter("item", f), "item")).toEqual(f);
  });
});

describe("nameMatches", () => {
  it("sin mayúsculas ni tildes, cualquiera de los textos", () => {
    expect(nameMatches("Llamada de Onboarding", ["onboarding"])).toBe(true);
    expect(nameMatches("Sesión de bienvenida", ["SESION"])).toBe(true);
    expect(nameMatches("Entrega final", ["onboarding", "entrega"])).toBe(true);
    expect(nameMatches("Entrega final", ["onboarding"])).toBe(false);
  });
  it("sin textos o sin nombre, no coincide", () => {
    expect(nameMatches("Onboarding", [])).toBe(false);
    expect(nameMatches(null, ["onboarding"])).toBe(false);
    expect(nameMatches("Onboarding", ["  "])).toBe(false);
  });
  it("parseNameTexts separa por coma", () => {
    expect(parseNameTexts("onboarding, bienvenida,, onboarding")).toEqual(["onboarding", "bienvenida"]);
  });
});

describe("nameInTemplate", () => {
  const tpl = { phases: [{ key: "ph_aaaaaa", name: "Inicio", items: [{ key: "it_aaaaaa", name: "Onboarding" }] }] };
  it("encuentra fase y paso por clave", () => {
    expect(nameInTemplate(tpl, "phase", "ph_aaaaaa")).toBe("Inicio");
    expect(nameInTemplate(tpl, "item", "it_aaaaaa")).toBe("Onboarding");
    expect(nameInTemplate(tpl, "item", "it_zzzzzz")).toBeNull();
    expect(nameInTemplate(null, "item", "it_aaaaaa")).toBeNull();
  });
});

describe("serviceEventMatches con varios pasos y fases", () => {
  it("dos pasos de dos variantes: cualquiera de los dos, nunca un tercero", () => {
    const c = { variant_ids: ["v1", "v2"], item_keys: ["it_aaaaaa", "it_bbbbbb"] };
    expect(serviceEventMatches(c, ev({ item_key: "it_aaaaaa" }))).toBe(true);
    expect(serviceEventMatches(c, ev({ variant_id: "v2", item_key: "it_bbbbbb" }))).toBe(true);
    expect(serviceEventMatches(c, ev({ item_key: "it_cccccc" }))).toBe(false);
  });
  it("caracterización: la config vieja de un paso corre igual que antes", () => {
    const c = { variant_id: "v1", item_key: "it_aaaaaa" };
    expect(serviceEventMatches(c, ev({ item_key: "it_aaaaaa" }))).toBe(true);
    expect(serviceEventMatches(c, ev({ item_key: "it_bbbbbb" }))).toBe(false);
    expect(serviceEventMatches({ phase_key: "ph_aaaaaa" }, ev({ phase_key: "ph_bbbbbb" }))).toBe(false);
  });
  it("sin paso elegido, cualquier paso", () => {
    expect(serviceEventMatches({ item_keys: [] }, ev({ item_key: "it_aaaaaa" }))).toBe(true);
  });
  it("«Contiene» no lo decide el evento (lo mira el disparador con el camino)", () => {
    expect(serviceEventMatches({ item_match: "contains", item_name_contains: ["onboarding"] }, ev({ item_key: "it_aaaaaa" }))).toBe(true);
    expect(keyFilterMatchesEvent({ mode: "contains", keys: [], texts: [] }, "it_aaaaaa")).toBe(true);
  });
});

import { nameMatchesPreview, sameNameKeys, serviceKeyProblems, servicePickerOptions } from "./service-picker";

describe("selector: sumar los que se llaman igual, «Hoy coincide con» y publicar", () => {
  const tplA = { phases: [{ key: "ph_aaaaaa", name: "Inicio", items: [{ key: "it_aaaaaa", name: "Onboarding" }, { key: "it_bbbbbb", name: "Contrato" }] }] };
  const tplB = { phases: [{ key: "ph_bbbbbb", name: "Inicio", items: [{ key: "it_cccccc", name: "onboarding " }] }] };
  const o = servicePickerOptions([
    { id: "p1", name: "Programa", variants: [{ id: "v1", name: "6 meses", journeyTemplate: tplA }, { id: "v2", name: "3 meses", journeyTemplate: tplB }] },
  ]);
  it("sumar los que se llaman igual, en las variantes elegidas", () => {
    expect(sameNameKeys(o, { productIds: ["p1"] }, "item", ["it_aaaaaa"])).toEqual(["it_aaaaaa", "it_cccccc"]);
    expect(sameNameKeys(o, { variantIds: ["v1"] }, "item", ["it_aaaaaa"])).toEqual(["it_aaaaaa"]);
    expect(sameNameKeys(o, {}, "phase", ["ph_aaaaaa"])).toEqual(["ph_aaaaaa", "ph_bbbbbb"]);
  });
  it("«Hoy coincide con»", () => {
    expect(nameMatchesPreview(o, {}, "item", ["ONBOARD"])).toEqual(["Programa · 6 meses › Inicio › Onboarding", "Programa · 3 meses › Inicio › onboarding"]);
  });
  it("publicar: «Contiene» sin texto y claves que ya no existen, una por una", () => {
    const node = (data: Record<string, unknown>) => ({ type: "trigger", data: { triggerType: "service_item_completed", ...data } });
    expect(serviceKeyProblems([node({ item_match: "contains", item_name_contains: [] })], o)).toEqual(["El disparador: escribí parte del nombre del paso."]);
    expect(serviceKeyProblems([node({ item_match: "contains", item_name_contains: ["x"] })], o)).toEqual([]);
    expect(serviceKeyProblems([node({ item_keys: ["it_aaaaaa", "it_cccccc"] })], o)).toEqual([]);
    expect(serviceKeyProblems([node({ item_keys: ["it_aaaaaa", "it_zzzzzz"] })], o)).toHaveLength(1);
  });
});
