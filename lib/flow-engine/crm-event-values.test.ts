import { describe, expect, it } from "vitest";
import { parseCrmValues, readCrmValues, readStatusChoice, writeCrmValues, writeStatusChoice } from "./crm-event-values";
import { crmEventMatches } from "./registry/triggers";

const tag = (tagName: string) => ({ event_type: "tag_added", payload: { tag_name: tagName } });

describe("valores de «Evento del CRM»", () => {
  it("el `value` viejo se lee como lista de uno; `values` gana", () => {
    expect(readCrmValues({ value: "vip" })).toEqual(["vip"]);
    expect(readCrmValues({ value: "vip", values: ["a", "b"] })).toEqual(["a", "b"]);
    expect(readCrmValues({ value: "" })).toEqual([]);
  });
  it("escribir deja la lista y vacía el viejo", () => {
    expect(writeCrmValues(["vip", " vip ", "cliente"])).toEqual({ values: ["vip", "cliente"], value: "" });
    expect(writeCrmValues([])).toEqual({ values: null, value: "" });
    expect(parseCrmValues("vip, cliente,")).toEqual(["vip", "cliente"]);
  });
  it("estados: un rol y varios estados", () => {
    expect(writeStatusChoice("setter", ["a", "b"])).toEqual(["setter:a", "setter:b"]);
    expect(writeStatusChoice("setter", [])).toEqual(["setter"]);
    expect(writeStatusChoice("", ["a"])).toEqual([]);
    expect(readStatusChoice(["setter:a", "setter:b"])).toEqual({ role: "setter", statuses: ["a", "b"] });
  });
});

describe("crmEventMatches con varios valores", () => {
  it("varias etiquetas: alcanza con una", () => {
    const c = { event: "tag_added", values: ["vip", "cliente"] };
    expect(crmEventMatches(c, tag("vip"))).toBe(true);
    expect(crmEventMatches(c, tag("Cliente"))).toBe(true);
    expect(crmEventMatches(c, tag("frio"))).toBe(false);
  });
  it("caracterización: el valor viejo sigue igual", () => {
    expect(crmEventMatches({ event: "tag_added", value: "vip" }, tag("vip"))).toBe(true);
    expect(crmEventMatches({ event: "tag_added", value: "vip" }, tag("otro"))).toBe(false);
    expect(crmEventMatches({ event: "tag_added", value: "" }, tag("otro"))).toBe(true);
  });
  it("varios estados del mismo rol", () => {
    const c = { event: "status_changed", values: ["setter:calificado", "setter:agendado"] };
    expect(crmEventMatches(c, { event_type: "status_changed", payload: { role: "setter", status: "agendado" } })).toBe(true);
    expect(crmEventMatches(c, { event_type: "status_changed", payload: { role: "setter", status: "nuevo" } })).toBe(false);
    expect(crmEventMatches(c, { event_type: "status_changed", payload: { role: "closer", status: "agendado" } })).toBe(false);
  });
});
