/**
 * Dashboard General: las series de los gráficos (comparador y tendencias).
 *
 * Corre en el navegador sobre lo que ya trajo la página: cambiar de día a
 * semana, la métrica o la segmentación no vuelve a pedir nada. Puro.
 */

import { NO_SOURCE, isAttendedBooking, isClose, isConfirmedBooking, ratio } from "./definitions";
import { bucketLabel, bucketOf, bucketTitle, bucketsBetween, isPartial, windowFor, type Grain } from "./buckets";
import type { ChartFacts as GeneralFacts } from "./types";
import { money, num, pct } from "./format";

export interface BucketRow {
  key: string;
  label: string;
  title: string;
  partial: boolean;
  /** Contactos nuevos (null = no se pudieron contar). */
  ct: number | null;
  /** Personas con reunión, confirmadas, asistidas y canceladas en triaje. */
  ag: number;
  cf: number;
  as: number;
  tr: number;
  /** Asistidas que ya compraron. */
  pc: number;
  /** Confirmadas que ya compraron / agendadas que ya compraron. */
  pcConf: number;
  pcAg: number;
  /** Cierres, revenue y cash del cubo. */
  ci: number;
  revCents: number;
  cashCents: number;
}

export interface SeriesWindow {
  grain: Grain;
  start: string;
  end: string;
  capped: boolean;
  rows: BucketRow[];
}

const TRIAGE = new Set(["cancelled_not_qualified", "cancelled_no_response"]);

/** Las filas de cada cubo de la ventana de esa granularidad. */
export function bucketRows(facts: GeneralFacts, grain: Grain, fromDay: string | null, toDay: string): SeriesWindow {
  const win = windowFor(grain, fromDay, toDay);
  const keys = bucketsBetween(win.start, win.end, grain);
  const inWin = (day: string | null) => day !== null && day >= win.start && day <= win.end;

  // La ÚLTIMA compra de cada contacto: compró «después» si tiene alguna desde el inicio del cubo.
  const lastBuy = new Map<string, string>();
  for (const s of facts.sales) {
    if (!s.contactId || !isClose(s.status)) continue;
    const prev = lastBuy.get(s.contactId);
    if (!prev || s.day > prev) lastBuy.set(s.contactId, s.day);
  }

  const rows = new Map<string, BucketRow>(
    keys.map((k) => [
      k,
      {
        key: k,
        label: bucketLabel(k, grain),
        title: bucketTitle(k, grain, win),
        partial: isPartial(k, grain, win),
        ct: facts.contactDaysFailed ? null : 0,
        ag: 0,
        cf: 0,
        as: 0,
        tr: 0,
        pc: 0,
        pcConf: 0,
        pcAg: 0,
        ci: 0,
        revCents: 0,
        cashCents: 0,
      },
    ]),
  );

  if (!facts.contactDaysFailed) {
    for (const c of facts.contactDays) {
      if (!inWin(c.day)) continue;
      const r = rows.get(bucketOf(c.day, grain));
      if (r) r.ct = (r.ct ?? 0) + c.count;
    }
  }

  // Personas por cubo: una persona con dos reuniones en el mismo cubo cuenta una vez.
  const people = new Map<string, Map<string, { conf: boolean; att: boolean; triage: boolean; firstDay: string }>>();
  for (const b of facts.bookings) {
    if (!b.contactId || !inWin(b.day)) continue;
    const key = bucketOf(b.day, grain);
    const map = people.get(key) ?? new Map();
    const cur = map.get(b.contactId) ?? { conf: false, att: false, triage: false, firstDay: b.day };
    cur.conf ||= isConfirmedBooking(b.status);
    cur.att ||= isAttendedBooking(b.statusGroup);
    cur.triage ||= TRIAGE.has(b.status);
    if (b.day < cur.firstDay) cur.firstDay = b.day;
    map.set(b.contactId, cur);
    people.set(key, map);
  }
  for (const [key, map] of people) {
    const r = rows.get(key);
    if (!r) continue;
    for (const [contactId, p] of map) {
      const last = lastBuy.get(contactId);
      const bought = last !== undefined && last >= key;
      r.ag++;
      if (p.conf) r.cf++;
      else if (p.triage) r.tr++;
      if (p.att) r.as++;
      if (bought) {
        r.pcAg++;
        if (p.conf) r.pcConf++;
        if (p.att) r.pc++;
      }
    }
  }

  for (const s of facts.sales) {
    if (!isClose(s.status) || !inWin(s.day)) continue;
    const r = rows.get(bucketOf(s.day, grain));
    if (!r) continue;
    r.ci++;
    r.revCents += s.amountCents;
  }
  for (const p of facts.payments) {
    if (p.status !== "paid" || !inWin(p.paidOn)) continue;
    const r = rows.get(bucketOf(p.paidOn as string, grain));
    if (r) r.cashCents += p.amountCents;
  }

  return { grain, start: win.start, end: win.end, capped: win.capped, rows: keys.map((k) => rows.get(k) as BucketRow) };
}

// ── El comparador ───────────────────────────────────────────────────────────

