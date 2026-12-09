// @plantilla-quitar(servicios)
import { describe, expect, it } from "vitest";
import { DEFAULT_FILTERS, LIGHT_LABELS, NO_OWNER, dayLabel, toLight, groupServices, ownerFilterPlan, parseServiceFilters, pendingReviewChip, serializeServiceFilters, type ServiceFilters } from "./list";

describe("la fila de un servicio", () => {
  it("Día 12 de 84, Día 12 sin fin, Pausado y Empieza el 1/1", () => {
    expect(dayLabel({ status: "active", startsOn: "2026-11-01", endsOn: "2027-01-23" }, "2026-11-12")).toBe("Día 12 de 84");
    expect(dayLabel({ status: "active", startsOn: "2026-11-01", endsOn: null }, "2026-11-12")).toBe("Día 12");
    expect(dayLabel({ status: "paused", startsOn: "2026-11-01", endsOn: null }, "2026-11-12")).toBe("Pausado");
    expect(dayLabel({ status: "active", startsOn: "2027-01-01", endsOn: null }, "2026-11-12")).toBe("Empieza el 1/1");
    expect(dayLabel({ status: "pending_confirmation", startsOn: null, endsOn: null }, "2026-11-12")).toBe("Por confirmar");
  });

  it("pasado el fin no cuenta mas alla del total", () => {
    expect(dayLabel({ status: "active", startsOn: "2026-11-01", endsOn: "2026-11-10" }, "2026-11-20")).toBe("Día 10 de 10");
  });

  it("N por revisar: nada con 0, y con mas lleva a Por revisar filtrado", () => {
    expect(pendingReviewChip(0, "c1")).toBeNull();
    expect(pendingReviewChip(3, "c1")).toEqual({ label: "3 por revisar", href: "/dashboard/portal/por-revisar?cliente=c1" });
  });
});

describe("los filtros en la URL", () => {
  it("parse y serialize son inversas", () => {
    const f: ServiceFilters = { view: "board", quick: "red", groupBy: "owner", q: "ana", page: 3, owners: ["11111111-1111-4111-8111-111111111111", NO_OWNER], departedOnly: true };
    expect(parseServiceFilters(new URLSearchParams(serializeServiceFilters(f)))).toEqual(f);
    expect(serializeServiceFilters(DEFAULT_FILTERS)).toBe("");
    expect(parseServiceFilters(new URLSearchParams(""))).toEqual(DEFAULT_FILTERS);
  });

  it("un valor raro cae en el de por defecto", () => {
    expect(parseServiceFilters({ f: "<script>", agrupar: "x", pagina: "-2", responsable: "no-uuid" })).toEqual(DEFAULT_FILTERS);
  });
});

describe("filtro de responsables (varias opciones)", () => {
  const U1 = "11111111-1111-4111-8111-111111111111";
  const U2 = "22222222-2222-4222-8222-222222222222";
  it("un link viejo con un solo responsable es una lista de uno", () => {
    expect(parseServiceFilters({ responsable: U1 }).owners).toEqual([U1]);
  });
  it("acepta la lista con comas y la clave repetida", () => {
    expect(parseServiceFilters({ responsable: `${U1},${U2}` }).owners).toEqual([U1, U2]);
    expect(parseServiceFilters(new URLSearchParams(`responsable=${U1}&responsable=${U2}`)).owners).toEqual([U1, U2]);
    expect(parseServiceFilters({ responsable: [U1, U2] }).owners).toEqual([U1, U2]);
  });
  it("descarta lo que no es un uuid ni «Sin responsable»", () => {
    expect(parseServiceFilters({ responsable: `x,${U2},a)or(b,${NO_OWNER}` }).owners).toEqual([U2, NO_OWNER]);
  });
  it("se escribe con comas y convive con baja=1", () => {
    const qs = serializeServiceFilters({ ...DEFAULT_FILTERS, owners: [U1, U2], departedOnly: true });
    expect(new URLSearchParams(qs).get("responsable")).toBe(`${U1},${U2}`);
    expect(parseServiceFilters(new URLSearchParams(qs)).departedOnly).toBe(true);
  });
  it("«cualquiera de estos»: ids en un in y, con «Sin responsable», también los que no tienen a nadie", () => {
    expect(ownerFilterPlan([])).toBeNull();
    expect(ownerFilterPlan([U1, U2])).toEqual({ ids: [U1, U2], includeNone: false });
    expect(ownerFilterPlan([U1, NO_OWNER])).toEqual({ ids: [U1], includeNone: true });
    expect(ownerFilterPlan([NO_OWNER])).toEqual({ ids: [], includeNone: true });
  });
});

describe("agrupar y el tablero", () => {
  const items = [
    { phaseName: "Onboarding", light: "red" as const, ownerName: "Ana", status: "active" as const },
    { phaseName: "Trabajo", light: "green" as const, ownerName: "Beto", status: "active" as const },
    { phaseName: "Onboarding", light: "yellow" as const, ownerName: null, status: "active" as const },
  ];
  it("por fase", () => {
    expect(groupServices(items, "phase").map((g) => [g.label, g.items.length])).toEqual([["Onboarding", 2], ["Trabajo", 1]]);
  });
  it("por semaforo, en orden de gravedad", () => {
    expect(groupServices(items, "light").map((g) => g.label)).toEqual(["Rojo", "Amarillo", "En verde"]);
  });
  it("por responsable, con Sin responsable", () => {
    expect(groupServices(items, "owner").map((g) => g.label)).toContain("Sin responsable");
  });
});

describe("el semáforo que viene de la base", () => {
  it("traduce «grey» (00330) a «gray» y descarta lo desconocido", () => {
    expect(toLight("grey")).toBe("gray");
    expect(toLight("gray")).toBe("gray");
    expect(toLight("red")).toBe("red");
    expect(toLight("yellow")).toBe("yellow");
    expect(toLight("green")).toBe("green");
    expect(toLight(null)).toBeNull();
    expect(toLight(undefined)).toBeNull();
    expect(toLight("violeta")).toBe("gray");
    expect(LIGHT_LABELS[toLight("grey")!]).toBe("Gris");
  });
});
