import { z } from "zod";
import { isValidTimeZone } from "@/lib/timezone";
import type { TableInfo } from "./schema";

/**
 * La consulta guiada del MCP (`consultar`, docs/mcp.md): tabla, columnas, filtros, orden, agrupar y métricas. Pura
 * (salvo `runQuery`, que recibe el cliente): se valida TODO contra las columnas reales antes de armar nada, así un
 * nombre raro nunca llega al `select`. Corre con la sesión de la persona: la RLS decide qué filas ve.
 */

export const QUERY_MAX_LIMIT = 1000;
export const QUERY_MAX_SCAN = 50_000;

const ident = z.string().regex(/^[a-z_][a-z0-9_]*$/i, "Nombre de columna no válido");
const scalar = z.union([z.string(), z.number(), z.boolean(), z.null()]);

export const FILTER_OPS = ["eq", "neq", "gt", "gte", "lt", "lte", "ilike", "in", "is", "contains"] as const;
export const METRIC_OPS = ["count", "sum", "avg", "min", "max", "count_distinct"] as const;
export const DATE_UNITS = ["hora", "dia", "semana", "mes"] as const;
export type DateUnit = (typeof DATE_UNITS)[number];

/** Los formatos de fecha del OpenAPI de PostgREST. */
const ZONED_FORMATS = new Set(["timestamp with time zone"]);
const WALL_CLOCK_FORMATS = new Set(["timestamp without time zone", "date"]);

export const queryInputShape = {
  tabla: z.string().min(1).max(120).describe("La tabla: «contacts» o «app_servicio.services». Mirá listar_tablas."),
  columnas: z.array(ident).min(1).max(60).optional().describe("Las columnas a traer. Sin agrupar, obligatorio."),
  filtros: z
    .array(z.object({ columna: ident, op: z.enum(FILTER_OPS), valor: z.union([scalar, z.array(scalar)]) }))
    .max(30)
    .optional()
    .describe("eq, neq, gt, gte, lt, lte, ilike (con %), in (lista), is (null/true/false), contains (lista o JSON)."),
  orden: z.array(z.object({ columna: ident, desc: z.boolean().optional() })).max(5).optional(),
  limite: z.number().int().min(1).max(QUERY_MAX_LIMIT).optional().describe("Filas a devolver (máx. 1000; por defecto 100)."),
  desde: z.number().int().min(0).optional().describe("Saltar las primeras N filas (para paginar)."),
  agrupar_por: z.array(ident).max(5).optional().describe("Agrupar por estas columnas (se cuentan hasta 50.000 filas)."),
  metricas: z
    .array(z.object({ op: z.enum(METRIC_OPS), columna: ident.optional() }))
    .max(10)
    .optional()
    .describe("count (sin columna = filas), sum, avg, min, max, count_distinct."),
  agrupar_por_fecha: z
    .object({
      columna: ident,
      por: z.enum(DATE_UNITS),
      zona: z.string().max(64).optional().describe("Zona IANA (ej. America/Bogota). Sin zona, la del negocio."),
    })
    .optional()
    .describe(
      "Agrupar por hora, día, semana (de lunes a domingo, «2026-W49») o mes de una columna de fecha, cortando los días en la zona del negocio. Se combina con agrupar_por y metricas. Ej.: agendas por día de creación → tabla bookings, agrupar_por_fecha {columna: created_at, por: dia}.",
    ),
  todos_los_negocios: z.boolean().optional().describe("Por defecto se filtra por el negocio activo si la tabla tiene workspace_id."),
};

const querySchema = z.object(queryInputShape);
export type QueryInput = z.infer<typeof querySchema>;

export type DateBucket = {
  column: string;
  unit: DateUnit;
  timeZone: string;
  /** Fecha civil o fecha y hora sin zona: se corta el texto tal cual, sin convertir. */
  wallClock: boolean;
  /** El nombre de la columna en el resultado: «dia_created_at». */
  key: string;
};

export type QueryPlan = {
  table: TableInfo;
  select: string[];
  filters: NonNullable<QueryInput["filtros"]>;
  order: NonNullable<QueryInput["orden"]>;
  limit: number;
  offset: number;
  groupBy: string[];
  metrics: NonNullable<QueryInput["metricas"]>;
  dateBucket: DateBucket | null;
  workspaceFilter: boolean;
};

/**
 * Valida contra las columnas reales y arma el plan. Puro. `businessTimeZone` es la zona del negocio: con ella se cortan
 * los días de `agrupar_por_fecha` si no se pide otra.
 */
