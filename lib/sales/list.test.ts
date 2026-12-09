import { describe, expect, it } from "vitest";
import { countActiveSalesFilters, parseSalesFilters, PILL_STATUSES, salesFiltersToParams, SALES_PAGE_SIZE, saleListRow, salesQueryFilters, scopeChip, touchEmbed } from "./list";

const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const V1 = "33333333-3333-4333-8333-333333333333";
const U1 = "44444444-4444-4444-8444-444444444444";
const U2 = "55555555-5555-4555-8555-555555555555";

describe("parseSalesFilters", () => {
  it("lee la URL y descarta lo desconocido", () => {
    const f = parseSalesFilters({ pastilla: "con_mora", estado: "paid,inventado,overdue", producto: P1, utm_source: "instagram", atribucion: "manual", desde: "2026-10-01", hasta: "no-es-fecha", pagina: "3" });
    expect(f).toMatchObject({ pill: "con_mora", status: ["paid", "overdue"], productIds: [P1], utmSources: ["instagram"], attributionTypes: ["manual"], from: "2026-10-01", to: null, page: 3 });
    expect(parseSalesFilters({ pastilla: "rara", atribucion: "x", pagina: "-2" })).toMatchObject({ pill: null, attributionTypes: [], page: 1 });
    expect(SALES_PAGE_SIZE).toBe(50);
  });
});

describe("salesQueryFilters", () => {
  it("«Con mora» lista solo overdue", () => {
    expect(salesQueryFilters(parseSalesFilters({ pastilla: "con_mora" }))).toEqual([{ column: "status", op: "in", value: ["overdue"] }]);
    expect(PILL_STATUSES.canceladas).toContain("cancelled");
  });

  it("producto y variante filtran por el SNAPSHOT (una venta de un producto archivado sigue apareciendo)", () => {
    const filters = salesQueryFilters(parseSalesFilters({ producto: P1, variante: V1 }));
    expect(filters).toEqual([
      { column: "product_snapshot->>product_id", op: "in", value: [P1] },
      { column: "product_snapshot->>variant_id", op: "in", value: [V1] },
    ]);
  });

  it("varias opciones de un filtro son «cualquiera de estas» (in)", () => {
    const filters = salesQueryFilters(parseSalesFilters({ producto: `${P1},${P2}`, vendedor: [U1, U2], canal: "organic,paid" }));
    expect(filters).toEqual([
      { column: "product_snapshot->>product_id", op: "in", value: [P1, P2] },
      { column: "vendedor_id", op: "in", value: [U1, U2] },
      { column: "contact_touches.channel", op: "in", value: ["organic", "paid"] },
    ]);
  });

  it("un id que no tiene forma de uuid se descarta (nunca llega a la consulta)", () => {
    expect(parseSalesFilters({ producto: `p1,${P1}`, vendedor: "x),or(y", setter: "" })).toMatchObject({ productIds: [P1], vendedorIds: [], setterIds: [] });
  });

  it("los filtros de atribución leen attribution->>source|medium|campaign y el tipo", () => {
    const filters = salesQueryFilters(parseSalesFilters({ utm_source: "instagram", utm_medium: "paid_social", utm_campaign: "octubre", atribucion: "none" }));
    expect(filters.map((f) => f.column)).toEqual(["attribution->>source", "attribution->>medium", "attribution->>campaign", "attribution_type"]);
    expect(filters[2]).toMatchObject({ op: "ilike", value: "%octubre%" });
  });

  it("un campaña con comodines de PostgREST se sanea", () => {
    const [f] = salesQueryFilters(parseSalesFilters({ utm_campaign: "a,b%c(d)" }));
    expect(f.value).toBe("%a b c d %");
  });

  it("rango de fechas de venta", () => {
    expect(salesQueryFilters(parseSalesFilters({ desde: "2026-10-01", hasta: "2026-10-31" }))).toEqual([
      { column: "sale_date", op: "gte", value: "2026-10-01" },
      { column: "sale_date", op: "lte", value: "2026-10-31" },
    ]);
  });
});

describe("saleListRow", () => {
  const sale = { id: "s1", sale_date: "2026-10-10", status: "pending_payment", final_amount: 1250, product_snapshot: { product_name: "Mentoría", variant_name: "Estándar" }, attribution: { source: "instagram", medium: "paid_social", campaign: "octubre" }, attribution_type: "last_touch", contact_id: "c1", vendedor_id: null };
  const now = new Date("2026-10-11T00:00:00Z");

  it("cobrado y pendiente se calculan con saleBalance en céntimos, no con sumas en flotante", () => {
    const row = saleListRow(sale, [416.67, 416.67].map((amount) => ({ amount, status: "paid" })).concat([{ amount: 416.66, status: "scheduled" }]), now, "UTC");
    expect(row).toMatchObject({ paid: 833.34, pending: 416.66, product: "Mentoría" });
  });

  it("la atribución se muestra como «source / medium · campaña», y sin atribución lo dice", () => {
    expect(saleListRow(sale, [], now, "UTC").attribution).toBe("instagram / paid_social · octubre");
    expect(saleListRow({ ...sale, attribution: null, attribution_type: "none" }, [], now, "UTC").attribution).toBe("Sin atribución");
  });

  it("el chip de alcance", () => {
    expect(scopeChip(true)).toBe("Todas las ventas del equipo");
    expect(scopeChip(false)).toBe("Solo tus ventas");
  });
});

