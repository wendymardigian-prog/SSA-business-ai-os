import { describe, expect, it } from "vitest";
import {
  applyCallFilters, callFiltersToParams, callTypeLabel, countActiveCallFilters, EMPTY_FILTERS, estimateBatch, groupRows,
  isNonSaleRow, isSaleCallType, mergeColumns, parseCallFilters, parseSavedViews, sortRows, typeDeciderText, weekStartKey, type CallFilters,
  callScopeLabel, callListColumns, serviceCellLabel,
} from "./list";

const CLOSER = "11111111-1111-4111-8111-111111111111";
const ctx = { closerIds: [CLOSER] };

describe("tipos de venta y etiquetas", () => {
  it("cierre/seguimiento/triaje son de venta; equipo y los propios no", () => {
    expect(isSaleCallType("cierre")).toBe(true);
    expect(isSaleCallType("equipo")).toBe(false);
    expect(isSaleCallType("mi_tipo")).toBe(false);
    expect(isSaleCallType("venta")).toBe(true);
  });
  it("needs_review nunca es gris; not_applicable siempre", () => {
    expect(isNonSaleRow({ call_type: "equipo", analysis_status: "needs_review" })).toBe(false);
    expect(isNonSaleRow({ call_type: "cierre", analysis_status: "not_applicable" })).toBe(true);
    expect(isNonSaleRow({ call_type: null, analysis_status: "pending" })).toBe(false);
  });
  it("callTypeLabel usa el nombre del tipo propio", () => {
    expect(callTypeLabel("cierre")).toBe("Cierre");
    expect(callTypeLabel(null)).toBe("Sin clasificar");
    expect(callTypeLabel("demo", [{ clave: "demo", nombre: "Demo de producto" }])).toBe("Demo de producto");
    expect(callTypeLabel("venta")).toBe("Cierre");
  });
  it("typeDeciderText: regla, IA o persona", () => {
    const d = (classification_source: string | null, classification_rule: string | null = null, classification_confidence: number | null = null) => typeDeciderText({ classification_source, classification_rule, classification_confidence });
    expect(d("rule", "11 participantes")).toBe("regla: 11 participantes");
    expect(d("ai", null, 0.91)).toBe("IA 91%");
    expect(d("human")).toBe("persona");
    expect(d("booking")).toBe("reunión vinculada");
    expect(d("connection")).toBe("área de la conexión");
    expect(d(null, "menos de 10 min")).toBe("regla: menos de 10 min");
    expect(d(null)).toBeNull();
  });
});

describe("orden, agrupacion y semanas", () => {
  it("orden multi-criterio con vacios al final", () => {
    const rows = [{ a: 1, b: "x" }, { a: null, b: "y" }, { a: 1, b: "a" }, { a: 3, b: "z" }];
    const out = sortRows(rows, [{ key: "a", direction: "desc" }, { key: "b", direction: "asc" }], (r, k) => r[k as "a" | "b"]);
    expect(out.map((r) => r.b)).toEqual(["z", "a", "x", "y"]);
  });
  it("agrupa en orden de aparicion", () => {
    const g = groupRows(["a", "b", "a"], (r) => ({ key: r, label: r.toUpperCase() }));
    expect(g.map((x) => [x.label, x.rows.length])).toEqual([["A", 2], ["B", 1]]);
  });
  it("weekStartKey cae en lunes", () => {
    expect(weekStartKey("2026-09-24T15:00:00Z")).toBe("2026-09-21");
    expect(weekStartKey(null)).toBeNull();
  });
});

describe("estimateBatch", () => {
  it("10 × 0,06 con 20 gastados de 25", () => {
    const e = estimateBatch(10, 0.06, 20, 25);
    expect(e).toMatchObject({ costUsd: 0.6, projectedUsd: 20.6, overBudget: false, affordable: 83 });
  });
  it("sin tope: affordable null; sobre el tope: overBudget", () => {
    expect(estimateBatch(3, 0.06, 0, null).affordable).toBeNull();
    expect(estimateBatch(100, 0.06, 24, 25)).toMatchObject({ overBudget: true, affordable: 16 });
  });
});

describe("mergeColumns", () => {
  it("respeta el orden guardado, suma nuevas y quita desconocidas", () => {
    const defs = [{ key: "a", label: "A", visible: true }, { key: "b", label: "B", visible: true }, { key: "c", label: "C", visible: false }];
    const out = mergeColumns([{ key: "b", label: "B", visible: false }, { key: "zz", label: "Z", visible: true }, { key: "a", label: "A", visible: true }], defs);
    expect(out.map((c) => `${c.key}:${c.visible}`)).toEqual(["b:false", "a:true", "c:false"]);
  });
});

