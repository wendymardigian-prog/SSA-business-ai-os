import { describe, expect, it } from "vitest";
import endCases from "./service-end.cases.json";
import currentCases from "./current-service.cases.json";
import { pickCurrentService, serviceDateText, serviceDaysLeft, serviceDurationText, serviceEndFromDuration, serviceStatusLabel, todayIn } from "./variables";

describe("serviceEndFromDuration (gemela de svc_create_service, 00547)", () => {
  for (const c of endCases.cases) {
    it(c.name, () => {
      expect(serviceEndFromDuration(c.start, c.type, c.value)).toBe(c.end);
    });
  }
});

describe("pickCurrentService", () => {
  for (const c of currentCases.cases) {
    it(c.name, () => {
      expect(pickCurrentService(c.services)?.id ?? null).toBe(c.pick);
    });
  }
});

describe("textos del servicio", () => {
  it("fecha legible, sin correr por zona", () => {
    expect(serviceDateText("2026-12-03")).toBe("3 de diciembre de 2026");
    expect(serviceDateText(null)).toBe("");
  });

  it("días que faltan: el último día es 0, nunca negativo, sin fin vacío", () => {
    expect(serviceDaysLeft("2026-12-10", "2026-12-03")).toBe(7);
    expect(serviceDaysLeft("2026-12-03", "2026-12-03")).toBe(0);
    expect(serviceDaysLeft("2026-11-01", "2026-12-03")).toBe(0);
    expect(serviceDaysLeft(null, "2026-12-03")).toBeNull();
  });

  it("estado en palabras y duración", () => {
    expect(serviceStatusLabel("active")).toBe("Activo");
    expect(serviceStatusLabel("otro")).toBe("");
    expect(serviceDurationText("months", 6)).toBe("6 meses");
    expect(serviceDurationText("weeks", 1)).toBe("1 semana");
    expect(serviceDurationText("lifetime", null)).toBe("De por vida");
    expect(serviceDurationText("months", null)).toBe("");
    expect(serviceDurationText(null, 3)).toBe("");
  });

  it("hoy en la zona del negocio", () => {
    const now = new Date("2026-12-04T02:00:00Z");
    expect(todayIn("America/Argentina/Buenos_Aires", now)).toBe("2026-12-03");
    expect(todayIn("UTC", now)).toBe("2026-12-04");
    expect(todayIn("No/Existe", now)).toBe("2026-12-04");
  });
});
