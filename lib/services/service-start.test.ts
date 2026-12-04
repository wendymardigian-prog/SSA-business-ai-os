// @plantilla-quitar(servicios)
import { describe, expect, it } from "vitest";
import { civilDateLabel, eventStartFor, startRuleView } from "./service-start";

describe("fecha de inicio de un Evento", () => {
  it("un Evento con fecha arranca en esa fecha", () => {
    expect(eventStartFor("evento", "2026-12-12")).toBe("2026-12-12");
    expect(startRuleView("evento", "2026-12-12")).toEqual({ kind: "event_fixed", date: "2026-12-12" });
  });
  it("un Evento sin fecha (o con una fecha rota) deja elegir y avisa", () => {
    expect(eventStartFor("evento", null)).toBeNull();
    expect(eventStartFor("evento", "12/12/2026")).toBeNull();
    expect(startRuleView("evento", null)).toEqual({ kind: "event_missing" });
  });
  it("los otros tipos eligen como siempre, aunque tengan una fecha guardada", () => {
    for (const t of ["programa", "mentoria", "curso", "servicio", "producto", null]) {
      expect(eventStartFor(t, "2026-12-12")).toBeNull();
      expect(startRuleView(t, "2026-12-12")).toEqual({ kind: "choice" });
    }
  });
  it("muestra la fecha civil sin moverla de día", () => {
    expect(civilDateLabel("2026-12-01")).toBe("01/12/2026");
  });
});