describe("parseCallFilters", () => {
  it("ignora valores desconocidos sin lanzar", () => {
    const f = parseCallFilters({ closer: "inventado", estado: "nope", vinculo: "x", cmin: "abc", desde: "2026-02-31", tipo: "../../x" }, ctx);
    expect(f).toEqual({ ...EMPTY_FILTERS });
  });
  it("lee los validos", () => {
    const f = parseCallFilters({ closer: CLOSER, estado: "analyzed", vinculo: "sin_vincular", cmin: "60", lmax: "90", tipo: CLOSER, resultado: "venta_deposito", desde: "2026-10-01", hasta: "2026-10-31", q: " Ana, (x) ", pagina: "3" }, ctx);
    expect(f).toMatchObject({ closers: [CLOSER], estados: ["analyzed"], vinculo: "sin_vincular", closerMin: 60, leadMax: 90, tipos: [CLOSER], resultados: ["venta_deposito"], desde: "2026-10-01", hasta: "2026-10-31", q: "Ana x", pagina: 3 });
  });
  it("el area acepta un id o \"sin\"; el tipo, solo un id: una clave vieja en un link de antes se ignora", () => {
    const ID = "11111111-1111-4111-8111-111111111111";
    expect(parseCallFilters({ area: ID, tipo: ID }, ctx)).toMatchObject({ areas: [ID], tipos: [ID] });
    expect(parseCallFilters({ area: "sin" }, ctx).areas).toEqual(["sin"]);
    expect(parseCallFilters({ area: "ventas" }, ctx).areas).toEqual([]);
    expect(parseCallFilters({ tipo: "cierre" }, ctx).tipos).toEqual([]);
    expect(countActiveCallFilters({ ...EMPTY_FILTERS, areas: ["sin"] })).toBe(1);
    expect(callFiltersToParams({ ...EMPTY_FILTERS, areas: ["sin"] }).toString()).toBe("area=sin");
  });
  it("acota los puntajes a 0..100 y valida el tipo", () => {
    expect(parseCallFilters({ cmin: "-5", cmax: "500" }, ctx)).toMatchObject({ closerMin: 0, closerMax: 100 });
    expect(parseCallFilters({ tipo: "<script>" }, ctx).tipos).toEqual([]);
  });
  it("varias opciones: lista con comas o parametro repetido; lo invalido se descarta y el resto sigue", () => {
    const OTHER = "22222222-2222-4222-8222-222222222222";
    const ctx2 = { closerIds: [CLOSER, OTHER] };
    // Un parametro repetido ya no toma solo el primero: son los dos.
    expect(parseCallFilters({ estado: ["error", "analyzed"] }, ctx).estados).toEqual(["error", "analyzed"]);
    expect(parseCallFilters({ estado: "error,nope,analyzed" }, ctx).estados).toEqual(["error", "analyzed"]);
    expect(parseCallFilters({ closer: `${CLOSER},inventado,${OTHER}` }, ctx2).closers).toEqual([CLOSER, OTHER]);
    expect(parseCallFilters({ area: ["sin", OTHER, "ventas"] }, ctx).areas).toEqual(["sin", OTHER]);
    expect(parseCallFilters({ resultado: "venta,<x>,no_venta" }, ctx).resultados).toEqual(["venta", "no_venta"]);
    const f = parseCallFilters({ closer: `${CLOSER},${OTHER}`, tipo: `${CLOSER},${OTHER}`, estado: "error,analyzed" }, ctx2);
    expect(countActiveCallFilters(f)).toBe(3);
    expect(callFiltersToParams(f).toString()).toBe(`closer=${encodeURIComponent(`${CLOSER},${OTHER}`)}&tipo=${encodeURIComponent(`${CLOSER},${OTHER}`)}&estado=${encodeURIComponent("error,analyzed")}`);
    // Ida y vuelta: lo que se escribe se vuelve a leer igual (las vistas guardadas lo necesitan).
    expect(parseCallFilters(Object.fromEntries(callFiltersToParams(f).entries()), ctx2)).toEqual(f);
  });
  it("cuenta los filtros activos y arma la URL de vuelta", () => {
    const f: CallFilters = { ...EMPTY_FILTERS, tipos: ["cierre"], closerMin: 60, pagina: 2 };
    expect(countActiveCallFilters(f)).toBe(2);
    expect(callFiltersToParams(f).toString()).toBe("tipo=cierre&cmin=60&pagina=2");
  });
});

