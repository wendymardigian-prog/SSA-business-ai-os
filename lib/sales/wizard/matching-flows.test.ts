import { describe, expect, it } from "vitest";
import { matchingFlowLabels, matchingSaleFlows, type SaleCreatedFlow, type SaleDraftForFlows } from "./matching-flows";

const draft: SaleDraftForFlows = {
  productId: "prod-a",
  variantId: "var-a1",
  financing: "full",
  finalAmount: 1000,
  saleStatus: "paid",
  vendedorId: "user-v",
  setterId: "user-s",
};

const flow = (name: string, config: Record<string, unknown> = {}, extra: Partial<SaleCreatedFlow> = {}): SaleCreatedFlow => ({
  flowId: name,
  name,
  config,
  hasOnlyIf: false,
  ...extra,
});

describe("matchingSaleFlows", () => {
  it("sin filtros, corre con cualquier venta", () => {
    expect(matchingSaleFlows([flow("Bienvenida")], draft)).toEqual([{ name: "Bienvenida", conditional: false }]);
  });

  it("filtra por producto y variante", () => {
    const flows = [flow("De A", { product_ids: ["prod-a"] }), flow("De B", { product_ids: ["prod-b"] }), flow("Variante A1", { variant_ids: ["var-a1"] })];
    expect(matchingSaleFlows(flows, draft).map((f) => f.name)).toEqual(["De A", "Variante A1"]);
  });

  it("filtra por financiamiento, monto y vendedor", () => {
    const flows = [
      flow("Cuotas", { financing_types: ["installments"] }),
      flow("Caras", { min_amount: 5000 }),
      flow("De otro vendedor", { vendedor_ids: ["user-x"] }),
      flow("Contado", { financing_types: ["full"], max_amount: 2000 }),
    ];
    expect(matchingSaleFlows(flows, draft).map((f) => f.name)).toEqual(["Contado"]);
  });

  it("lo que depende de la atribución o de «Solo si…» sale como condicional", () => {
    const flows = [flow("Por campaña", { utm_sources: ["facebook"] }), flow("Con condiciones", {}, { hasOnlyIf: true })];
    const result = matchingSaleFlows(flows, draft);
    expect(result).toEqual([
      { name: "Con condiciones", conditional: true },
      { name: "Por campaña", conditional: true },
    ]);
    expect(matchingFlowLabels(result)).toEqual(["Con condiciones (si se cumplen sus condiciones)", "Por campaña (si se cumplen sus condiciones)"]);
  });

  it("una automatización con dos disparadores se nombra una vez", () => {
    const flows = [flow("Doble"), { ...flow("Doble", { product_ids: ["prod-a"] }) }];
    expect(matchingSaleFlows(flows, draft)).toHaveLength(1);
  });

  it("con la configuración rota no se nombra", () => {
    expect(matchingSaleFlows([flow("Rota", { min_amount: "no es un número" })], draft)).toEqual([]);
  });
});
