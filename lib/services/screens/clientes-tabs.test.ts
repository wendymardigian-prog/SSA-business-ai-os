// @plantilla-quitar(servicios)
import { describe, expect, it } from "vitest";
import { carryClientesParams } from "./clientes-tabs";

describe("carryClientesParams", () => {
  it("lleva la búsqueda, el tablero y agrupar por lo que las dos vistas tienen", () => {
    expect(carryClientesParams(new URLSearchParams("q=ana&modo=tablero&agrupar=owner&f=red&pagina=3"))).toBe("q=ana&modo=tablero&agrupar=owner");
  });

  it("no lleva una agrupación que la otra vista no tiene", () => {
    expect(carryClientesParams(new URLSearchParams("agrupar=phase"))).toBe("");
    expect(carryClientesParams(new URLSearchParams("agrupar=portal"))).toBe("");
  });

  it("sin nada, nada", () => {
    expect(carryClientesParams(null)).toBe("");
    expect(carryClientesParams(new URLSearchParams())).toBe("");
  });
});
