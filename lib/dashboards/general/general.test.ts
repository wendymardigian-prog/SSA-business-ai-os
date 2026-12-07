import { describe, expect, it } from "vitest";
import { bucketOf, bucketsBetween, bucketTitle, rangeLabel, weekStart, windowFor } from "./buckets";
import { firstTouchFromJson, isClose, isConfirmedBooking, isOverdue, sourceLabel, NO_SOURCE } from "./definitions";
import { computeSummary, personFunnel, summaryRates } from "./summary";
import { bucketRows, findMetric, niceMax, trendData } from "./series";
import { buildDrawer, tableLinks, DRAWER_KEYS } from "./drawers";
import { money, pct, changeText } from "./format";
import type { BookingFact, GeneralFacts, GeneralPeriod, PaymentFact, SaleFact } from "./types";

// ── Ayudas ──────────────────────────────────────────────────────────────────

let seq = 0;
const booking = (contactId: string | null, day: string, status: string, statusGroup = "active", hostId: string | null = "h1"): BookingFact => ({
  id: `b${++seq}`,
  contactId,
  day,
  at: `${day}T15:00:00.000Z`,
  status,
  statusGroup,
  hostId,
});
const sale = (contactId: string | null, day: string, dollars: number, status = "paid", extra: Partial<SaleFact> = {}): SaleFact => ({
  id: `s${++seq}`,
  contactId,
  day,
  amountCents: dollars * 100,
  status,
  financing: "full",
  vendedorId: "h1",
  product: "Mentoría",
  ...extra,
});
const payment = (status: string, dollars: number, extra: Partial<PaymentFact> = {}): PaymentFact => ({
  id: `p${++seq}`,
  saleId: "s1",
  contactId: "c1",
  amountCents: dollars * 100,
  status,
  dueDate: null,
  paidOn: null,
  method: "stripe",
  financing: "full",
  vendedorId: "h1",
  ...extra,
});

const PERIOD: GeneralPeriod = {
  fromDay: "2026-09-01",
  toDay: "2026-09-23",
  today: "2026-09-23",
  prevFromDay: "2026-08-09",
  prevToDay: "2026-08-31",
  dueFrom: "2026-09-01",
  dueTo: "2026-09-30",
  fromIso: "2026-09-01T06:00:00.000Z",
  toIso: "2026-09-24T05:59:59.999Z",
  label: "1 al 23 sep",
  prevLabel: "9 al 31 ago",
};

function facts(partial: Partial<GeneralFacts>): GeneralFacts {
  return {
    bookings: [],
    sales: [],
    payments: [],
    contactDays: [],
    contactDaysFailed: false,
    sourceOf: {},
    nameOf: {},
    bookedBefore: [],
    memberName: { h1: "Ana" },
    methodName: { stripe: "Stripe" },
    recentContacts: [],
    followups: [],
    truncated: false,
    failed: [],
    noSalesArea: false,
    salesAreaId: "area-ventas",
    ...partial,
  };
}

// ── Cubos de tiempo ─────────────────────────────────────────────────────────

describe("cubos de tiempo", () => {
  it("la semana empieza el lunes", () => {
    expect(weekStart("2026-09-23")).toBe("2026-09-21"); // miércoles → lunes
    expect(weekStart("2026-09-27")).toBe("2026-09-21"); // domingo → lunes anterior
    expect(bucketOf("2026-09-23", "month")).toBe("2026-09-01");
  });

  it("las ventanas: el período por día, 13 semanas, 6 meses", () => {
    expect(windowFor("day", "2026-09-01", "2026-09-23")).toEqual({ start: "2026-09-01", end: "2026-09-23", capped: false });
    expect(bucketsBetween(windowFor("week", null, "2026-09-23").start, "2026-09-23", "week")).toHaveLength(13);
    expect(bucketsBetween(windowFor("month", null, "2026-09-23").start, "2026-09-23", "month")).toEqual([
      "2026-04-01",
      "2026-05-01",
      "2026-06-01",
      "2026-07-01",
      "2026-08-01",
      "2026-09-01",
    ]);
    // Más de 92 días por día no se dibujan: se corta y se avisa.
    expect(windowFor("day", "2026-01-01", "2026-09-23").capped).toBe(true);
    expect(windowFor("day", null, "2026-09-23").capped).toBe(true);
  });

  it("el cubo que la ventana corta dice «parcial»", () => {
    expect(bucketTitle("2026-09-01", "month", { start: "2026-04-01", end: "2026-09-23" })).toBe("sep 2026 (parcial)");
    expect(bucketTitle("2026-08-01", "month", { start: "2026-04-01", end: "2026-09-23" })).toBe("ago 2026");
  });

  it("los rangos se leen como en el diseño", () => {
    expect(rangeLabel("2026-09-01", "2026-09-23")).toBe("1 al 23 sep");
    expect(rangeLabel("2026-08-28", "2026-09-03")).toBe("28 ago al 3 sep");
  });
});

