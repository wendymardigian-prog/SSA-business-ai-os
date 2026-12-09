/**
 * La pantalla de Pagos (plano F33): filtros desde la URL, pastillas, consulta, filas y totales.
 * Puro: la página arma la consulta con esto y la RLS (`can_see_sale_id`) decide qué ve cada
 * persona. Los totales se calculan en céntimos y coinciden con la suma de las filas.
 */
import { addDays, isDateOnly } from "@/lib/shared/dates";
import { paymentStatusMenu, type PaymentStatusMenuOption } from "./payment-status-menu";
import { delayChip, type DelayChip } from "./delay";
import { fromCents, toCents } from "@/lib/shared/money";
import { paymentMethodName, type PaymentMethodDef } from "./payment-methods";
import { PAYMENT_STATUSES, paymentStatusLabel, paymentTypeLabel } from "./labels";
import { GROUP_BY_LABEL } from "@/lib/catalog/variant-labels";
import { normalizeCategory } from "@/lib/categories";
import { csvListParam, csvParamValue, pickEnumList } from "@/lib/url-params";

export const PAYMENTS_PAGE_SIZE = 50;

export const PAYMENT_PILLS = ["esta_semana", "morosos", "cobrados_mes", "incobrables"] as const;
export type PaymentPill = (typeof PAYMENT_PILLS)[number];

export const PAYMENT_PILL_LABELS: Record<PaymentPill, string> = {
  esta_semana: "Vencen esta semana",
  morosos: "Morosos",
  cobrados_mes: "Cobrados este mes",
  incobrables: "Incobrables",
};

