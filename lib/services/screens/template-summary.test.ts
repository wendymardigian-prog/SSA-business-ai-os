// @plantilla-quitar(servicios)
import { describe, expect, it } from "vitest";
import { proposedStart, variantTemplate } from "./template-summary";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const team = [
  { id: A, name: "Ana" },
  { id: B, name: "Beto" },
];

describe("la plantilla para confirmar", () => {
  it("una variante sin configurar no tiene plantilla", () => {
    expect(variantTemplate({}, team)).toMatchObject({ mode: "none", configured: false, ownerText: null, extras: [] });
  });
  it("en «No crearlo solo» con plantilla se describe", () => {
    const t = variantTemplate({ mode: "none", start: "sale_date", owner: { mode: "round_robin", members: [A, B] }, light: { overdue_red_days: 10 } }, team);
    expect(t).toMatchObject({ configured: true, startRule: "sale_date", ownerText: "Reparto entre Ana y Beto" });
    expect(t.extras).toEqual(["Semáforo en rojo con 10 días de atraso en un pago"]);
  });
  it("siempre la misma persona", () => {
    expect(variantTemplate({ mode: "create", owner: { mode: "fixed", user_id: B } }, team).ownerText).toBe("Siempre Beto");
  });
});

describe("la fecha que propone el modal", () => {
  const sale = { saleDate: "2026-11-01", serviceStartsAt: "2026-11-15", lastPaidOn: "2026-11-20" };
  it("un evento impone su fecha", () => {
    expect(proposedStart({ eventDate: "2027-03-10", startRule: "payment_date", sale, today: "2026-12-04" })).toBe("2027-03-10");
  });
  it("sigue la regla con los datos de la venta", () => {
    expect(proposedStart({ eventDate: null, startRule: "payment_date", sale, today: "2026-12-04" })).toBe("2026-11-20");
    expect(proposedStart({ eventDate: null, startRule: "sale_date", sale, today: "2026-12-04" })).toBe("2026-11-15");
    expect(proposedStart({ eventDate: null, startRule: "sale_date", sale: { ...sale, serviceStartsAt: null }, today: "2026-12-04" })).toBe("2026-11-01");
    expect(proposedStart({ eventDate: null, startRule: "manual", sale, today: "2026-12-04" })).toBe("2026-12-04");
  });
  it("sin venta o sin cobro, hoy", () => {
    expect(proposedStart({ eventDate: null, startRule: "payment_date", sale: null, today: "2026-12-04" })).toBe("2026-12-04");
    expect(proposedStart({ eventDate: null, startRule: "payment_date", sale: { ...sale, lastPaidOn: null }, today: "2026-12-04" })).toBe("2026-12-04");
  });
});
