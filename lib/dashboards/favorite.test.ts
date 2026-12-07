import { describe, expect, it } from "vitest";
import { DASHBOARDS } from "./available";
import { isDashboardFavoriteCandidate, parseDashboardFavorite } from "./favorite";

describe("parseDashboardFavorite", () => {
  it("lee la key de un dashboard que existe", () => {
    expect(parseDashboardFavorite({ dashboards: "ads" })).toBe("ads");
    expect(parseDashboardFavorite({ ventas: "/dashboard/contacts", dashboards: "agenda" })).toBe("agenda");
  });

  it("una key inventada, una ruta o un tipo raro da null", () => {
    for (const value of ["otro", "/dashboard/dashboards/ads", 3, null, ["ads"], { key: "ads" }]) {
      expect(parseDashboardFavorite({ dashboards: value })).toBeNull();
    }
  });

  it("lo que no es un objeto da null y nunca lanza", () => {
    for (const raw of [null, undefined, "ads", 3, [], ["dashboards"]]) expect(parseDashboardFavorite(raw)).toBeNull();
  });

  it("sin la clave, null", () => {
    expect(parseDashboardFavorite({ ventas: "/dashboard/contacts" })).toBeNull();
  });
});

describe("isDashboardFavoriteCandidate", () => {
  it("acepta cada dashboard abrible y ningun «Próximamente»", () => {
    for (const d of DASHBOARDS) expect(isDashboardFavoriteCandidate(d.key)).toBe(!d.comingSoon);
    expect(isDashboardFavoriteCandidate("")).toBe(false);
    expect(isDashboardFavoriteCandidate(undefined)).toBe(false);
  });
});
