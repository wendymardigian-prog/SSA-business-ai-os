// @plantilla-quitar(servicios)
import { describe, expect, it, vi } from "vitest";
import { contractServiceFromSale, contractServiceFromVariables, loadCopyEmailServiceVariables, mergeKnown } from "./contract-values";
import { contractValues, renderContractTemplate, unknownVariables } from "@/lib/forms/contract/variables";

describe("{{servicio.*}} del contrato", () => {
  it("sin servicio todavía: inicio, fin y duración salen de la venta (misma regla que la base)", () => {
    expect(contractServiceFromSale("2026-12-03", { duration_type: "months", duration_value: 6 })).toEqual({
      inicio: "3 de diciembre de 2026",
      fin: "2 de junio de 2027",
      duracion: "6 meses",
      responsable: null,
      estado: null,
      dias_restantes: null,
    });
    expect(contractServiceFromSale("2026-12-03", { duration_type: "lifetime", duration_value: null })).toMatchObject({ fin: null, duracion: "De por vida" });
    expect(contractServiceFromSale(null, null)).toMatchObject({ inicio: null, fin: null, duracion: null });
  });

  it("con servicio: sus datos, y lo que le falta queda con lo de la venta", () => {
    const fromService = contractServiceFromVariables({ start: "", end: "", duration: "6 meses", owner: "Laura Gómez", status_label: "Por confirmar", days_left: "" });
    const fromSale = contractServiceFromSale("2026-12-03", { duration_type: "months", duration_value: 6 });
    expect(mergeKnown(fromSale, fromService)).toEqual({
      inicio: "3 de diciembre de 2026",
      fin: "2 de junio de 2027",
      duracion: "6 meses",
      responsable: "Laura Gómez",
      estado: "Por confirmar",
      dias_restantes: null,
    });
  });

  it("las variables existen en el editor y se pegan en el texto; sin link quedan en «—»", () => {
    const template = "Empieza el {{servicio.inicio}} y termina el {{servicio.fin}} ({{servicio.duracion}}), con {{servicio.responsable}}.";
    expect(unknownVariables(template, [])).toEqual([]);
    const values = contractValues({
      answers: {},
      link: { servicio: { inicio: "3 de diciembre de 2026", fin: "2 de junio de 2027", duracion: "6 meses", responsable: "Laura Gómez" } },
      businessName: "Negocio",
      date: "5 de diciembre de 2026",
    });
    expect(renderContractTemplate(template, values)).toBe("Empieza el 3 de diciembre de 2026 y termina el 2 de junio de 2027 (6 meses), con Laura Gómez.");
    const empty = contractValues({ answers: {}, link: null, businessName: "Negocio", date: "x" });
    expect(renderContractTemplate("{{servicio.fin}}", empty)).toBe("—");
  });
});

describe("loadCopyEmailServiceVariables", () => {
  it("si la base falla, null (el correo sale igual)", async () => {
    const db = { schema: () => { throw new Error("sin módulo"); }, from: () => { throw new Error("sin base"); } };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await loadCopyEmailServiceVariables(db as never, "ws", { serviceId: null, saleId: "sa1", contactId: "c1" })).toBeNull();
    spy.mockRestore();
  });
});
