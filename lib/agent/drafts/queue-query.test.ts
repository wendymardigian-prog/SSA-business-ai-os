import { describe, it, expect } from "vitest";
import { compareQueue, draftOwner, isDefaultQuienes, matchesAnyOwner, matchesOwner, ownerOrFilter, parseDraftFilters, quienesParamValue } from "./queue-query";

const NOW = new Date("2026-09-25T12:00:00.000Z");
const at = (h: number) => new Date(NOW.getTime() + h * 3_600_000).toISOString();

describe("de quien es un borrador", () => {
  it("setter; sin setter, vendedor; sin ninguno, sin asignar", () => {
    expect(draftOwner({ setter_id: "s", vendedor_id: "v" })).toBe("s");
    expect(draftOwner({ setter_id: null, vendedor_id: "v" })).toBe("v");
    expect(draftOwner({ setter_id: null, vendedor_id: null })).toBeNull();
  });

  it("filtro por persona", () => {
    expect(matchesOwner("u-1", "mios", "u-1")).toBe(true);
    expect(matchesOwner("u-2", "mios", "u-1")).toBe(false);
    expect(matchesOwner(null, "sin-asignar", "u-1")).toBe(true);
    expect(matchesOwner("u-2", "u-2", "u-1")).toBe(true);
    expect(matchesOwner(null, "todos", "u-1")).toBe(true);
  });
});

describe("filtros de la URL", () => {
  it("por defecto: mios y pendientes; un id que no es del workspace se ignora", () => {
    expect(parseDraftFilters({}, { memberIds: ["u-1"], channelIds: [] })).toMatchObject({ quienes: ["mios"], estado: "pendientes", ventana: "", canales: [] });
    expect(parseDraftFilters({ quien: "u-99" }, { memberIds: ["u-1"], channelIds: [] }).quienes).toEqual(["mios"]);
    expect(parseDraftFilters({ quien: "u-1", ventana: "por-vencer" }, { memberIds: ["u-1"], channelIds: [] })).toMatchObject({ quienes: ["u-1"], ventana: "por-vencer" });
  });

  it("varias opciones: lista con comas o parametro repetido; lo inventado se descarta; 'todos' es la lista vacia", () => {
    const known = { memberIds: ["u-1", "u-2"], channelIds: ["ch-1", "ch-2"] };
    expect(parseDraftFilters({ quien: "u-1,sin-asignar,u-99" }, known).quienes).toEqual(["u-1", "sin-asignar"]);
    expect(parseDraftFilters({ quien: ["mios", "u-2"] }, known).quienes).toEqual(["mios", "u-2"]);
    expect(parseDraftFilters({ quien: "todos" }, known).quienes).toEqual([]);
    expect(parseDraftFilters({ canal: "ch-1,ch-9,ch-2" }, known).canales).toEqual(["ch-1", "ch-2"]);
    expect(parseDraftFilters({ canal: ["ch-2"] }, known).canales).toEqual(["ch-2"]);
  });

  it("vuelve a la URL: los mios solos no se escriben; vacio es 'todos'", () => {
    expect(quienesParamValue(["mios"])).toBe("");
    expect(quienesParamValue([])).toBe("todos");
    expect(quienesParamValue(["mios", "sin-asignar"])).toBe("mios,sin-asignar");
    expect(isDefaultQuienes(["mios"])).toBe(true);
    expect(isDefaultQuienes(["mios", "u-1"])).toBe(false);
  });
});

describe("filtro por varias personas", () => {
  it("en la cola: cualquiera de las elegidas; vacio = todas", () => {
    expect(matchesAnyOwner("u-2", ["mios", "u-2"], "u-1")).toBe(true);
    expect(matchesAnyOwner(null, ["mios", "sin-asignar"], "u-1")).toBe(true);
    expect(matchesAnyOwner("u-3", ["mios", "sin-asignar"], "u-1")).toBe(false);
    expect(matchesAnyOwner("u-3", [], "u-1")).toBe(true);
  });

  it("en el historial: un or sobre contacts con el setter, el vendedor sin setter y los sin asignar", () => {
    expect(ownerOrFilter([], "u-1")).toBeNull();
    expect(ownerOrFilter(["mios"], "u-1")).toBe("setter_id.in.(u-1),and(setter_id.is.null,vendedor_id.in.(u-1))");
    expect(ownerOrFilter(["sin-asignar"], "u-1")).toBe("and(setter_id.is.null,vendedor_id.is.null)");
    expect(ownerOrFilter(["mios", "u-2", "sin-asignar"], "u-1")).toBe(
      "setter_id.in.(u-1,u-2),and(setter_id.is.null,vendedor_id.in.(u-1,u-2)),and(setter_id.is.null,vendedor_id.is.null)",
    );
  });
});

describe("orden de la cola", () => {
  it("lo que vence antes primero; cerrados y sin ventana al fondo", () => {
    const rows = [
      { id: "sin-ventana", sendable_until: null, created_at: at(-10) },
      { id: "cerrado", sendable_until: at(-1), created_at: at(-30) },
      { id: "tarde", sendable_until: at(20), created_at: at(-4) },
      { id: "pronto", sendable_until: at(2), created_at: at(-22) },
    ];
    expect([...rows].sort((a, b) => compareQueue(a, b, NOW)).map((r) => r.id)).toEqual(["pronto", "tarde", "cerrado", "sin-ventana"]);
  });

  it("con dos canales de plazos distintos, manda la ventana y no la fecha", () => {
    const wa = { sendable_until: at(1), created_at: at(-1) };
    const ig = { sendable_until: at(10), created_at: at(-14) };
    expect(compareQueue(wa, ig, NOW)).toBeLessThan(0);
  });
});