// ── Definiciones ────────────────────────────────────────────────────────────

describe("qué cuenta como qué", () => {
  it("confirmada = ni cancelada ni reagendada; el no-show sí estaba confirmado", () => {
    expect(isConfirmedBooking("scheduled")).toBe(true);
    expect(isConfirmedBooking("no_show")).toBe(true);
    expect(isConfirmedBooking("rescheduled")).toBe(false);
    expect(isConfirmedBooking("cancelled_no_response")).toBe(false);
  });

  it("un cierre no es una venta anulada, reembolsada ni sin primer pago", () => {
    expect(isClose("paid")).toBe(true);
    expect(isClose("reserved")).toBe(true);
    expect(isClose("pending_payment")).toBe(false);
    expect(isClose("refunded")).toBe(false);
  });

  it("moroso = marcado como moroso o programado con la fecha pasada", () => {
    expect(isOverdue("overdue", "2026-10-01", "2026-09-23")).toBe(true);
    expect(isOverdue("scheduled", "2026-09-22", "2026-09-23")).toBe(true);
    expect(isOverdue("scheduled", "2026-09-23", "2026-09-23")).toBe(false);
    expect(isOverdue("paid", "2026-01-01", "2026-09-23")).toBe(false);
  });

  it("la fuente se nombra en lenguaje claro", () => {
    expect(sourceLabel(null)).toBe(NO_SOURCE);
    expect(sourceLabel(firstTouchFromJson({ source: "meta", medium: "form", origin: "form" }))).toBe("Meta Ads");
    expect(sourceLabel(firstTouchFromJson({ source: "instagram", medium: "comment", origin: "comment", ad_id: "123" }))).toBe("Meta Ads");
    expect(sourceLabel(firstTouchFromJson({ source: "instagram", medium: "dm_external", origin: "dm" }))).toBe("Instagram orgánico");
    expect(sourceLabel(firstTouchFromJson({ source: "whatsapp", medium: "whatsapp_group", origin: "whatsapp_group" }))).toBe("WhatsApp");
    expect(sourceLabel(firstTouchFromJson({ source: "csv", medium: "import", origin: "import" }))).toBe("Importados");
    expect(sourceLabel(firstTouchFromJson({ source: "web", medium: "form", origin: "form" }))).toBe("Web");
    expect(sourceLabel(firstTouchFromJson({ source: "google", medium: "cpc" }))).toBe("Google Ads");
  });
});

// ── El embudo y los números de arriba ───────────────────────────────────────