describe("filtros por canal y por pieza (Extra I, F49)", () => {
  const PIECE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

  it("se leen de la URL; un canal que no existe o una pieza que no es un id se ignoran", () => {
    expect(parseSalesFilters({ canal: "organic", pieza: PIECE })).toMatchObject({ channels: ["organic"], pieceId: PIECE });
    expect(parseSalesFilters({ canal: "inventado", pieza: "no-es-un-id" })).toMatchObject({ channels: [], pieceId: null });
  });

  it("filtran sobre el toque embebido de la venta", () => {
    expect(salesQueryFilters(parseSalesFilters({ canal: "paid", pieza: PIECE }))).toEqual([
      { column: "contact_touches.channel", op: "in", value: ["paid"] },
      { column: "contact_touches.content_post_id", op: "eq", value: PIECE },
    ]);
  });

  it("el toque se embebe como inner solo cuando hay uno de los dos filtros", () => {
    expect(touchEmbed(parseSalesFilters({}))).toBe("");
    expect(touchEmbed(parseSalesFilters({ canal: "organic" }))).toBe(", contact_touches!attribution_touch_id!inner(id)");
    expect(touchEmbed(parseSalesFilters({ pieza: PIECE }))).toContain("!inner");
  });

  it("viajan en la URL (ida y vuelta) y cuentan como filtros activos", () => {
    const f = parseSalesFilters({ canal: "referral", pieza: PIECE });
    expect(salesFiltersToParams(f).toString()).toBe(`canal=referral&pieza=${PIECE}`);
    expect(parseSalesFilters(Object.fromEntries(salesFiltersToParams(f).entries()))).toEqual(f);
    expect(countActiveSalesFilters(f)).toBe(2);
  });

  it("cada fila arranca con «Sin origen identificado» hasta que la página le pone el toque", () => {
    const row = saleListRow({ id: "s1", sale_date: "2026-10-10", status: "paid", final_amount: 1, product_snapshot: {}, attribution: null, attribution_type: "none", contact_id: "c1", vendedor_id: null }, [], new Date("2026-10-11T00:00:00Z"), "UTC");
    expect(row.origin).toEqual({ channel: null, channelLabel: "Sin origen", summary: "Sin origen identificado" });
  });
});

describe("filtros ↔ URL", () => {
  it("ida y vuelta: lo que se escribe en la URL se lee igual", () => {
    const f = parseSalesFilters({ pastilla: "esta_semana", estado: "paid,overdue", producto: `${P1},${P2}`, variante: V1, vendedor: U1, setter: U2, utm_source: "instagram,facebook", utm_medium: "paid_social", utm_campaign: "oct", atribucion: "none", desde: "2026-10-01", hasta: "2026-10-31", q: "ana", pagina: "2" });
    const params = Object.fromEntries(salesFiltersToParams(f).entries());
    expect(parseSalesFilters(params)).toEqual(f);
  });

  it("sin filtros no escribe nada, y los globitos no cuentan pastilla, búsqueda ni página", () => {
    expect(salesFiltersToParams(parseSalesFilters({})).toString()).toBe("");
    expect(countActiveSalesFilters(parseSalesFilters({ pastilla: "con_mora", q: "ana", pagina: "3" }))).toBe(0);
    expect(countActiveSalesFilters(parseSalesFilters({ estado: "paid", producto: `${P1},${P2}`, desde: "2026-10-01" }))).toBe(3);
  });

  it("un link viejo con un valor y uno con el parámetro repetido se leen como lista", () => {
    expect(parseSalesFilters({ producto: P1 }).productIds).toEqual([P1]);
    expect(parseSalesFilters({ producto: [P1, P2] }).productIds).toEqual([P1, P2]);
    // Al reescribirse sale con comas (así las vistas guardadas no pierden valores al rehidratarse).
    expect(salesFiltersToParams(parseSalesFilters({ producto: [P1, P2] })).toString()).toBe(`producto=${encodeURIComponent(`${P1},${P2}`)}`);
  });
});

describe("orden ↔ URL", () => {
  it("viaja en la URL, ida y vuelta, y no cuenta como filtro", () => {
    const f = parseSalesFilters({ orden: "next_payment", dir: "asc", estado: "paid" });
    expect(f.sort).toEqual({ key: "next_payment", dir: "asc" });
    expect(salesFiltersToParams(f).toString()).toBe("estado=paid&orden=next_payment&dir=asc");
    expect(parseSalesFilters(Object.fromEntries(salesFiltersToParams(f).entries()))).toEqual(f);
    expect(countActiveSalesFilters(f)).toBe(1);
  });
});

describe("próximo pago y detalle del pendiente en la fila", () => {
  it("la fila trae el primer pago sin cobrar y la lista por fecha", () => {
    const row = saleListRow(
      { id: "s1", sale_date: "2026-10-10", status: "overdue", final_amount: 900, product_snapshot: {}, attribution: null, attribution_type: "none", contact_id: "c1", vendedor_id: null },
      [
        { id: "p1", amount: 300, status: "paid", due_date: "2026-10-10" },
        { id: "p3", amount: 300, status: "scheduled", due_date: "2026-12-10" },
        { id: "p2", amount: 300, status: "overdue", due_date: "2026-11-10" },
      ],
      new Date("2026-11-18T00:00:00Z"),
      "UTC",
    );
    expect(row.nextPayment).toEqual({ id: "p2", dueDate: "2026-11-10", amount: 300, overdue: true });
    expect(row.openPayments.map((p) => p.id)).toEqual(["p2", "p3"]);
    expect(row.pending).toBe(600);
  });
});