export type MetricUnit = "n" | "p" | "u";

export interface MetricValue {
  /** null = no hay base para calcularlo. Plata en dólares. */
  value: number | null;
  /** La cuenta, para el tooltip. */
  calc: string;
}

export interface ComparatorMetric {
  key: string;
  label: string;
  unit: MetricUnit;
  of: (r: BucketRow) => MetricValue;
}

const n = (v: number) => num(v);
const usd = (cents: number) => money(cents);
const rate = (num: number, den: number, a: string, b: string): MetricValue => ({ value: ratio(num, den), calc: `${a} ${n(num)} ÷ ${b} ${n(den)}` });

export const COMPARATOR_METRICS: ComparatorMetric[] = [
  { key: "contactos", label: "Contactos creados", unit: "n", of: (r) => ({ value: r.ct, calc: "Contactos creados en el período" }) },
  { key: "agendas", label: "Agendas (personas)", unit: "n", of: (r) => ({ value: r.ag, calc: "Personas con al menos una reunión de ventas" }) },
  { key: "confirmadas", label: "Confirmadas (personas)", unit: "n", of: (r) => ({ value: r.cf, calc: `Agendas ${n(r.ag)} − sin confirmar ${n(r.ag - r.cf)}` }) },
  { key: "asistidas", label: "Asistidas (personas)", unit: "n", of: (r) => ({ value: r.as, calc: "Personas con resultado cargado en su reunión" }) },
  { key: "cierres", label: "Cierres totales", unit: "n", of: (r) => ({ value: r.ci, calc: "Ventas cerradas en el período, de cualquier origen" }) },
  { key: "c2a", label: "Conv. contacto → agenda", unit: "p", of: (r) => (r.ct === null ? { value: null, calc: "No se pudieron contar los contactos" } : rate(r.ag, r.ct, "Agendas", "Contactos")) },
  { key: "a2c", label: "Conv. agenda → confirmada", unit: "p", of: (r) => rate(r.cf, r.ag, "Confirmadas", "Agendas") },
  { key: "triaje", label: "% Cancelación en triaje", unit: "p", of: (r) => rate(r.tr, r.ag, "Canceladas en triaje", "Agendas") },
  { key: "a2as", label: "Conv. agenda → asistida", unit: "p", of: (r) => rate(r.as, r.ag, "Asistidas", "Agendas") },
  { key: "show", label: "Show rate (confirmada → asistida)", unit: "p", of: (r) => rate(r.as, r.cf, "Asistidas", "Confirmadas") },
  { key: "closeA", label: "Closing rate sobre asistidas", unit: "p", of: (r) => rate(r.pc, r.as, "Compraron", "Asistidas") },
  { key: "closeC", label: "Closing rate sobre confirmadas", unit: "p", of: (r) => rate(r.pcConf, r.cf, "Compraron", "Confirmadas") },
  { key: "closeG", label: "Closing rate sobre agendas", unit: "p", of: (r) => rate(r.pcAg, r.ag, "Compraron", "Agendas") },
  { key: "cash", label: "Facturación total (cash)", unit: "u", of: (r) => ({ value: r.cashCents / 100, calc: "Pagos cobrados en el período" }) },
  { key: "revenue", label: "Revenue generado", unit: "u", of: (r) => ({ value: r.revCents / 100, calc: "Valor de las ventas cerradas en el período" }) },
  {
    key: "ticket",
    label: "Ticket promedio",
    unit: "u",
    of: (r) => ({ value: r.ci > 0 ? r.revCents / 100 / r.ci : null, calc: `Revenue ${usd(r.revCents)} ÷ Cierres ${n(r.ci)}` }),
  },
];

export function findMetric(key: string | null | undefined): ComparatorMetric {
  return COMPARATOR_METRICS.find((m) => m.key === key) ?? COMPARATOR_METRICS[1];
}

/** Un tope «redondo» para el eje: 1, 2, 2,5, 5 × 10ⁿ. Los porcentajes no pasan de 100 %. */
export function niceMax(max: number, unit: MetricUnit): number {
  if (!(max > 0)) return unit === "p" ? 1 : 10;
  const p = Math.pow(10, Math.floor(Math.log10(max)));
  const r = max / p;
  const s = r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10;
  const x = s * p;
  return unit === "p" ? Math.min(x, 1) : x;
}

export function formatMetric(unit: MetricUnit, value: number | null): string {
  if (value === null) return "—";
  if (unit === "p") return pct(value);
  if (unit === "u") return money(value * 100);
  return n(value);
}

// ── Las tendencias ──────────────────────────────────────────────────────────

export type TrendKind = "contactos" | "citas" | "ventas" | "facturacion";