describe("el embudo en personas", () => {
  it("una persona con dos reuniones cuenta una vez; cancelada + confirmada = confirmada", () => {
    const f = personFunnel([
      booking("ana", "2026-09-02", "cancelled_other", "cancelled"),
      booking("ana", "2026-09-05", "sale", "outcome"),
      booking("beto", "2026-09-03", "cancelled_not_qualified", "cancelled"),
      booking("caro", "2026-09-04", "no_show", "no_show"),
      booking("dani", "2026-09-06", "rescheduled"),
      booking(null, "2026-09-06", "scheduled"),
    ]);
    expect(f.agendas).toBe(4);
    expect(f.citas).toBe(5);
    expect(f.confirmadas).toBe(2); // ana y caro
    expect(f.asistidas).toBe(1); // ana
    expect(f.canceladas).toBe(2); // beto (no califica) y dani (reagenda)
    expect(f.enTriaje).toBe(1);
    expect(f.cancelBy.find((r) => r.status === "rescheduled")?.count).toBe(1);
  });

  it("los números de arriba salen bien contados", () => {
    const s = computeSummary(
      facts({
        contactDays: [
          { day: "2026-09-02", source: "Meta Ads", count: 8 },
          { day: "2026-09-10", source: NO_SOURCE, count: 2 },
          { day: "2026-08-20", source: "Meta Ads", count: 20 },
        ],
        bookings: [
          booking("ana", "2026-09-05", "sale", "outcome"),
          booking("beto", "2026-09-06", "followup_warm", "outcome"),
          booking("caro", "2026-09-07", "cancelled_no_response", "cancelled"),
          booking("viejo", "2026-08-20", "sale", "outcome"),
        ],
        sales: [
          sale("ana", "2026-09-08", 1000),
          sale("eva", "2026-09-09", 500), // sin agenda
          sale("pepe", "2026-09-10", 300), // agenda antes del período
          sale("fede", "2026-09-11", 200, "pending_payment"), // no es cierre
          sale("viejo", "2026-08-25", 800), // período anterior
        ],
        bookedBefore: ["pepe"],
        payments: [
          payment("paid", 700, { paidOn: "2026-09-08", contactId: "ana" }),
          payment("paid", -100, { paidOn: "2026-09-12", contactId: "ana" }), // reembolso
          payment("paid", 400, { paidOn: "2026-08-15" }),
          payment("overdue", 50, { dueDate: "2026-09-05" }),
          payment("scheduled", 60, { dueDate: "2026-05-01" }), // vencido hace más de 90 días
          payment("scheduled", 70, { dueDate: "2026-09-28" }), // por vencer, del período
          payment("scheduled", 80, { dueDate: "2026-11-10" }), // por vencer, después
        ],
        sourceOf: { ana: "Meta Ads", beto: "Meta Ads", caro: NO_SOURCE, eva: NO_SOURCE, pepe: "Web" },
        followups: [
          { id: "x", name: "X", day: "2026-09-10", vendedorId: null },
          { id: "y", name: "Y", day: "2026-09-26", vendedorId: null },
          { id: "z", name: "Z", day: "2026-07-01", vendedorId: null },
        ],
      }),
      PERIOD,
    );

    expect(s.contacts).toEqual({ now: 10, prev: 20 });
    expect(s.funnel.agendas).toBe(3);
    expect(s.funnel.confirmadas).toBe(2);
    expect(s.funnel.asistidas).toBe(2);
    expect(s.prevFunnel?.agendas).toBe(1);
    expect(s.agendaBuyers).toBe(1); // ana
    expect(s.attendedBuyers).toBe(1);

    expect(s.closes.total).toBe(3);
    expect(s.closes.prev).toBe(1);
    expect(s.closes.withBookingInPeriod).toBe(1);
    expect(s.closes.withBookingBefore).toBe(1);
    expect(s.closes.withoutBooking).toBe(1);
    expect(s.closes.awaitingFirstPayment).toBe(1);
    expect(s.closes.revenueCents).toBe(180000);

    expect(s.cash.now).toEqual({ cents: 60000, count: 2 });
    expect(s.cash.prev).toEqual({ cents: 40000, count: 1 });

    expect(s.overdue.all).toEqual({ cents: 11000, count: 2 });
    expect(s.overdue.period).toEqual({ cents: 5000, count: 1 });
    expect(s.overdue.over90.count).toBe(1);
    expect(s.receivable.all).toEqual({ cents: 26000, count: 4 });
    expect(s.receivable.period).toEqual({ cents: 12000, count: 2 });
    expect(s.receivable.future).toEqual({ cents: 15000, count: 2 });

    expect(s.followups).toEqual({ period: 2, periodOverdue: 1, periodUpcoming: 1, overdue: 2 });

    const meta = s.bySource.find((r) => r.source === "Meta Ads");
    expect(meta).toMatchObject({ contacts: 8, agendas: 2, confirmadas: 2, asistidas: 2, ventas: 1, cashCents: 60000 });
    expect(s.sourceTotal).toMatchObject({ contacts: 10, agendas: 3, ventas: 3, cashCents: 60000 });

    const r = summaryRates(s);
    expect(r.contactToAgenda).toBeCloseTo(0.3);
    expect(r.showRate).toBe(1);
  });

  it("sin datos no inventa ceros: los cocientes son «—»", () => {
    const s = computeSummary(facts({ contactDaysFailed: true }), PERIOD);
    expect(s.contacts.now).toBeNull();
    const r = summaryRates(s);
    expect(pct(r.showRate)).toBe("—");
    expect(pct(r.contactToAgenda)).toBe("—");
  });

  it("en el histórico no hay comparación", () => {
    const s = computeSummary(facts({ sales: [sale("a", "2020-01-01", 10)] }), { ...PERIOD, fromDay: null, prevFromDay: null, prevToDay: null, dueFrom: null, prevLabel: null });
    expect(s.closes.total).toBe(1);
    expect(s.closes.prev).toBeNull();
    expect(s.contacts.prev).toBeNull();
  });
});

// ── Gráficos ────────────────────────────────────────────────────────────────