export function planQuery(input: QueryInput, table: TableInfo, businessTimeZone = "UTC"): { ok: true; plan: QueryPlan } | { ok: false; error: string } {
  const cols = new Set(table.columns.map((c) => c.name));
  const unknown = (names: (string | undefined)[]) => names.filter((n): n is string => !!n && !cols.has(n));
  const groupBy = input.agrupar_por ?? [];
  const metrics = input.metricas ?? [];
  let dateBucket: DateBucket | null = null;
  if (input.agrupar_por_fecha) {
    const { columna, por, zona } = input.agrupar_por_fecha;
    const col = table.columns.find((c) => c.name === columna);
    if (!col) return { ok: false, error: `La tabla ${table.ref} no tiene: ${columna}. Mirá describir_tabla.` };
    const format = col.format ?? "";
    if (!ZONED_FORMATS.has(format) && !WALL_CLOCK_FORMATS.has(format)) {
      return { ok: false, error: `${columna} no es una fecha: agrupar_por_fecha necesita una columna de fecha (mirá describir_tabla).` };
    }
    if (por === "hora" && format === "date") return { ok: false, error: `${columna} es un día sin hora: agrupá por dia, semana o mes.` };
    if (zona && !isValidTimeZone(zona)) return { ok: false, error: `La zona «${zona}» no existe. Usá una IANA, por ejemplo America/Bogota.` };
    const timeZone = zona ?? (isValidTimeZone(businessTimeZone) ? businessTimeZone : "UTC");
    dateBucket = { column: columna, unit: por, timeZone, wallClock: WALL_CLOCK_FORMATS.has(format), key: `${por}_${columna}` };
  }
  const grouped = groupBy.length > 0 || metrics.length > 0 || dateBucket !== null;
  const select = grouped
    ? [...new Set([...groupBy, ...(dateBucket ? [dateBucket.column] : []), ...metrics.map((m) => m.columna).filter((c): c is string => !!c)])]
    : (input.columnas ?? []);
  if (!grouped && select.length === 0) return { ok: false, error: "Decí qué columnas querés (columnas), o agrupa con agrupar_por / metricas." };
  const bad = unknown([...select, ...(input.filtros ?? []).map((f) => f.columna), ...(input.orden ?? []).map((o) => o.columna)]);
  if (bad.length > 0) return { ok: false, error: `La tabla ${table.ref} no tiene: ${[...new Set(bad)].join(", ")}. Mirá describir_tabla.` };
  for (const m of metrics) if (m.op !== "count" && !m.columna) return { ok: false, error: `La métrica ${m.op} necesita una columna.` };
  for (const f of input.filtros ?? []) {
    if (f.op === "in" && !Array.isArray(f.valor)) return { ok: false, error: `El filtro «in» de ${f.columna} necesita una lista.` };
    if (f.op === "is" && !(f.valor === null || f.valor === true || f.valor === false)) return { ok: false, error: `El filtro «is» de ${f.columna} es null, true o false.` };
  }
  return {
    ok: true,
    plan: {
      table,
      select: select.length > 0 ? select : [table.columns[0]?.name ?? "id"],
      filters: input.filtros ?? [],
      order: input.orden ?? [],
      limit: input.limite ?? 100,
      offset: input.desde ?? 0,
      groupBy,
      metrics,
      dateBucket,
      workspaceFilter: !input.todos_los_negocios && cols.has("workspace_id"),
    },
  };
}

type Row = Record<string, unknown>;

function num(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** La semana ISO (de lunes a domingo) de un día civil: «2026-W49». La semana del 1/1 puede ser del año anterior. */
function isoWeek(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month - 1, day));
  const weekday = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${pad(week)}`;
}

/**
 * La clave de grupo de una fecha: «2026-12-08 14:00», «2026-12-08», «2026-W50» o «2026-12». Una fecha con zona se pasa
 * a la zona pedida; una fecha civil o sin zona se corta tal cual. Lo que no es una fecha da null. Pura.
 */
export function dateBucketKey(value: unknown, unit: DateUnit, timeZone: string, wallClock = false): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  let parts: { year: number; month: number; day: number; hour: number };
  if (wallClock) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}))?/.exec(value);
    if (!m) return null;
    parts = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]), hour: Number(m[4] ?? 0) };
  } else {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    const fmt = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
    const get = (type: string) => Number(fmt.formatToParts(date).find((p) => p.type === type)?.value ?? "0");
    parts = { year: get("year"), month: get("month"), day: get("day"), hour: get("hour") };
  }
  const day = `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
  switch (unit) {
    case "hora":
      return `${day} ${pad(parts.hour)}:00`;
    case "dia":
      return day;
    case "semana":
      return isoWeek(parts.year, parts.month, parts.day);
    case "mes":
      return `${parts.year}-${pad(parts.month)}`;
  }
}