export interface PaymentsFilters {
  pill: PaymentPill | null;
  status: string[];
  /** Método, vendedor, producto y variante (8/12/2026): varios a la vez, «cualquiera de estos». */
  methods: string[];
  dueFrom: string | null;
  dueTo: string | null;
  paidFrom: string | null;
  paidTo: string | null;
  vendedorIds: string[];
  /** Producto y variante de la VENTA (por su snapshot): se resuelven a las ventas que cumplen, no son columnas de `payments`. */
  productIds: string[];
  variantIds: string[];
  /** Una etiqueta de variante (00546, `?etiqueta=`): se resuelve como producto y variante, a las ventas que cumplen. */
  label: string | null;
  /** `?agrupar=etiqueta`: el resumen por etiqueta arriba de la tabla. No es un filtro. */
  groupBy: typeof GROUP_BY_LABEL | null;
  /** «Cobrados con más de N días de atraso»: `delay_days > N`. */
  delayOver: number | null;
  q: string | null;
  page: number;
}

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined): string | null => {
  const raw = Array.isArray(v) ? v[0] : v;
  return raw && raw.trim() ? raw.trim().slice(0, 120) : null;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Ids con forma de uuid (la consulta filtra además por el workspace y la RLS). */
const ids = (v: string | string[] | undefined): string[] => csvListParam(v).filter((x) => UUID.test(x));
/** La clave de un método de pago (las define cada negocio): letras, números, guion y guion bajo. */
const METHOD_KEY = /^[a-z0-9_-]{1,60}$/i;

export function parsePaymentsFilters(params: Params): PaymentsFilters {
  const pill = one(params.pastilla);
  const date = (key: string) => {
    const v = one(params[key]);
    return v && isDateOnly(v) ? v : null;
  };
  const statuses = pickEnumList(params.estado, PAYMENT_STATUSES as readonly string[]);
  const over = Number(one(params.atraso));
  const page = Number(one(params.pagina));
  return {
    pill: (PAYMENT_PILLS as readonly string[]).includes(pill ?? "") ? (pill as PaymentPill) : null,
    status: statuses,
    methods: csvListParam(params.metodo).filter((m) => METHOD_KEY.test(m)),
    dueFrom: date("vence_desde"),
    dueTo: date("vence_hasta"),
    paidFrom: date("cobro_desde"),
    paidTo: date("cobro_hasta"),
    vendedorIds: ids(params.vendedor),
    productIds: ids(params.producto),
    variantIds: ids(params.variante),
    label: normalizeCategory(one(params.etiqueta)),
    groupBy: one(params.agrupar) === GROUP_BY_LABEL ? GROUP_BY_LABEL : null,
    delayOver: Number.isInteger(over) && over >= 0 && one(params.atraso) !== null ? over : null,
    q: one(params.q),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export function paymentsFiltersToParams(f: PaymentsFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.pill) p.set("pastilla", f.pill);
  const list = (key: string, values: readonly string[]) => {
    const v = csvParamValue(values);
    if (v) p.set(key, v);
  };
  list("estado", f.status);
  list("metodo", f.methods);
  if (f.dueFrom) p.set("vence_desde", f.dueFrom);
  if (f.dueTo) p.set("vence_hasta", f.dueTo);
  if (f.paidFrom) p.set("cobro_desde", f.paidFrom);
  if (f.paidTo) p.set("cobro_hasta", f.paidTo);
  list("vendedor", f.vendedorIds);
  list("producto", f.productIds);
  list("variante", f.variantIds);
  if (f.label) p.set("etiqueta", f.label);
  if (f.groupBy) p.set("agrupar", f.groupBy);
  if (f.delayOver !== null) p.set("atraso", String(f.delayOver));
  if (f.q) p.set("q", f.q);
  if (f.page > 1) p.set("pagina", String(f.page));
  return p;
}

export function countActivePaymentFilters(f: PaymentsFilters): number {
  return [
    f.status.length > 0, f.methods.length > 0, f.dueFrom, f.dueTo, f.paidFrom, f.paidTo,
    f.vendedorIds.length > 0, f.productIds.length > 0, f.variantIds.length > 0, f.label, f.delayOver !== null,
  ].filter(Boolean).length;
}

export interface QueryFilter {
  column: string;
  op: "eq" | "neq" | "in" | "gte" | "lte" | "gt";
  value: string | number | string[];
}

/** «Esta semana» = hoy y los próximos 7 días, en la zona del workspace. */
export function weekRange(todayLocal: string): { from: string; to: string } {
  return { from: todayLocal, to: addDays(todayLocal, 7) };
}

/** El mes local de «hoy»: de su primer al último día. */
export function monthRange(todayLocal: string): { from: string; to: string } {
  const [y, m] = todayLocal.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, "0");
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(last).padStart(2, "0")}` };
}

/** Los filtros de columna de `payments` que arman la consulta. La pastilla manda sobre el estado. */
export function paymentsQueryFilters(f: PaymentsFilters, todayLocal: string): QueryFilter[] {
  const out: QueryFilter[] = [];
  if (f.pill === "esta_semana") {
    const w = weekRange(todayLocal);
    out.push({ column: "status", op: "eq", value: "scheduled" }, { column: "due_date", op: "gte", value: w.from }, { column: "due_date", op: "lte", value: w.to });
  } else if (f.pill === "morosos") {
    out.push({ column: "status", op: "eq", value: "overdue" });
  } else if (f.pill === "cobrados_mes") {
    const m = monthRange(todayLocal);
    out.push({ column: "status", op: "eq", value: "paid" }, { column: "type", op: "neq", value: "refund" }, { column: "paid_on", op: "gte", value: m.from }, { column: "paid_on", op: "lte", value: m.to });
  } else if (f.pill === "incobrables") {
    out.push({ column: "status", op: "eq", value: "uncollectible" });
  } else if (f.status.length) {
    out.push({ column: "status", op: "in", value: [...f.status] });
  }
  if (f.methods.length) out.push({ column: "payment_method", op: "in", value: [...f.methods] });
  if (f.dueFrom) out.push({ column: "due_date", op: "gte", value: f.dueFrom });
  if (f.dueTo) out.push({ column: "due_date", op: "lte", value: f.dueTo });
  if (f.paidFrom) out.push({ column: "paid_on", op: "gte", value: f.paidFrom });
  if (f.paidTo) out.push({ column: "paid_on", op: "lte", value: f.paidTo });
  if (f.delayOver !== null) out.push({ column: "delay_days", op: "gt", value: f.delayOver });
  return out;
}

export interface PaymentListInput {
  id: string;
  sale_id: string;
  type: string;
  status: string;
  amount: unknown;
  due_date: string | null;
  paid_on: string | null;
  delay_days: number | null;
  payment_method: string | null;
  provider_fee_amount: unknown;
}

export interface PaymentListRow {
  id: string;
  saleId: string;
  typeLabel: string;
  status: string;
  statusLabel: string;
  amount: number;
  dueDate: string | null;
  paidOn: string | null;
  delay: DelayChip;
  /** Método, vendedor, producto y variante (8/12/2026): varios a la vez, «cualquiera de estos». */
  methods: string[];
  /** Comisión del procesador y neto: solo de los cobrados que tienen comisión guardada (null = «—»). */
  fee: number | null;
  net: number | null;
  canAct: { markPaid: boolean; reschedule: boolean };
  /** Lo que ofrece el Estado de la tabla (cada opción abre su diálogo). Vacío = el estado se ve, no se cambia. */
  statusMenu: PaymentStatusMenuOption[];
}

export function paymentListRow(p: PaymentListInput, canManage: boolean, catalog?: readonly PaymentMethodDef[] | null): PaymentListRow {
  const open = p.status === "scheduled" || p.status === "overdue";
  const hasFee = p.status === "paid" && p.provider_fee_amount !== null && p.provider_fee_amount !== undefined;
  const feeCents = hasFee ? toCents(p.provider_fee_amount) : 0;
  return {
    id: p.id,
    saleId: p.sale_id,
    typeLabel: paymentTypeLabel(p.type),
    status: p.status,
    statusLabel: paymentStatusLabel(p.status),
    amount: fromCents(toCents(p.amount)),
    dueDate: p.due_date,
    paidOn: p.paid_on,
    delay: p.status === "paid" ? delayChip(p.delay_days) : { label: "—", tone: "none" },
    method: p.payment_method ? paymentMethodName(p.payment_method, catalog) : null,
    fee: hasFee ? fromCents(feeCents) : null,
    net: hasFee ? fromCents(toCents(p.amount) - feeCents) : null,
    canAct: { markPaid: canManage && open && p.type !== "refund", reschedule: canManage && open && p.type !== "refund" },
    statusMenu: paymentStatusMenu({ status: p.status, isRefund: p.type === "refund" }, canManage),
  };
}

export interface PaymentsTotals {
  count: number;
  /** Suma de los montos de las filas (los reembolsos restan). */
  amount: number;
  /** De los cobrados: bruto, comisión y neto. */
  paid: { count: number; gross: number; fee: number; net: number };
  /** Lo que falta cobrar, BRUTO: lo programado (todavía no venció) y lo moroso (venció sin cobrar). */
  scheduled: number;
  overdue: number;
}

/** Los totales del filtro, en céntimos: coinciden con la suma de las filas. */
export function paymentsTotals(rows: ReadonlyArray<Pick<PaymentListInput, "status" | "amount" | "provider_fee_amount">>): PaymentsTotals {
  let amount = 0, gross = 0, fee = 0, paidCount = 0, scheduled = 0, overdue = 0;
  for (const r of rows) {
    const cents = toCents(r.amount);
    amount += cents;
    if (r.status === "scheduled") scheduled += cents;
    if (r.status === "overdue") overdue += cents;
    if (r.status === "paid") {
      paidCount++;
      gross += cents;
      fee += toCents(r.provider_fee_amount);
    }
  }
  return { count: rows.length, amount: fromCents(amount), paid: { count: paidCount, gross: fromCents(gross), fee: fromCents(fee), net: fromCents(gross - fee) }, scheduled: fromCents(scheduled), overdue: fromCents(overdue) };
}
