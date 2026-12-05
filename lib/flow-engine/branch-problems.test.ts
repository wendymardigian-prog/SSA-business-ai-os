import { describe, it, expect } from "vitest";
import { branchNodeProblems, rawConditionProblem } from "./branch-problems";
import { configProblems } from "./node-requirements";

describe("rawConditionProblem", () => {
  it("completa: null", () => {
    expect(rawConditionProblem({ field: "service.variant_id", operator: "is", value: "v1" })).toBeNull();
    expect(rawConditionProblem({ field: "x", operator: "is_empty" })).toBeNull();
    expect(rawConditionProblem({ field: "x", operator: "is_any_of", values: ["a"] })).toBeNull();
    expect(rawConditionProblem({ field: "x", operator: "between", value: "1", value2: "5" })).toBeNull();
  });
  it("sin campo, sin operador o sin valor", () => {
    expect(rawConditionProblem({ field: "", operator: "is", value: "a" })).toMatch(/dato/);
    expect(rawConditionProblem({ field: "x", operator: "" })).toMatch(/compara/);
    expect(rawConditionProblem({ field: "x", operator: "contains", valueType: "text", value: "  " })).toMatch(/valor/);
    expect(rawConditionProblem({ field: "x", operator: "is_not" })).toMatch(/valor/);
    expect(rawConditionProblem({ field: "x", operator: "is_any_of", values: [] })).toMatch(/opción/);
    expect(rawConditionProblem({ field: "x", operator: "between", value: "1" })).toMatch(/hasta/);
  });
  it("los operadores viejos no se miran", () => {
    expect(rawConditionProblem({ field: "x", operator: "equals", value: "" })).toBeNull();
    expect(rawConditionProblem({ field: "x", operator: "contains", value: "" })).toBeNull();
  });
});

describe("branchNodeProblems", () => {
  it("nombra el paso y el camino", () => {
    const problems = branchNodeProblems({
      data: { label: "Por variante", paths: [
        { id: "p_aaaaaa", label: "Lite", logic: "and", conditions: [{ field: "service.variant_id", operator: "is", value: "v1" }] },
        { id: "p_bbbbbb", label: "6 meses", logic: "and", conditions: [{ field: "service.variant_id", operator: "is", value: "" }] },
        { id: "p_cccccc", label: "", logic: "and", conditions: [] },
      ] },
    });
    expect(problems).toEqual([
      "El paso «Por variante», camino «6 meses»: una condición está a medio armar (falta completar el valor).",
      "El paso «Por variante», camino «Camino 3»: no tiene condiciones.",
    ]);
  });
});

describe("configProblems frena un Condiciones incompleto alcanzable", () => {
  const trigger = { id: "t", type: "trigger", data: { triggerType: "service_started" } };
  const branch = { id: "b", type: "branch", data: { paths: [{ id: "p_aaaaaa", label: "A", logic: "and", conditions: [{ field: "x", operator: "contains", valueType: "text", value: "" }] }] } };
  it("conectado: frena", () => {
    expect(configProblems([trigger, branch], [{ source: "t", target: "b" }]).some((p) => p.includes("a medio armar"))).toBe(true);
  });
  it("suelto (no se alcanza desde el disparador): no frena", () => {
    expect(configProblems([trigger, branch], []).some((p) => p.includes("a medio armar"))).toBe(false);
  });
});
