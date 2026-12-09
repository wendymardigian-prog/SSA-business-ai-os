import { describe, expect, it } from "vitest";
import { countActivePaymentFilters, monthRange, parsePaymentsFilters, paymentListRow, paymentsFiltersToParams, paymentsQueryFilters, paymentsTotals, weekRange } from "./payments-list";

const U1 = "44444444-4444-4444-8444-444444444444";
const P1 = "11111111-1111-4111-8111-111111111111";
const V1 = "33333333-3333-4333-8333-333333333333";

describe("filtros ↔ URL", () => {
  it("ida y vuelta, descartando lo desconocido", () => {
    const f = parsePaymentsFilters({ pastilla: "morosos", estado: "paid,inventado", metodo: "wise,whop", vence_desde: "2026-10-01", vence_hasta: "no", cobro_desde: "2026-10-02", vendedor: U1, producto: P1, variante: V1, atraso: "7", q: "ana", pagina: "2" });
    expect(f).toMatchObject({ pill: "morosos", status: ["paid"], methods: ["wise", "whop"], dueFrom: "2026-10-01", dueTo: null, paidFrom: "2026-10-02", vendedorIds: [U1], productIds: [P1], variantIds: [V1], delayOver: 7, q: "ana", page: 2 });
    expect(parsePaymentsFilters(Object.fromEntries(paymentsFiltersToParams(f).entries()))).toEqual(f);
    expect(paymentsFiltersToParams(parsePaymentsFilters({})).toString()).toBe("");
    expect(countActivePaymentFilters(f)).toBe(8);
    // Producto y variante no son columnas de `payments`: la página los resuelve a las ventas.
    expect(paymentsQueryFilters(f, "2026-10-15").some((q) => q.column.includes("product"))).toBe(false);
  });
  it("varios métodos y vendedores; ids sin forma de uuid y métodos raros se descartan", () => {
    const f = parsePaymentsFilters({ metodo: ["wise", "x),or(y"], vendedor: `u1,${U1}`, estado: ["paid", "overdue"] });
    expect(f).toMatchObject({ methods: ["wise"], vendedorIds: [U1], status: ["paid", "overdue"] });
    expect(paymentsQueryFilters(f, "2026-10-15")).toContainEqual({ column: "payment_method", op: "in", value: ["wise"] });
  });
  it("«atraso 0» es un filtro válido; sin el parámetro no hay filtro", () => {
    expect(parsePaymentsFilters({ atraso: "0" }).delayOver).toBe(0);
    expect(parsePaymentsFilters({}).delayOver).toBeNull();
  });
});

describe("consulta", () => {
  const f = (over: Record<string, string>) => parsePaymentsFilters(over);
  it("«Vencen esta semana» = programados con vencimiento dentro de la semana local", () => {
    expect(weekRange("2026-10-11")).toEqual({ from: "2026-10-11", to: "2026-10-18" });
    expect(paymentsQueryFilters(f({ pastilla: "esta_semana" }), "2026-10-11")).toEqual([
      { column: "status", op: "eq", value: "scheduled" }, { column: "due_date", op: "gte", value: "2026-10-11" }, { column: "due_date", op: "lte", value: "2026-10-18" },
    ]);
  });
  it("«Cobrados este mes» usa el mes local y deja afuera los reembolsos", () => {
    expect(monthRange("2026-02-11")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    const q = paymentsQueryFilters(f({ pastilla: "cobrados_mes" }), "2026-10-11");
    expect(q).toContainEqual({ column: "type", op: "neq", value: "refund" });
    expect(q).toContainEqual({ column: "paid_on", op: "gte", value: "2026-10-01" });
    expect(q).toContainEqual({ column: "paid_on", op: "lte", value: "2026-10-31" });
  });
  it("«atraso mayor a 7 días» usa delay_days > 7", () => {
    expect(paymentsQueryFilters(f({ atraso: "7" }), "2026-10-11")).toContainEqual({ column: "delay_days", op: "gt", value: 7 });
  });
  it("sin pastilla, el estado y el método filtran por columna", () => {
    const q = paymentsQueryFilters(f({ estado: "paid,overdue", metodo: "wise" }), "2026-10-11");
    expect(q).toContainEqual({ column: "status", op: "in", value: ["paid", "overdue"] });
    expect(q).toContainEqual({ column: "payment_method", op: "in", value: ["wise"] });
  });
});

describe("filas y totales", () => {
  const row = (over: Record<string, unknown>) => ({ id: "p", sale_id: "s", type: "installment", status: "paid", amount: 0, due_date: "2026-10-01", paid_on: "2026-10-02", delay_days: 1, payment_method: "wise", provider_fee_amount: 0, ...over });
  it("bruto, comisión y neto de lo cobrado, en céntimos, coinciden con la suma de las filas", () => {
    const rows = [row({ amount: 100.1, provider_fee_amount: 2.9 }), row({ amount: 200.2, provider_fee_amount: 5.8 }), row({ status: "scheduled", amount: 50 }), row({ type: "refund", amount: -20, provider_fee_amount: null })];
    const t = paymentsTotals(rows);
    expect(t.count).toBe(4);
    expect(t.amount).toBe(330.3);
    expect(t.paid).toEqual({ count: 3, gross: 280.3, fee: 8.7, net: 271.6 });
  });
  it("el pie: cobrado, programado y moroso, brutos y por separado", () => {
    const rows = [
      row({ amount: 400, provider_fee_amount: 12 }),
      row({ type: "refund", amount: -100, provider_fee_amount: null }),
      row({ status: "scheduled", amount: 800 }),
      row({ status: "scheduled", amount: 0.1 }),
      row({ status: "scheduled", amount: 0.2 }),
      row({ status: "overdue", amount: 250 }),
      row({ status: "uncollectible", amount: 999 }),
    ];
    const t = paymentsTotals(rows);
    expect(t.paid.gross).toBe(300);
    expect(t.scheduled).toBe(800.3);
    expect(t.overdue).toBe(250);
  });
  it("la comisión y el neto de una fila: solo si está cobrada y tiene comisión guardada", () => {
    expect(paymentListRow(row({ amount: 100, provider_fee_amount: 2.9 }) as never, false)).toMatchObject({ fee: 2.9, net: 97.1 });
    expect(paymentListRow(row({ amount: 100, provider_fee_amount: null }) as never, false)).toMatchObject({ fee: null, net: null });
    expect(paymentListRow(row({ status: "scheduled", amount: 100, provider_fee_amount: 2.9 }) as never, false)).toMatchObject({ fee: null, net: null });
  });
  it("las acciones en línea solo con permiso y sobre pagos abiertos", () => {
    expect(paymentListRow(row({ status: "scheduled" }) as never, true).canAct).toEqual({ markPaid: true, reschedule: true });
    expect(paymentListRow(row({ status: "scheduled" }) as never, false).canAct).toEqual({ markPaid: false, reschedule: false });
    expect(paymentListRow(row({ status: "paid" }) as never, true).canAct).toEqual({ markPaid: false, reschedule: false });
  });
});
