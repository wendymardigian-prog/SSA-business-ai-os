import { describe, expect, it } from "vitest";
import { effectiveServiceStart } from "./service-start-effective";

describe("effectiveServiceStart", () => {
  it("con servicio con fecha, manda la del servicio", () => {
    expect(effectiveServiceStart("2026-12-02", { startsOn: "2026-12-09" })).toEqual({ date: "2026-12-09", source: "service" });
  });
  it("un servicio sin fecha (por confirmar) deja la prevista de la venta", () => {
    expect(effectiveServiceStart("2026-12-02", { startsOn: null })).toEqual({ date: "2026-12-02", source: "sale" });
  });
  it("sin servicio, la de la venta", () => {
    expect(effectiveServiceStart("2026-12-02", null)).toEqual({ date: "2026-12-02", source: "sale" });
  });
  it("sin ninguna, no hay fecha", () => {
    expect(effectiveServiceStart(null, undefined)).toEqual({ date: null, source: "none" });
    expect(effectiveServiceStart("", { startsOn: null })).toEqual({ date: null, source: "none" });
  });
});
