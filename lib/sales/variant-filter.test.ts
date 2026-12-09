import { describe, expect, it } from "vitest";
import { keepVariantsOf, variantFilterOptions } from "./variant-filter";

const products = [
  { id: "p1", name: "Mentoría" },
  { id: "p2", name: "Curso" },
];
const variants = [
  { id: "v1", product_id: "p1", name: "Estándar" },
  { id: "v2", product_id: "p1", name: "Premium" },
  { id: "v3", product_id: "p2", name: "Estándar" },
];

describe("variantFilterOptions", () => {
  it("sin producto elegido ofrece todas, con el producto adelante", () => {
    expect(variantFilterOptions(products, variants, []).map((o) => o.label)).toEqual(["Mentoría · Estándar", "Mentoría · Premium", "Curso · Estándar"]);
  });

  it("con un producto, solo las suyas y con su nombre solo", () => {
    expect(variantFilterOptions(products, variants, ["p1"])).toEqual([
      { value: "v1", label: "Estándar" },
      { value: "v2", label: "Premium" },
    ]);
  });

  it("con varios productos, las de todos con el producto adelante", () => {
    expect(variantFilterOptions(products, variants, ["p1", "p2"]).map((o) => o.value)).toEqual(["v1", "v2", "v3"]);
  });
});

describe("keepVariantsOf", () => {
  it("suelta las variantes de un producto que se sacó", () => {
    expect(keepVariantsOf(["v1", "v3"], ["p2"], variants)).toEqual(["v3"]);
  });

  it("sin productos, quedan todas las elegidas", () => {
    expect(keepVariantsOf(["v1", "v3"], [], variants)).toEqual(["v1", "v3"]);
  });
});
