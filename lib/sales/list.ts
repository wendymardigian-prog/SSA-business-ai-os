/**
 * El listado de ventas (plano F25): filtros desde la URL, pastillas, columnas calculadas y
 * el chip de alcance. Puro: la página arma la consulta con esto y la RLS decide qué ve cada
 * persona (un Member con alcance `own` ve solo las suyas aunque la URL pida otro vendedor).
 */
import { isDateOnly } from "@/lib/shared/dates";
import { ATTRIBUTION_TYPES, SALE_STATUSES } from "./labels";
import { saleBalance, salePaid } from "./sale-math";
import { describeAttribution, type SaleAttribution } from "@/lib/attribution/attribution";
import { CHANNELS, type TouchChannelKey } from "@/lib/contacts/taxonomy";
import { snapshotProductName, snapshotText, snapshotVariantName } from "./sale-text";
import { nextPayment, openPayments, type OpenPayment, type PaymentLike } from "./next-payment";
import { parseSalesSort, salesSortToParams, type SalesSort } from "./sort";
import { GROUP_BY_LABEL } from "@/lib/catalog/variant-labels";
import { normalizeCategory } from "@/lib/categories";
import { csvListParam, csvParamValue, pickEnumList } from "@/lib/url-params";

export const SALES_PAGE_SIZE = 50;

export const PILLS = ["al_dia", "con_mora", "esta_semana", "canceladas"] as const;
export type Pill = (typeof PILLS)[number];

export const PILL_LABELS: Record<Pill, string> = {
  al_dia: "Al día",
  con_mora: "Con mora",
  esta_semana: "Por cobrar esta semana",
  canceladas: "Canceladas",
};

/** Los estados de cada pastilla (la de «esta semana» se resuelve por los pagos programados). */
export const PILL_STATUSES: Record<Exclude<Pill, "esta_semana">, readonly string[]> = {
  al_dia: ["pending_payment", "reserved", "paid", "subscription_active"],
  con_mora: ["overdue"],
  canceladas: ["cancelled", "subscription_cancelled", "refunded"],
};

