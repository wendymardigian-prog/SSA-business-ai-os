import { describe, expect, it } from "vitest";
import { agendaRange, formatAgendaInstant, safeTimeZone, withLocalTimes } from "./agenda-range";

const BA = "America/Argentina/Buenos_Aires"; // UTC-3, sin horario de verano
const NOW = new Date("2026-12-08T15:00:00.000Z"); // 12:00 del 8/12 en Buenos Aires

describe("agendaRange", () => {
  it("sin nada: lo de siempre (por reunión, desde hace 24 h, ascendente)", () => {
    expect(agendaRange({}, BA, NOW)).toEqual({
      ok: true,
      range: { column: "start_at", gte: "2026-12-07T15:00:00.000Z", lte: null, ascending: true },
    });
  });

  it("por creación sin fechas: lo agendado hoy en la zona de la persona, más nuevo primero", () => {
    expect(agendaRange({ fecha_por: "creacion" }, BA, NOW)).toEqual({
      ok: true,
      range: { column: "created_at", gte: "2026-12-08T03:00:00.000Z", lte: "2026-12-09T02:59:59.999Z", ascending: false },
    });
  });

  it("en UTC el día es el de UTC", () => {
    const out = agendaRange({ fecha_por: "creacion" }, "UTC", NOW);
    expect(out).toMatchObject({ ok: true, range: { gte: "2026-12-08T00:00:00.000Z", lte: "2026-12-08T23:59:59.999Z" } });
  });

  it("cerca de medianoche manda el día de la persona, no el de UTC", () => {
    // 01:30 UTC del 9/12 = 22:30 del 8/12 en Buenos Aires.
    const out = agendaRange({ fecha_por: "creacion" }, BA, new Date("2026-12-09T01:30:00.000Z"));
    expect(out).toMatchObject({ ok: true, range: { gte: "2026-12-08T03:00:00.000Z" } });
  });

  it("con desde y hasta", () => {
    const out = agendaRange({ fecha_por: "creacion", desde: "2026-12-01", hasta: "2026-12-07" }, BA, NOW);
    expect(out).toMatchObject({ ok: true, range: { gte: "2026-12-01T03:00:00.000Z", lte: "2026-12-08T02:59:59.999Z" } });
  });

  it("con solo desde, termina hoy", () => {
    const out = agendaRange({ desde: "2026-12-01" }, BA, NOW);
    expect(out).toMatchObject({ ok: true, range: { column: "start_at", gte: "2026-12-01T03:00:00.000Z", lte: "2026-12-09T02:59:59.999Z" } });
  });

  it("con solo hasta, sin inicio", () => {
    const out = agendaRange({ hasta: "2026-12-05" }, BA, NOW);
    expect(out).toMatchObject({ ok: true, range: { gte: null, lte: "2026-12-06T02:59:59.999Z" } });
  });

  it("rechaza fechas inválidas o al revés", () => {
    expect(agendaRange({ desde: "2026-02-31" }, BA, NOW)).toMatchObject({ ok: false });
    expect(agendaRange({ hasta: "8/12/2026" }, BA, NOW)).toMatchObject({ ok: false });
    expect(agendaRange({ desde: "2026-12-07", hasta: "2026-12-01" }, BA, NOW)).toMatchObject({ ok: false });
  });

  it("una zona inválida cae a UTC, sin lanzar", () => {
    expect(safeTimeZone("No/Existe")).toBe("UTC");
    expect(safeTimeZone("")).toBe("UTC");
    expect(agendaRange({ fecha_por: "creacion" }, "No/Existe", NOW)).toMatchObject({ ok: true, range: { gte: "2026-12-08T00:00:00.000Z" } });
  });
});

describe("horas en la zona de la persona", () => {
  it("escribe la reunión y la creación en su zona", () => {
    const [row] = withLocalTimes([{ id: "b", start_at: "2026-12-08T14:45:00.000Z", created_at: "2026-12-08T12:05:00.000Z" }], BA);
    expect(row.id).toBe("b");
    expect(row.inicio_local).toContain("11:45");
    expect(row.inicio_local).toContain("8/12/2026");
    expect(row.agendada_local).toContain("09:05");
  });

  it("sin fecha o con una inválida, null", () => {
    expect(formatAgendaInstant(null, BA)).toBeNull();
    expect(formatAgendaInstant("no", BA)).toBeNull();
  });
});
