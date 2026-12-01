import { describe, expect, it } from "vitest";
import { relativeWhen } from "./relative-when";

const CR = "America/Costa_Rica"; // UTC-6, sin horario de verano

describe("relativeWhen", () => {
  const now = new Date("2026-12-01T15:00:00Z"); // martes 1/12, 09:00 en Costa Rica

  it("hoy, mañana y otro día", () => {
    expect(relativeWhen("2026-12-01T21:00:00Z", CR, now)).toBe("hoy a las 15:00");
    expect(relativeWhen("2026-12-02T16:30:00Z", CR, now)).toBe("mañana a las 10:30");
    expect(relativeWhen("2026-12-03T21:00:00Z", CR, now)).toBe("el jueves 3/12 a las 15:00");
  });

  it("cuenta por día civil en la zona, no por 24 horas", () => {
    // 23:30 del martes en Costa Rica: a esa hora ya es miércoles en UTC, pero sigue siendo «hoy».
    expect(relativeWhen("2026-12-02T05:30:00Z", CR, now)).toBe("hoy a las 23:30");
    // 00:30 del miércoles en Costa Rica, a las 23:50 del martes: «mañana».
    expect(relativeWhen("2026-12-02T06:30:00Z", CR, new Date("2026-12-02T05:50:00Z"))).toBe("mañana a las 00:30");
  });

  it("cruza fin de mes y de año", () => {
    expect(relativeWhen("2027-01-01T15:00:00Z", CR, new Date("2026-12-31T15:00:00Z"))).toBe("mañana a las 09:00");
    expect(relativeWhen("2027-01-04T15:00:00Z", CR, new Date("2026-12-31T15:00:00Z"))).toBe("el lunes 4/1 a las 09:00");
  });

  it("una fecha que no se puede leer queda vacía; una zona inválida usa UTC", () => {
    expect(relativeWhen("no-es-fecha", CR, now)).toBe("");
    expect(relativeWhen("2026-12-01T21:00:00Z", "Zona/Inventada", now)).toBe("hoy a las 21:00");
  });
});