export interface SalesFilters {
  pill: Pill | null;
  status: string[];
  /** Producto y variante (8/12/2026: varios a la vez, `?producto=a,b`). */
  productIds: string[];
  variantIds: string[];
  /** Una etiqueta de variante (00546, `?etiqueta=`): la página la resuelve a las variantes que la tienen. */
  label: string | null;
  /** `?agrupar=etiqueta`: el resumen por etiqueta arriba de la tabla. No es un filtro (no cambia qué ventas entran). */
  groupBy: typeof GROUP_BY_LABEL | null;
  vendedorIds: string[];
  setterIds: string[];
  utmSources: string[];
  utmMediums: string[];
  utmCampaign: string | null;
  attributionTypes: string[];
  /** El canal del toque de la venta (Extra I, F49): `?canal=` (uno o varios). */
  channels: TouchChannelKey[];
  /** La pieza de contenido del toque de la venta (Extra I, F49): `?pieza=<id>`. */
  pieceId: string | null;
  from: string | null;
  to: string | null;
  q: string | null;
  /** El orden de la tabla (`?orden=&dir=`): no es un filtro, pero viaja en la URL y se guarda con las vistas. */
  sort: SalesSort;
  page: number;
}

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined): string | null => {
  const raw = Array.isArray(v) ? v[0] : v;
  return raw && raw.trim() ? raw.trim().slice(0, 120) : null;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Una lista de ids: solo los que tienen forma de uuid (la consulta filtra además por el workspace y la RLS). */
const ids = (v: string | string[] | undefined): string[] => csvListParam(v).filter((x) => UUID.test(x));
/** Una lista de texto libre (source, medium): con tope de largo por valor. */
const texts = (v: string | string[] | undefined): string[] => csvListParam(v).map((x) => x.slice(0, 120));

/** Arma los filtros desde la URL: lo desconocido se ignora. */
export function parseSalesFilters(params: Params): SalesFilters {
  const pill = one(params.pastilla);
  const piece = one(params.pieza);
  const date = (key: string) => {
    const v = one(params[key]);
    return v && isDateOnly(v) ? v : null;
  };
  const page = Number(one(params.pagina));
  return {
    pill: (PILLS as readonly string[]).includes(pill ?? "") ? (pill as Pill) : null,
    status: pickEnumList(params.estado, SALE_STATUSES as readonly string[]),
    productIds: ids(params.producto),
    variantIds: ids(params.variante),
    label: normalizeCategory(one(params.etiqueta)),
    groupBy: one(params.agrupar) === GROUP_BY_LABEL ? GROUP_BY_LABEL : null,
    vendedorIds: ids(params.vendedor),
    setterIds: ids(params.setter),
    utmSources: texts(params.utm_source),
    utmMediums: texts(params.utm_medium),
    utmCampaign: one(params.utm_campaign),
    attributionTypes: pickEnumList(params.atribucion, ATTRIBUTION_TYPES as readonly string[]),
    channels: pickEnumList(params.canal, CHANNELS as readonly TouchChannelKey[]),
    pieceId: piece && UUID.test(piece) ? piece : null,
    from: date("desde"),
    to: date("hasta"),
    q: one(params.q),
    sort: parseSalesSort(params),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** Un filtro de columna sobre `sales`, listo para aplicar a la consulta. */
export interface QueryFilter {
  column: string;
  op: "eq" | "in" | "gte" | "lte" | "ilike";
  value: string | string[];
}

/**
 * Los filtros que se aplican a la consulta de `sales`. Producto y variante filtran por el
 * SNAPSHOT (`product_snapshot->>product_id`): una venta de un producto archivado sigue
 * apareciendo. Los de atribución leen `attribution->>source|medium|campaign` (índices de la 00162).
 */
export function salesQueryFilters(f: SalesFilters): QueryFilter[] {
  const out: QueryFilter[] = [];
  const statuses = f.pill && f.pill !== "esta_semana" ? PILL_STATUSES[f.pill] : f.status;
  if (statuses.length > 0) out.push({ column: "status", op: "in", value: [...statuses] });
  // Varias opciones de un filtro = cualquiera de ellas (`in`); filtros distintos se suman (y).
  const list = (column: string, values: readonly string[]) => {
    if (values.length > 0) out.push({ column, op: "in", value: [...values] });
  };
  list("product_snapshot->>product_id", f.productIds);
  list("product_snapshot->>variant_id", f.variantIds);
  list("vendedor_id", f.vendedorIds);
  list("setter_id", f.setterIds);
  list("attribution->>source", f.utmSources);
  list("attribution->>medium", f.utmMediums);
  if (f.utmCampaign) out.push({ column: "attribution->>campaign", op: "ilike", value: `%${f.utmCampaign.replace(/[%_,()]/g, " ")}%` });
  list("attribution_type", f.attributionTypes);
  // El canal y la pieza viven en el TOQUE al que apunta la venta: se filtran sobre el recurso embebido (ver `touchEmbed`).
  list(`${TOUCH_EMBED}.channel`, f.channels);
  if (f.pieceId) out.push({ column: `${TOUCH_EMBED}.content_post_id`, op: "eq", value: f.pieceId });
  if (f.from) out.push({ column: "sale_date", op: "gte", value: f.from });
  if (f.to) out.push({ column: "sale_date", op: "lte", value: f.to });
  return out;
}

/** El recurso embebido del toque de la venta (`sales.attribution_touch_id`). */
export const TOUCH_EMBED = "contact_touches";

/**
 * La parte del `select` que trae el toque embebido. Con un filtro por canal o por pieza es un `inner` (solo quedan las
 * ventas cuyo toque cumple); sin filtro no se pide: el origen de cada fila se lee aparte, en una sola consulta.
 */
export function touchEmbed(f: Pick<SalesFilters, "channels" | "pieceId">): string {
  return f.channels.length > 0 || f.pieceId ? `, ${TOUCH_EMBED}!attribution_touch_id!inner(id)` : "";
}

export interface SaleListRowInput {
  id: string;
  sale_date: string;
  status: string;
  final_amount: unknown;
  product_snapshot: unknown;
  attribution: unknown;
  attribution_type: string;
  contact_id: string;
  vendedor_id: string | null;
}

export interface SaleListRow {
  id: string;
  contactId: string;
  saleDate: string;
  /** «Producto · Variante»: para las tarjetas del celular. */
  product: string;
  /** Solo el producto y solo la variante: cada uno tiene su columna en la tabla. */
  productName: string;
  variantName: string | null;
  finalAmount: number;
  /** Cobrado neto y pendiente en dólares, calculados en céntimos (nunca sumas en flotante). */
  paid: number;
  pending: number;
  status: string;
  vendedorId: string | null;
  attribution: string;
  /** El origen de la venta (F49): el canal y una linea corta. Lo completa la pagina con el toque de la venta. */
  origin: { channel: string | null; channelLabel: string; summary: string };
  /** El primer pago sin cobrar (moroso o programado), aunque ya esté vencido; null si no queda ninguno. */
  nextPayment: OpenPayment | null;
  /** Todos los morosos y programados, por fecha: el detalle del Pendiente. */
  openPayments: OpenPayment[];
}

/** Cobrado y pendiente salen de `saleBalance` en céntimos. */
export function saleListRow(
  sale: SaleListRowInput,
  payments: ReadonlyArray<PaymentLike>,
  now: Date,
  timeZone: string,
): SaleListRow {
  const attribution = sale.attribution_type === "none" ? null : (sale.attribution as SaleAttribution | null);
  return {
    id: sale.id,
    contactId: sale.contact_id,
    saleDate: sale.sale_date,
    product: snapshotText(sale.product_snapshot),
    productName: snapshotProductName(sale.product_snapshot),
    variantName: snapshotVariantName(sale.product_snapshot),
    finalAmount: Number(sale.final_amount) || 0,
    paid: salePaid(payments),
    pending: saleBalance(sale.final_amount, payments),
    nextPayment: nextPayment(payments),
    openPayments: openPayments(payments),
    status: sale.status,
    vendedorId: sale.vendedor_id,
    origin: { channel: null, channelLabel: "Sin origen", summary: "Sin origen identificado" },
    attribution: attribution && (attribution.source || attribution.medium || attribution.campaign)
      ? [attribution.source, attribution.medium].filter(Boolean).join(" / ") + (attribution.campaign ? ` · ${attribution.campaign}` : "")
      : describeAttribution(null, now, timeZone),
  };
}

/** El chip de alcance: quién mira qué. */
export function scopeChip(hasAllScope: boolean): string {
  return hasAllScope ? "Todas las ventas del equipo" : "Solo tus ventas";
}

/** Los estados que se ofrecen en el filtro. */
export const STATUS_FILTER_OPTIONS = SALE_STATUSES;

/** Los filtros de vuelta a la URL (los que no están puestos no aparecen). Lo inverso de `parseSalesFilters`. */
export function salesFiltersToParams(f: SalesFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.pill) p.set("pastilla", f.pill);
  const list = (key: string, values: readonly string[]) => {
    const v = csvParamValue(values);
    if (v) p.set(key, v);
  };
  list("estado", f.status);
  list("producto", f.productIds);
  list("variante", f.variantIds);
  if (f.label) p.set("etiqueta", f.label);
  if (f.groupBy) p.set("agrupar", f.groupBy);
  list("vendedor", f.vendedorIds);
  list("setter", f.setterIds);
  list("utm_source", f.utmSources);
  list("utm_medium", f.utmMediums);
  if (f.utmCampaign) p.set("utm_campaign", f.utmCampaign);
  list("atribucion", f.attributionTypes);
  list("canal", f.channels);
  if (f.pieceId) p.set("pieza", f.pieceId);
  if (f.from) p.set("desde", f.from);
  if (f.to) p.set("hasta", f.to);
  if (f.q) p.set("q", f.q);
  salesSortToParams(f.sort, p);
  if (f.page > 1) p.set("pagina", String(f.page));
  return p;
}

/** Cuántos filtros hay puestos (sin contar la pastilla ni la búsqueda ni la página): el globito de «Filtros». */
export function countActiveSalesFilters(f: SalesFilters): number {
  return [
    f.status.length > 0, f.productIds.length > 0, f.variantIds.length > 0, f.label, f.vendedorIds.length > 0, f.setterIds.length > 0,
    f.utmSources.length > 0, f.utmMediums.length > 0, f.utmCampaign, f.attributionTypes.length > 0, f.channels.length > 0, f.pieceId, f.from, f.to,
  ].filter(Boolean).length;
}