/** Agrupa y calcula en memoria. Puro. Con `dateBucket`, agrupa además por el día (o la hora, semana, mes) y ordena por fecha. */
export function aggregate(rows: readonly Row[], groupBy: readonly string[], metrics: NonNullable<QueryInput["metricas"]>, dateBucket: DateBucket | null = null): Row[] {
  const ms = metrics.length > 0 ? metrics : [{ op: "count" as const }];
  const groups = new Map<string, { key: Row; rows: Row[] }>();
  for (const r of rows) {
    const key: Row = Object.fromEntries(groupBy.map((g) => [g, r[g] ?? null]));
    if (dateBucket) key[dateBucket.key] = dateBucketKey(r[dateBucket.column], dateBucket.unit, dateBucket.timeZone, dateBucket.wallClock);
    const k = JSON.stringify(Object.values(key));
    const bucket = groups.get(k) ?? { key, rows: [] };
    bucket.rows.push(r);
    groups.set(k, bucket);
  }
  if (groups.size === 0 && groupBy.length === 0 && !dateBucket) groups.set("[]", { key: {}, rows: [] });
  const out: Row[] = [];
  for (const { key, rows: rs } of groups.values()) {
    const row: Row = { ...key };
    for (const m of ms) {
      const name = m.columna ? `${m.op}_${m.columna}` : m.op;
      const values = m.columna ? rs.map((r) => r[m.columna!]) : [];
      const nums = values.map(num).filter((n): n is number => n !== null);
      switch (m.op) {
        case "count":
          row[name] = m.columna ? values.filter((v) => v !== null && v !== undefined).length : rs.length;
          break;
        case "count_distinct":
          row[name] = new Set(values.filter((v) => v !== null && v !== undefined).map((v) => JSON.stringify(v))).size;
          break;
        case "sum":
          row[name] = nums.length ? nums.reduce((a, b) => a + b, 0) : null;
          break;
        case "avg":
          row[name] = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
          break;
        case "min":
        case "max": {
          const comparable = values.filter((v) => v !== null && v !== undefined) as (string | number)[];
          if (comparable.length === 0) row[name] = null;
          else row[name] = comparable.reduce((a, b) => ((m.op === "min" ? b < a : b > a) ? b : a));
          break;
        }
      }
    }
    out.push(row);
  }
  if (dateBucket) {
    const k = dateBucket.key;
    return out.sort((a, b) => {
      const x = a[k] as string | null;
      const y = b[k] as string | null;
      if (x === y) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      return x < y ? -1 : 1;
    });
  }
  const firstMetric = ms[0].columna ? `${ms[0].op}_${ms[0].columna}` : ms[0].op;
  return out.sort((a, b) => (num(b[firstMetric]) ?? -Infinity) - (num(a[firstMetric]) ?? -Infinity));
}

/** El constructor de supabase-js cambia de tipo por esquema y tabla. */
type Builder = any;

function applyFilters(q: Builder, plan: QueryPlan, workspaceId: string): Builder {
  let out = q;
  if (plan.workspaceFilter) out = out.eq("workspace_id", workspaceId);
  for (const f of plan.filters) {
    switch (f.op) {
      case "in":
        out = out.in(f.columna, f.valor as unknown[]);
        break;
      case "is":
        out = out.is(f.columna, f.valor as null | boolean);
        break;
      case "contains":
        out = out.contains(f.columna, f.valor as unknown);
        break;
      default:
        out = out[f.op](f.columna, f.valor);
    }
  }
  return out;
}

export async function runQuery(session: Builder, plan: QueryPlan, workspaceId: string): Promise<{ ok: true; rows: Row[]; truncated: boolean; scanned?: number } | { ok: false; error: string }> {
  // Un constructor nuevo por pedido: el de supabase-js guarda la URL y los filtros se acumularían entre páginas.
  const from = () => (plan.table.schema === "public" ? session : session.schema(plan.table.schema)).from(plan.table.name);
  const grouped = plan.groupBy.length > 0 || plan.metrics.length > 0 || plan.dateBucket !== null;
  if (!grouped) {
    let q = applyFilters(from().select(plan.select.join(",")), plan, workspaceId);
    for (const o of plan.order) q = q.order(o.columna, { ascending: !o.desc, nullsFirst: false });
    const { data, error } = await q.range(plan.offset, plan.offset + plan.limit - 1);
    if (error) return { ok: false, error: `La base respondió: ${error.message}` };
    return { ok: true, rows: (data ?? []) as Row[], truncated: (data ?? []).length === plan.limit };
  }
  const rows: Row[] = [];
  const page = 1000;
  for (let offset = 0; offset < QUERY_MAX_SCAN; offset += page) {
    const { data, error } = await applyFilters(from().select(plan.select.join(",")), plan, workspaceId).range(offset, offset + page - 1);
    if (error) return { ok: false, error: `La base respondió: ${error.message}` };
    rows.push(...((data ?? []) as Row[]));
    if ((data ?? []).length < page) {
      return { ok: true, rows: aggregate(rows, plan.groupBy, plan.metrics, plan.dateBucket), truncated: false, scanned: rows.length };
    }
  }
  return { ok: true, rows: aggregate(rows, plan.groupBy, plan.metrics, plan.dateBucket), truncated: true, scanned: rows.length };
}
