import { describe, it, expect } from "vitest";
import { buildMonthView, addMonths, daysInMonth, firstMonthWithSlots, decideEmptyMonth } from "./month-view";
import type { SlotsByDate } from "../types";

const CR = "America/Costa_Rica";
const slot = (iso: string) => ({ startUtc: iso, endUtc: iso });
const slots: SlotsByDate = {
  "2026-10-06": [slot("2026-10-06T15:00:00.000Z"), slot("2026-10-06T15:30:00.000Z")],
  "2026-10-09": [slot("2026-10-09T15:00:00.000Z")],
  "2026-10-12": [],
  "2026-12-01": [slot("2026-12-01T15:00:00.000Z")],
};

describe("buildMonthView (F25)", () => {
  const view = buildMonthView(slots, "2026-10", CR, new Date("2026-10-04T12:00:00.000Z"));

  it("marca como disponibles exactamente los días con al menos un horario", () => {
    expect(view.availableDates).toEqual(["2026-10-06", "2026-10-09"]);
    const days = view.weeks.flat().filter((d) => d.isCurrentMonth);
    expect(days.filter((d) => d.available).map((d) => d.date)).toEqual(["2026-10-06", "2026-10-09"]);
    expect(days.find((d) => d.date === "2026-10-06")?.slotCount).toBe(2);
    expect(days.find((d) => d.date === "2026-10-12")?.available).toBe(false);
  });

  it("semanas de lunes a domingo con relleno, y hoy marcado", () => {
    expect(view.weeks).toHaveLength(5); // octubre 2026: jueves 1 a sábado 31 → 5 semanas
    expect(view.weeks[0][0]).toMatchObject({ date: "2026-09-28", isCurrentMonth: false });
    expect(view.weeks.at(-1)?.at(-1)).toMatchObject({ date: "2026-11-01", isCurrentMonth: false });
    expect(view.weeks.flat().find((d) => d.isToday)?.date).toBe("2026-10-04");
  });

  it("apunta al próximo y al anterior mes con horarios", () => {
    expect(view.nextMonthWithSlots).toBe("2026-12");
    expect(view.prevMonthWithSlots).toBeNull();
    const noviembre = buildMonthView(slots, "2026-11", CR);
    expect(noviembre.hasAnySlots).toBe(false);
    expect(noviembre.nextMonthWithSlots).toBe("2026-12");
    expect(noviembre.prevMonthWithSlots).toBe("2026-10");
  });

  it("helpers de mes", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(daysInMonth("2028-02")).toBe(29);
    expect(firstMonthWithSlots(slots)).toBe("2026-10");
    expect(firstMonthWithSlots({ "2026-10-12": [] })).toBeNull();
  });
});

describe("decideEmptyMonth: el mes que se muestra", () => {
  // El caso real: 30/11, ventana de 3 días y 4 h de anticipación. Noviembre ya
  // no tiene nada; los 35 días que trae la página sí traen diciembre.
  const finDeMes: SlotsByDate = {
    "2026-12-01": [slot("2026-12-01T17:15:00.000Z")],
    "2026-12-02": [slot("2026-12-02T18:45:00.000Z")],
  };
  const now = new Date("2026-11-30T19:47:00.000Z");
  const decide = (s: SlotsByDate, month: string, fetched: string[], auto = true) =>
    decideEmptyMonth({ view: buildMonthView(s, month, CR, now), fetched, thisMonth: "2026-11", auto });

  it("el último día del mes salta al mes siguiente con horarios", () => {
    expect(firstMonthWithSlots(finDeMes)).toBe("2026-12");
    expect(decide(finDeMes, "2026-11", ["2026-11"])).toEqual({ kind: "jump", month: "2026-12" });
  });

  it("un mes con horarios se muestra", () => {
    expect(decide(finDeMes, "2026-12", ["2026-11", "2026-12"])).toEqual({ kind: "show" });
  });

  it("mientras el mes se está pidiendo no decide nada", () => {
    expect(decide({}, "2026-11", [])).toEqual({ kind: "show" });
  });

  it("sin nada conocido sigue buscando hacia adelante hasta el tope", () => {
    expect(decide({}, "2026-11", ["2026-11"])).toEqual({ kind: "jump", month: "2026-12" });
    expect(decide({}, "2027-01", ["2026-11", "2026-12", "2027-01"])).toEqual({ kind: "jump", month: "2027-02" });
    expect(decide({}, "2027-02", ["2026-11", "2026-12", "2027-01", "2027-02"])).toEqual({ kind: "no_slots" });
  });

  it("agotado el tope, vuelve al último mes con horarios si lo hay", () => {
    const viejo: SlotsByDate = { "2026-11-30": [slot("2026-11-30T22:00:00.000Z")] };
    expect(decide(viejo, "2027-02", ["2026-11", "2027-02"])).toEqual({ kind: "jump", month: "2026-11" });
  });

  it("si la persona eligió el mes a mano, se le muestra aunque esté vacío", () => {
    expect(decide(finDeMes, "2027-01", ["2026-11", "2027-01"], false)).toEqual({ kind: "show" });
    expect(decide({}, "2027-02", ["2027-02"], false)).toEqual({ kind: "show" });
  });
});