/** Un constructor de consultas que solo anota lo que se le pide. */
function recorder() {
  const calls: Array<[string, ...unknown[]]> = [];
  const q: Record<string, unknown> = {};
  for (const m of ["eq", "in", "is", "not", "gte", "lte", "or"]) q[m] = (...a: unknown[]) => { calls.push([m, ...a]); return q; };
  return { q: q as never, calls };
}

describe("applyCallFilters: se aplican en la consulta", () => {
  it("siempre excluye las archivadas y no inventa filtros de visibilidad", () => {
    const { q, calls } = recorder();
    applyCallFilters(q, EMPTY_FILTERS, { timeZone: "America/Costa_Rica" });
    expect(calls).toEqual([["is", "archived_at", null]]);
  });
  it("'sin vincular' lista solo contact_id null; 'vinculada' lo contrario", () => {
    const a = recorder();
    applyCallFilters(a.q, { ...EMPTY_FILTERS, vinculo: "sin_vincular" }, { timeZone: "UTC" });
    expect(a.calls).toContainEqual(["is", "contact_id", null]);
    const b = recorder();
    applyCallFilters(b.q, { ...EMPTY_FILTERS, vinculo: "vinculada" }, { timeZone: "UTC" });
    expect(b.calls).toContainEqual(["not", "contact_id", "is", null]);
  });
  it("closer, tipo, resultado, estado y rangos de puntaje", () => {
    const { q, calls } = recorder();
    applyCallFilters(q, { ...EMPTY_FILTERS, closers: [CLOSER], tipos: [CLOSER], resultados: ["venta", "no_venta"], estados: ["analyzed", "error"], closerMin: 60, leadMax: 80 }, { timeZone: "UTC" });
    expect(calls).toEqual(expect.arrayContaining([
      ["in", "recorded_by_user_id", [CLOSER]], ["in", "category_id", [CLOSER]], ["in", "outcome", ["venta", "no_venta"]],
      ["in", "analysis_status", ["analyzed", "error"]], ["gte", "closer_score", 60], ["lte", "lead_score", 80],
    ]));
  });
  it("área: «sin clasificar» sola, ids solos, o las dos juntas en un or", () => {
    const AREA_A = "22222222-2222-4222-8222-222222222222";
    const AREA_B = "33333333-3333-4333-8333-333333333333";
    const sin = recorder();
    applyCallFilters(sin.q, { ...EMPTY_FILTERS, areas: ["sin"] }, { timeZone: "UTC" });
    expect(sin.calls).toEqual([["is", "archived_at", null], ["is", "area_id", null], ["eq", "no_show", false]]);
    const ids = recorder();
    applyCallFilters(ids.q, { ...EMPTY_FILTERS, areas: [AREA_A, AREA_B] }, { timeZone: "UTC" });
    expect(ids.calls).toContainEqual(["in", "area_id", [AREA_A, AREA_B]]);
    const mixed = recorder();
    applyCallFilters(mixed.q, { ...EMPTY_FILTERS, areas: ["sin", AREA_A, "x),or(y"] }, { timeZone: "UTC" });
    expect(mixed.calls).toEqual([["is", "archived_at", null], ["or", `and(area_id.is.null,no_show.eq.false),area_id.in.(${AREA_A})`]]);
  });
  it("el rango de fechas se interpreta en la zona de quien mira (Costa Rica = UTC-6)", () => {
    const { q, calls } = recorder();
    applyCallFilters(q, { ...EMPTY_FILTERS, desde: "2026-10-01", hasta: "2026-10-01" }, { timeZone: "America/Costa_Rica" });
    expect(calls).toContainEqual(["gte", "recorded_at", "2026-10-01T06:00:00.000Z"]);
    expect(calls).toContainEqual(["lte", "recorded_at", "2026-10-02T05:59:59.999Z"]);
  });
  it("el filtro por contacto solo acepta un uuid y filtra la consulta; un valor raro se ignora", () => {
    const CONTACT = "11111111-1111-4111-8111-111111111111";
    expect(parseCallFilters({ contacto: CONTACT }, ctx).contacto).toBe(CONTACT);
    expect(parseCallFilters({ contacto: "../../x" }, ctx).contacto).toBe("");
    expect(parseCallFilters({ contacto: `${CONTACT}'--` }, ctx).contacto).toBe("");
    expect(callFiltersToParams({ ...EMPTY_FILTERS, contacto: CONTACT }).get("contacto")).toBe(CONTACT);
    expect(countActiveCallFilters({ ...EMPTY_FILTERS, contacto: CONTACT })).toBe(1);
    const a = recorder();
    applyCallFilters(a.q, { ...EMPTY_FILTERS, contacto: CONTACT }, { timeZone: "UTC" });
    expect(a.calls).toContainEqual(["eq", "contact_id", CONTACT]);
  });

  it("la busqueda mira el titulo y los contactos que coinciden", () => {
    const { q, calls } = recorder();
    applyCallFilters(q, { ...EMPTY_FILTERS, q: "ana" }, { timeZone: "UTC", searchContactIds: [CLOSER, "no-es-uuid"] });
    expect(calls).toContainEqual(["or", `title.ilike.%ana%,contact_id.in.(${CLOSER})`]);
  });
});

