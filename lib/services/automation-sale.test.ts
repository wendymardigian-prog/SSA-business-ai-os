// @plantilla-quitar(servicios)
import { describe, expect, it } from "vitest";
import { hasServiceSaleFilters, serviceSaleMatches } from "./automation";

describe("serviceSaleMatches: estado de pago y financiamiento de la venta del servicio", () => {
  const sale = { status: "paid", financing_type: "installments" };

  it("sin filtros pasa siempre, también sin venta", () => {
    expect(hasServiceSaleFilters({})).toBe(false);
    expect(hasServiceSaleFilters({ sale_statuses: [], financing_types: null })).toBe(false);
    expect(serviceSaleMatches({}, null)).toBe(true);
    expect(serviceSaleMatches({}, sale)).toBe(true);
  });
  it("con un filtro y sin venta, no pasa (la duda no dispara)", () => {
    expect(serviceSaleMatches({ sale_statuses: ["paid"] }, null)).toBe(false);
    expect(serviceSaleMatches({ financing_types: ["full"] }, null)).toBe(false);
  });
  it("estado de pago: uno o varios", () => {
    expect(serviceSaleMatches({ sale_statuses: ["paid"] }, sale)).toBe(true);
    expect(serviceSaleMatches({ sale_statuses: ["pending_payment", "paid"] }, sale)).toBe(true);
    expect(serviceSaleMatches({ sale_statuses: ["pending_payment"] }, sale)).toBe(false);
  });
  it("financiamiento", () => {
    expect(serviceSaleMatches({ financing_types: ["installments"] }, sale)).toBe(true);
    expect(serviceSaleMatches({ financing_types: ["full"] }, sale)).toBe(false);
  });
  it("los dos a la vez tienen que cumplirse", () => {
    expect(serviceSaleMatches({ sale_statuses: ["paid"], financing_types: ["installments"] }, sale)).toBe(true);
    expect(serviceSaleMatches({ sale_statuses: ["paid"], financing_types: ["full"] }, sale)).toBe(false);
  });
});
