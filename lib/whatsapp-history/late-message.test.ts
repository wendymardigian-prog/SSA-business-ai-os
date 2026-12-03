import { describe, expect, it } from "vitest";
import {
  classifyInboundTiming,
  GAP_MARGIN_MS,
  GAP_MAX_LOOKBACK_MS,
  gapWindowStart,
  LATE_MESSAGE_MS,
} from "./late-message";

const NOW = new Date("2026-12-02T15:00:00.000Z");

describe("classifyInboundTiming", () => {
  it("un mensaje de hace segundos es en vivo", () => {
    expect(classifyInboundTiming("2026-12-02T14:59:50.000Z", NOW)).toBe("live");
  });

  it("justo en el umbral sigue en vivo; un milisegundo mas es tardio", () => {
    expect(classifyInboundTiming(new Date(NOW.getTime() - LATE_MESSAGE_MS).toISOString(), NOW)).toBe("live");
    expect(classifyInboundTiming(new Date(NOW.getTime() - LATE_MESSAGE_MS - 1).toISOString(), NOW)).toBe("late");
  });

  it("un mensaje de hace dos horas es tardio", () => {
    expect(classifyInboundTiming("2026-12-02T13:00:00.000Z", NOW)).toBe("late");
  });

  it("una fecha del futuro (reloj corrido) es en vivo", () => {
    expect(classifyInboundTiming("2026-12-02T15:05:00.000Z", NOW)).toBe("live");
  });

  it("una fecha invalida sigue el camino de siempre", () => {
    expect(classifyInboundTiming("no-es-fecha", NOW)).toBe("live");
  });
});

describe("gapWindowStart", () => {
  it("sin mensajes no hay recuperacion automatica", () => {
    expect(gapWindowStart(null, NOW)).toBeNull();
    expect(gapWindowStart("basura", NOW)).toBeNull();
  });

  it("arranca una hora antes del ultimo mensaje", () => {
    const last = "2026-12-02T10:00:00.000Z";
    expect(gapWindowStart(last, NOW)?.toISOString()).toBe(
      new Date(new Date(last).getTime() - GAP_MARGIN_MS).toISOString(),
    );
  });

  it("nunca mira mas atras que el tope", () => {
    expect(gapWindowStart("2026-01-01T00:00:00.000Z", NOW)?.toISOString()).toBe(
      new Date(NOW.getTime() - GAP_MAX_LOOKBACK_MS).toISOString(),
    );
  });
});
