import { describe, expect, it } from "vitest";
import { groupByLabel, groupsOverlap, NO_LABEL_KEY, variantIdsWithLabel, variantLabelOptions } from "./variant-labels";
import { parseVariantInput } from "./variants";

const variants = [
  { id: "v1", labels: ["Alto ticket", "Formación"] },
  { id: "v2", labels: ["alto TICKET"] },
  { id: "v3", labels: [] },
  { id: "v4", labels: null },
  { id: "v5", labels: ["Formacion"] },
];

describe("variantLabelOptions", () => {
  it("une mayúsculas y tildes y ordena por uso", () => {
    expect(variantLabelOptions(variants).map((o) => [o.name, o.count])).toEqual([
      ["alto TICKET", 2],
      ["Formacion", 2],
    ]);
  });
});

describe("variantIdsWithLabel", () => {
  it("encuentra la etiqueta sin tildes ni mayúsculas", () => {
    expect(variantIdsWithLabel(variants, "alto ticket")).toEqual(["v1", "v2"]);
    expect(variantIdsWithLabel(variants, "FORMACIÓN")).toEqual(["v1", "v5"]);
  });
  it("una etiqueta que nadie usa da una lista vacía (no «sin filtro»)", () => {
    expect(variantIdsWithLabel(variants, "nada")).toEqual([]);
  });
  it("sin etiqueta no filtra", () => {
    expect(variantIdsWithLabel(variants, null)).toBeNull();
    expect(variantIdsWithLabel(variants, "   ")).toBeNull();
  });
});

describe("groupByLabel", () => {
  const sales = [
    { id: "s1", variantId: "v1", cents: 1000 },
    { id: "s2", variantId: "v2", cents: 500 },
    { id: "s3", variantId: "v3", cents: 200 },
    { id: "s4", variantId: null, cents: 100 },
    { id: "s5", variantId: "borrada", cents: 50 },
    { id: "s6", variantId: "v5", cents: 300 },
  ];
  const sum = (items: typeof sales) => items.reduce((t, s) => t + s.cents, 0);
  const groups = groupByLabel(sales, (s) => s.variantId, variants, sum, (t) => t);

  it("una venta con dos etiquetas cuenta en las dos; lo sin etiqueta o sin variante va a «Sin etiqueta», al final", () => {
    expect(groups.map((g) => [g.name, g.count, g.totals])).toEqual([
      ["alto TICKET", 2, 1500],
      ["Formacion", 2, 1300],
      ["Sin etiqueta", 3, 350],
    ]);
    expect(groups.at(-1)?.key).toBe(NO_LABEL_KEY);
  });

  it("avisa que la suma de los grupos pasa el total cuando una venta está en varios", () => {
    expect(groupsOverlap(groups, sales.length)).toBe(true);
    const single = groupByLabel(sales.slice(1), (s) => s.variantId, variants, sum);
    expect(groupsOverlap(single, sales.length - 1)).toBe(false);
  });

  it("cada venta aparece en algún grupo: con etiqueta o en «Sin etiqueta»", () => {
    const seen = new Set<string>();
    const collect = groupByLabel(sales, (s) => s.variantId, variants, (items) => items.forEach((s) => seen.add(s.id)));
    expect(collect.length).toBeGreaterThan(0);
    expect(seen.size).toBe(sales.length);
  });

  it("sin nada no hay grupos", () => {
    expect(groupByLabel([], (s: { v: string }) => s.v, variants, () => 0)).toEqual([]);
  });
});

describe("parseVariantInput con etiquetas", () => {
  const base = { name: "Mensual", billingType: "one_time" };
  it("normaliza: sin repetidas (sin tildes ni mayúsculas), sin vacías, hasta 10", () => {
    const r = parseVariantInput({ ...base, labels: [" Alto  ticket ", "alto TICKET", "", 3, ...Array.from({ length: 12 }, (_, i) => `e${i}`)] }, "producto");
    expect(r.ok && r.fields.labels).toEqual(["Alto ticket", "e0", "e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8"]);
  });
  it("si no llegan, no se tocan (no aparecen en los campos a escribir)", () => {
    const r = parseVariantInput(base, "producto");
    expect(r.ok && "labels" in r.fields).toBe(false);
  });
  it("una lista vacía las borra", () => {
    const r = parseVariantInput({ ...base, labels: [] }, "producto");
    expect(r.ok && r.fields.labels).toEqual([]);
  });
});