export const TREND_SEGMENTS: Record<TrendKind, ReadonlyArray<{ value: string; label: string }>> = {
  contactos: [
    { value: "none", label: "Sin segmentar" },
    { value: "fuente", label: "Fuente / canal" },
  ],
  citas: [
    { value: "estado", label: "Estado del closer" },
    { value: "closer", label: "Closer" },
    { value: "fuente", label: "Fuente / canal" },
  ],
  ventas: [
    { value: "prod", label: "Producto" },
    { value: "none", label: "Sin segmentar" },
    { value: "closer", label: "Closer" },
    { value: "fin", label: "Tipo de financiamiento" },
  ],
  facturacion: [
    { value: "none", label: "Sin segmentar" },
    { value: "fuente", label: "Fuente / canal" },
    { value: "closer", label: "Closer" },
    { value: "metodo", label: "Método de pago" },
    { value: "fin", label: "Tipo de financiamiento" },
  ],
};

export const CITAS_FILTERS = [
  { value: "todas", label: "Todas las citas" },
  { value: "confirmadas", label: "Solo confirmadas" },
  { value: "asistidas", label: "Solo asistidas" },
] as const;

/** La paleta categórica validada del sistema (globals.css), en orden. */
export const SERIES_COLORS = ["var(--src-agent)", "var(--src-flow)", "var(--src-sequence)", "var(--src-classifier)", "var(--src-copywriter)", "var(--src-ads)", "var(--src-transcription)"];
export const OTHER_COLOR = "var(--src-otros)";
/** Más de siete series en un mismo gráfico no se leen: el resto va a «Otros». */
export const MAX_SERIES = 7;

export interface TrendSeries {
  key: string;
  label: string;
  color: string;
  values: number[];
}

export interface TrendData {
  window: SeriesWindow;
  series: TrendSeries[];
  money: boolean;
}

export interface TrendLabels {
  status: (status: string) => string;
  member: (id: string | null) => string;
  method: (key: string | null) => string;
  financing: (key: string | null) => string;
}

/** Una tendencia: el valor de cada cubo, partido en series por la segmentación elegida. */
export function trendData(
  facts: GeneralFacts,
  kind: TrendKind,
  segment: string,
  grain: Grain,
  fromDay: string | null,
  toDay: string,
  labels: TrendLabels,
  citasFilter: string = "todas",
): TrendData {
  const window = bucketRows(facts, grain, fromDay, toDay);
  const index = new Map(window.rows.map((r, i) => [r.key, i]));
  const inWin = (day: string | null) => day !== null && day >= window.start && day <= window.end;
  const len = window.rows.length;
  const totals = new Map<string, { label: string; values: number[] }>();
  const add = (seg: string, day: string, amount: number) => {
    const i = index.get(bucketOf(day, grain));
    if (i === undefined) return;
    const cur = totals.get(seg) ?? { label: seg, values: new Array(len).fill(0) };
    cur.values[i] += amount;
    totals.set(seg, cur);
  };
  const source = (contactId: string | null) => (contactId ? facts.sourceOf[contactId] ?? NO_SOURCE : NO_SOURCE);
  const one = segment === "none";
  let money = false;

  if (kind === "contactos") {
    if (!facts.contactDaysFailed) for (const c of facts.contactDays) if (inWin(c.day)) add(one ? "Contactos" : c.source, c.day, c.count);
  } else if (kind === "citas") {
    for (const b of facts.bookings) {
      if (!inWin(b.day)) continue;
      if (citasFilter === "confirmadas" && !isConfirmedBooking(b.status)) continue;
      if (citasFilter === "asistidas" && !isAttendedBooking(b.statusGroup)) continue;
      const seg = segment === "closer" ? labels.member(b.hostId) : segment === "fuente" ? source(b.contactId) : labels.status(b.status);
      add(seg, b.day, 1);
    }
  } else if (kind === "ventas") {
    for (const s of facts.sales) {
      if (!isClose(s.status) || !inWin(s.day)) continue;
      const seg = one ? "Cierres" : segment === "closer" ? labels.member(s.vendedorId) : segment === "fin" ? labels.financing(s.financing) : s.product ?? "Sin producto";
      add(seg, s.day, 1);
    }
  } else {
    money = true;
    for (const p of facts.payments) {
      if (p.status !== "paid" || !inWin(p.paidOn)) continue;
      const seg = one
        ? "Facturación"
        : segment === "fuente"
          ? source(p.contactId)
          : segment === "closer"
            ? labels.member(p.vendedorId)
            : segment === "metodo"
              ? labels.method(p.method)
              : labels.financing(p.financing);
      add(seg, p.paidOn as string, p.amountCents / 100);
    }
  }

  const ordered = [...totals.entries()].sort((a, b) => sum(b[1].values) - sum(a[1].values));
  const kept = ordered.slice(0, ordered.length > MAX_SERIES ? MAX_SERIES - 1 : MAX_SERIES);
  const rest = ordered.slice(kept.length);
  const series: TrendSeries[] = kept.map(([key, v], i) => ({ key, label: v.label, color: one ? "var(--primary)" : SERIES_COLORS[i % SERIES_COLORS.length], values: v.values }));
  if (rest.length > 0) {
    const values = new Array(len).fill(0);
    for (const [, v] of rest) v.values.forEach((x, i) => (values[i] += x));
    series.push({ key: "__otros", label: "Otros", color: OTHER_COLOR, values });
  }
  return { window, series, money };
}

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}
