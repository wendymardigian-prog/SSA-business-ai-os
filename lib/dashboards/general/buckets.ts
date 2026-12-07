/**
 * Dashboard General: los cubos de tiempo (día, semana, mes) sobre fechas
 * civiles `AAAA-MM-DD`, ya en la zona de quien mira.
 *
 * Todo trabaja con texto de fecha y no con instantes: la reunión, la venta y
 * el pago llegan convertidos a su día una sola vez (en el cargador) y desde
 * ahí comparar es comparar texto. Puro: lo usan el servidor y el navegador.
 */

export type Grain = "day" | "week" | "month";

export const GRAINS: ReadonlyArray<{ value: Grain; label: string; unit: string }> = [
  { value: "day", label: "Día", unit: "día" },
  { value: "week", label: "Semana", unit: "semana" },
  { value: "month", label: "Mes", unit: "mes" },
];

export function isGrain(value: unknown): value is Grain {
  return value === "day" || value === "week" || value === "month";
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function parts(day: string): { y: number; m: number; d: number } {
  const [y, m, d] = day.split("-").map(Number);
  return { y, m, d };
}

function fmt(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(day: string, delta: number): string {
  const { y, m, d } = parts(day);
  return fmt(new Date(Date.UTC(y, m - 1, d + delta)));
}

export function addMonths(day: string, delta: number): string {
  const { y, m } = parts(day);
  return fmt(new Date(Date.UTC(y, m - 1 + delta, 1)));
}

/** El lunes de la semana de ese día. */
export function weekStart(day: string): string {
  const { y, m, d } = parts(day);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return addDays(day, wd === 0 ? -6 : 1 - wd);
}

export function monthStart(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

export function monthEnd(day: string): string {
  return addDays(addMonths(day, 1), -1);
}

/** El cubo al que pertenece un día. */
export function bucketOf(day: string, grain: Grain): string {
  if (grain === "day") return day;
  if (grain === "week") return weekStart(day);
  return monthStart(day);
}

/** El último día de un cubo. */
export function bucketEnd(bucket: string, grain: Grain): string {
  if (grain === "day") return bucket;
  if (grain === "week") return addDays(bucket, 6);
  return monthEnd(bucket);
}

/** Días entre dos fechas (b − a). */
export function daysBetween(a: string, b: string): number {
  const pa = parts(a);
  const pb = parts(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86_400_000);
}

/** Lo que se dibuja por día como máximo: más de tres meses de barras no se leen. */
export const MAX_DAY_BUCKETS = 92;

/**
 * La ventana de cada gráfico, como en el diseño: por día, el período (hasta 92
 * días); por semana, las últimas 13; por mes, los últimos 6. Siempre termina en
 * el último día del período.
 */
export function windowFor(grain: Grain, fromDay: string | null, toDay: string): { start: string; end: string; capped: boolean } {
  if (grain === "day") {
    const floor = addDays(toDay, -(MAX_DAY_BUCKETS - 1));
    if (!fromDay || fromDay < floor) return { start: floor, end: toDay, capped: true };
    return { start: fromDay, end: toDay, capped: false };
  }
  if (grain === "week") return { start: addDays(weekStart(toDay), -7 * 12), end: toDay, capped: false };
  return { start: addMonths(monthStart(toDay), -5), end: toDay, capped: false };
}

/** Los cubos de una ventana, en orden. */
export function bucketsBetween(start: string, end: string, grain: Grain): string[] {
  if (start > end) return [];
  const out: string[] = [];
  let cur = bucketOf(start, grain);
  for (let i = 0; i < 400 && cur <= end; i++) {
    out.push(cur);
    cur = grain === "day" ? addDays(cur, 1) : grain === "week" ? addDays(cur, 7) : addMonths(cur, 1);
  }
  return out;
}

/** La etiqueta corta del eje: «3 sep» o «sep». */
export function bucketLabel(bucket: string, grain: Grain): string {
  const { m, d } = parts(bucket);
  return grain === "month" ? MONTHS[m - 1] : `${d} ${MONTHS[m - 1]}`;
}

/** El título del tooltip: «3 sep 2026», «Semana del 1 sep», «sep 2026», con «(parcial)» si no está entero. */
export function bucketTitle(bucket: string, grain: Grain, window: { start: string; end: string }): string {
  const { y, m, d } = parts(bucket);
  const base = grain === "month" ? `${MONTHS[m - 1]} ${y}` : grain === "week" ? `Semana del ${d} ${MONTHS[m - 1]}` : `${d} ${MONTHS[m - 1]} ${y}`;
  return isPartial(bucket, grain, window) ? `${base} (parcial)` : base;
}

/** Un cubo que la ventana corta por alguno de sus dos lados. */
export function isPartial(bucket: string, grain: Grain, window: { start: string; end: string }): boolean {
  if (grain === "day") return false;
  return bucket < window.start || bucketEnd(bucket, grain) > window.end;
}

/** «1 al 23 sep», «28 ago al 3 sep», «1 sep 2025 al 3 ene 2026». */
export function rangeLabel(from: string, to: string): string {
  const a = parts(from);
  const b = parts(to);
  if (from === to) return `${a.d} ${MONTHS[a.m - 1]}`;
  if (a.y !== b.y) return `${a.d} ${MONTHS[a.m - 1]} ${a.y} al ${b.d} ${MONTHS[b.m - 1]} ${b.y}`;
  if (a.m === b.m) return `${a.d} al ${b.d} ${MONTHS[b.m - 1]}`;
  return `${a.d} ${MONTHS[a.m - 1]} al ${b.d} ${MONTHS[b.m - 1]}`;
}
