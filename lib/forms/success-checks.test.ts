import { describe, it, expect } from "vitest";
import type { FormField } from "./fields";
import type { SuccessConfig } from "./success";
import { successProblems } from "./success-checks";
import { checkPublishable } from "./publish";

const fields = [{ key: "email", type: "email", label: "Email" }] as unknown as FormField[];

describe("successProblems: qué frena Publicar y qué solo se avisa", () => {
  it("una página sin dirección o sin evento frena", () => {
    expect(successProblems({ mode: "page", page: { kind: "page", dest: "url", url: "", params: [] } }, { fields }).blocking[0]).toContain("falta la dirección");
    expect(successProblems({ mode: "page", page: { kind: "page", dest: "url", url: "ftp://x", params: [] } }, { fields }).blocking[0]).toContain("http");
    expect(successProblems({ mode: "page", page: { kind: "page", dest: "event", eventTypeId: "", params: [] } }, { fields }).blocking[0]).toContain("falta elegir el evento");
  });

  it("una dirección con variables es válida", () => {
    expect(successProblems({ mode: "page", page: { kind: "page", dest: "url", url: "https://x.com/{{answer.email}}", params: [] } }, { fields }).blocking).toEqual([]);
  });

  it("una clave inválida frena; una fila vacía no", () => {
    const bad: SuccessConfig = { mode: "page", page: { kind: "page", dest: "url", url: "https://x.com", params: [{ key: "mal clave", value: { kind: "text", text: "x" } }, { key: "", value: { kind: "text", text: "" } }] } };
    expect(successProblems(bad, { fields }).blocking).toHaveLength(1);
  });

  it("un camino incompleto y un evento apagado solo avisan", () => {
    const cfg: SuccessConfig = {
      mode: "branches",
      branches: [{ id: "c_aaaa1111", name: "A", conditions: { logic: "and", conditions: [] }, result: { kind: "page", dest: "event", eventTypeId: "ev-off", params: [] } }],
      fallback: { kind: "message", title: "Hola" },
    };
    const p = successProblems(cfg, { fields, openEventIds: new Set(["ev-on"]) });
    expect(p.blocking).toEqual([]);
    expect(p.warnings.join(" ")).toContain("incompleto");
    expect(p.warnings.join(" ")).toContain("evento apagado");
    expect(p.byPath.c_aaaa1111).toMatchObject({ incomplete: ["no_conditions"], broken: true });
  });

  it("Publicar usa los mismos motivos", () => {
    const check = checkPublishable({
      type: "custom",
      slug: "mi-form",
      definition: { fields: [{ id: "f1", key: "email", type: "email", label: "Email", required: false }] },
      success: { mode: "page", page: { kind: "page", dest: "event", eventTypeId: "", params: [] } },
    });
    expect(check.ok).toBe(false);
    if (!check.ok) expect(check.reasons.join(" ")).toContain("falta elegir el evento");
  });
});