describe("las series", () => {
  const f = facts({
    contactDays: [
      { day: "2026-09-01", source: "Meta Ads", count: 3 },
      { day: "2026-09-08", source: "Web", count: 2 },
    ],
    bookings: [booking("ana", "2026-09-02", "sale", "outcome"), booking("ana", "2026-09-03", "scheduled"), booking("beto", "2026-09-09", "cancelled_not_qualified", "cancelled")],
    sales: [sale("ana", "2026-09-04", 1000)],
    payments: [payment("paid", 500, { paidOn: "2026-09-04" })],
  });

  it("por semana, cada persona cuenta una vez por cubo", () => {
    const w = bucketRows(f, "week", "2026-09-01", "2026-09-23");
    const first = w.rows.find((r) => r.key === "2026-08-31");
    expect(first).toMatchObject({ ct: 3, ag: 1, cf: 1, as: 1, pc: 1, ci: 1, revCents: 100000, cashCents: 50000 });
    const second = w.rows.find((r) => r.key === "2026-09-07");
    expect(second).toMatchObject({ ct: 2, ag: 1, cf: 0, tr: 1 });
  });

  it("el comparador explica cada cuenta", () => {
    const w = bucketRows(f, "week", "2026-09-01", "2026-09-23");
    const row = w.rows.find((r) => r.key === "2026-08-31")!;
    expect(findMetric("show").of(row)).toEqual({ value: 1, calc: "Asistidas 1 ÷ Confirmadas 1" });
    expect(findMetric("inventada").key).toBe("agendas");
    expect(niceMax(0.83, "p")).toBe(1);
    expect(niceMax(171, "n")).toBe(200);
  });

  it("una tendencia se parte por la segmentación y no pierde nada", () => {
    const labels = { status: (s: string) => s, member: () => "Ana", method: () => "Stripe", financing: () => "Pago completo" };
    const t = trendData(f, "contactos", "fuente", "week", "2026-09-01", "2026-09-23", labels);
    const total = t.series.reduce((sum, s) => sum + s.values.reduce((a, b) => a + b, 0), 0);
    expect(total).toBe(5);
    expect(t.series.map((s) => s.label).sort()).toEqual(["Meta Ads", "Web"]);
    const cash = trendData(f, "facturacion", "none", "week", "2026-09-01", "2026-09-23", labels);
    expect(cash.money).toBe(true);
    expect(cash.series[0].values.reduce((a, b) => a + b, 0)).toBe(500);
  });
});

// ── Paneles y links ─────────────────────────────────────────────────────────

describe("los paneles de detalle", () => {
  it("los links llevan a las tablas con los filtros que entienden", () => {
    const l = tableLinks(PERIOD, "area-ventas");
    expect(l.contacts).toBe("/dashboard/contacts?creado=2026-09-01..2026-09-23");
    expect(l.agenda(["sale"])).toContain("categoria=area-ventas");
    expect(l.agenda(["sale"])).toContain("estado=sale");
    expect(l.sales()).toBe("/dashboard/ventas?desde=2026-09-01&hasta=2026-09-23");
    expect(l.paid()).toContain("cobro_desde=2026-09-01");
    expect(l.receivable()).toContain("vence_hasta=2026-09-30");
    expect(l.overdue()).toBe("/dashboard/ventas/pagos?pastilla=morosos");
  });

  it("cada panel se arma, y sin permiso de Ventas no ofrece la tabla de Ventas", () => {
    const f = facts({ sales: [sale("ana", "2026-09-04", 1000)], nameOf: { ana: "Ana" } });
    const s = computeSummary(f, PERIOD);
    for (const key of DRAWER_KEYS) {
      const d = buildDrawer(key, s, f, PERIOD, { contacts: true, agenda: true, sales: false });
      expect(d.title.length).toBeGreaterThan(0);
      if (["cierres", "revenue", "facturacion", "morosos", "porcobrar"].includes(key)) expect(d.cta).toBeNull();
    }
    const cierres = buildDrawer("cierres", s, f, PERIOD, { contacts: true, agenda: true, sales: true });
    expect(cierres.sections[0].rows[0].cells[0].text).toBe("Ana");
    expect(cierres.sections[0].rows[0].href).toMatch(/^\/dashboard\/ventas\//);
  });
});

describe("formato", () => {
  it("plata entera, porcentajes con coma, variación con flecha", () => {
    expect(money(8245500)).toBe("$82.455");
    expect(pct(0.277)).toBe("27,7 %");
    expect(changeText(-0.567)).toEqual({ text: "↓ 56,7 % vs. ant.", tone: "down" });
    expect(changeText(null)).toBeNull();
  });
});
