import { describe, expect, it } from "vitest";
import type { FormField } from "./fields";
import { buildFunnel, funnelHasData } from "./question-funnel";
import { seenAndAnswered, unionKeys } from "./partial";

const f = (key: string, type: FormField["type"], required = true): FormField => ({ id: key, key, type, label: key.toUpperCase(), required });

const fields = [f("a", "short_text"), f("src", "hidden", false), f("b", "email"), f("c", "long_text", false)];

describe("buildFunnel", () => {
  it("cuenta por pregunta en el orden del formulario, sin los ocultos", () => {
    const rows = buildFunnel(fields, [
      { field_key: "a", views: 100, completed: 80 },
      { field_key: "b", views: "70", completed: "60" },
      { field_key: "c", views: 50, completed: 10 },
      { field_key: "src", views: 99, completed: 99 },
    ]);
    expect(rows.map((r) => r.key)).toEqual(["a", "b", "c"]);
    expect(rows[0]).toMatchObject({ views: 100, completed: 80, completionRate: 0.8 });
    expect(rows[0].dropVsPrevious).toBeCloseTo(0.2);
    expect(rows[1].dropVsPrevious).toBeCloseTo(0.25); // 1 − 60/80
    expect(rows[2]).toMatchObject({ required: false });
    expect(rows[2].dropVsPrevious).toBeCloseTo(1 - 10 / 60);
  });

  it("sin base es «—» (null), nunca 0; y nunca da un abandono negativo", () => {
    const rows = buildFunnel(fields, [
      { field_key: "a", views: 0, completed: 0 },
      { field_key: "b", views: 5, completed: 5 },
      { field_key: "c", views: 5, completed: 9 },
    ]);
    expect(rows[0]).toMatchObject({ completionRate: null, dropVsPrevious: null });
    expect(rows[1].dropVsPrevious).toBeNull();
    expect(rows[2].dropVsPrevious).toBe(0);
    expect(funnelHasData(rows)).toBe(true);
    expect(funnelHasData(buildFunnel(fields, []))).toBe(false);
  });
});

describe("qué vio y qué completó una visita", () => {
  it("solo claves de preguntas con interfaz; lo completado cuenta como visto", () => {
    expect(seenAndAnswered(fields, ["a", "src", "inventada"], { b: "x@y.co", src: "ig" })).toEqual({ seen: ["a", "b"], answered: ["b"] });
    expect(seenAndAnswered(fields, undefined, {})).toEqual({ seen: [], answered: [] });
  });

  it("une sin repetir", () => {
    expect(unionKeys(["a", "b"], ["b", "c"])).toEqual(["a", "b", "c"]);
    expect(unionKeys(null, ["a"])).toEqual(["a"]);
  });
});