describe("vistas guardadas", () => {
  it("lee las validas e ignora la basura", () => {
    expect(parseSavedViews('[{"id":"1","name":"Sin vincular","params":"vinculo=sin_vincular"},{"x":1}]')).toHaveLength(1);
    expect(parseSavedViews("no es json")).toEqual([]);
    expect(parseSavedViews(null)).toEqual([]);
  });
});

describe("callScopeLabel", () => {
  it("dice que grabaciones ve cada quien", () => {
    expect(callScopeLabel("all", "member")).toBe("Todas las del equipo");
    expect(callScopeLabel("own", "owner")).toBe("Todas las del equipo");
    expect(callScopeLabel("areas", "member")).toContain("tus áreas");
    expect(callScopeLabel("own", "member")).toBe("Las tuyas y las de tus contactos");
  });
});

describe("Servicio en Grabaciones (Servicios A4, F136 y F141)", () => {
  const AREA = "22222222-2222-4222-8222-222222222222";
  const CLASE = "33333333-3333-4333-8333-333333333333";
  const SVC = "44444444-4444-4444-8444-444444444444";

  it("servicio=review trae solo las «Por revisar»", () => {
    const { q, calls } = recorder();
    applyCallFilters(q, { ...EMPTY_FILTERS, servicio: "review" }, { timeZone: "UTC" });
    expect(calls).toContainEqual(["eq", "service_link", "review"]);
  });
  it("servicio=sin trae las del área Servicio sin servicio y que no son Clase", () => {
    const { q, calls } = recorder();
    applyCallFilters(q, { ...EMPTY_FILTERS, servicio: "sin" }, { timeZone: "UTC", serviceAreaId: AREA, classTypeId: CLASE });
    expect(calls).toContainEqual(["eq", "area_id", AREA]);
    expect(calls).toContainEqual(["is", "service_id", null]);
    expect(calls).toContainEqual(["or", `category_id.is.null,category_id.neq.${CLASE}`]);
  });
  it("un servicio puntual filtra por service_id", () => {
    const { q, calls } = recorder();
    applyCallFilters(q, { ...EMPTY_FILTERS, servicio: SVC }, { timeZone: "UTC" });
    expect(calls).toContainEqual(["eq", "service_id", SVC]);
  });
  it("«Cargadas a mano» mira summary.manual", () => {
    const { q, calls } = recorder();
    applyCallFilters(q, { ...EMPTY_FILTERS, manual: true }, { timeZone: "UTC" });
    expect(calls).toContainEqual(["not", "summary->manual", "is", null]);
  });
  it("con el módulo apagado el filtro de servicio se ignora; prendido acepta review, sin o un uuid", () => {
    expect(parseCallFilters({ servicio: "review" }, ctx).servicio).toBe("");
    expect(parseCallFilters({ servicio: "review" }, { ...ctx, servicesOn: true }).servicio).toBe("review");
    expect(parseCallFilters({ servicio: SVC }, { ...ctx, servicesOn: true }).servicio).toBe(SVC);
    expect(parseCallFilters({ servicio: "cualquiera" }, { ...ctx, servicesOn: true }).servicio).toBe("");
    expect(callFiltersToParams({ ...EMPTY_FILTERS, servicio: "review", manual: true }).toString()).toBe("servicio=review&manual=1");
  });
  it("callListColumns: sin el módulo no hay columna Servicio; con el módulo, se puede ocultar", () => {
    expect(callListColumns({ servicesOn: false }).map((c) => c.key)).not.toContain("servicio");
    const on = callListColumns({ servicesOn: true });
    const service = on.find((c) => c.key === "servicio");
    expect(service).toMatchObject({ key: "servicio", label: "Servicio" });
    expect(service?.hideable).not.toBe(false);
    expect(on.find((c) => c.key === "lead")?.hideable).toBe(false);
  });
  it("la celda dice «Por revisar» o el servicio", () => {
    expect(serviceCellLabel("review", null)).toEqual({ text: "Por revisar", review: true });
    expect(serviceCellLabel("auto", "Mentoría · Plan anual")).toEqual({ text: "Mentoría · Plan anual", review: false });
    expect(serviceCellLabel(null, null)).toEqual({ text: "", review: false });
  });
});
