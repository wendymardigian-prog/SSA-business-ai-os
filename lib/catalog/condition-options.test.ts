import { describe, it, expect } from "vitest";
import { productVariantConditionFields, productVariantOptions } from "./condition-options";

describe("productVariantOptions", () => {
  const products = [
    { id: "p2", name: "Programa B" },
    { id: "p1", name: "programa a" },
  ];
  const variants = [
    { id: "v3", name: "Anual", product_id: "p2", display_order: 0 },
    { id: "v2", name: "6 meses", product_id: "p1", display_order: 1 },
    { id: "v1", name: "3 meses", product_id: "p1", display_order: 0 },
    { id: "vx", name: "Huérfana", product_id: "no-existe" },
  ];
  it("productos por nombre y variantes por producto y orden, como «Producto · Variante»", () => {
    const out = productVariantOptions(products, variants);
    expect(out.products).toEqual([{ value: "p1", label: "programa a" }, { value: "p2", label: "Programa B" }]);
    expect(out.variants).toEqual([
      { value: "v1", label: "programa a · 3 meses" },
      { value: "v2", label: "programa a · 6 meses" },
      { value: "v3", label: "Programa B · Anual" },
    ]);
  });
  it("sin nombre: un rótulo legible", () => {
    const out = productVariantOptions([{ id: "p", name: " " }], [{ id: "v", name: null, product_id: "p" }]);
    expect(out.variants[0].label).toBe("Producto sin nombre · Variante sin nombre");
  });
});

describe("productVariantConditionFields", () => {
  it("dos desplegables con las rutas pedidas; sin opciones, ninguno", () => {
    const fields = productVariantConditionFields({ product: "service.product_id", variant: "service.variant_id" }, { products: [], variants: [] }, "Del servicio");
    expect(fields.map((f) => [f.path, f.type])).toEqual([["service.product_id", "single_select"], ["service.variant_id", "single_select"]]);
    expect(productVariantConditionFields({ product: "a", variant: "b" }, null, "x")).toEqual([]);
  });
});
