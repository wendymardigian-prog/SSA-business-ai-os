// @plantilla-quitar(servicios)
/**
 * Portal › un programa › Contenido en tarjetas, puro: los números que lleva cada módulo cerrado y cada clase. Los datos
 * salen de `app_servicio.program_item_stats` (00556) y de los comentarios sin contestar de `community_item_counts`.
 * Si la consulta falla, `parseItemStats` da null y la pantalla se ve sin números.
 */
import type { TreeNode } from "./tree";

export interface ItemCounts {
  /** Personas que marcaron la clase como vista. */
  viewed: number;
  /** Comentarios de la clase (posts y respuestas). */
  comments: number;
  /** Personas que entregaron la actividad o evaluación. */
  submissions: number;
  /** Entregas de una actividad esperando revisión. */
  pending: number;
}

export interface ItemStats {
  /** Personas con acceso al programa hoy. */
  students: number;
  byItem: Record<string, ItemCounts>;
}

const ZERO: ItemCounts = { viewed: 0, comments: 0, submissions: 0, pending: 0 };

function count(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Normaliza la respuesta de la base. Sin `students` (sin permiso o error) es null: la pantalla no muestra números. */
export function parseItemStats(raw: unknown): ItemStats | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { students?: unknown; by_item?: unknown };
  if (r.students === undefined || r.students === null) return null;
  const byItem: Record<string, ItemCounts> = {};
  if (r.by_item && typeof r.by_item === "object") {
    for (const [id, v] of Object.entries(r.by_item as Record<string, unknown>)) {
      const o = (v ?? {}) as Record<string, unknown>;
      byItem[id] = { viewed: count(o.viewed), comments: count(o.comments), submissions: count(o.submissions), pending: count(o.pending) };
    }
  }
  return { students: count(r.students), byItem };
}

export function countsOf(stats: ItemStats | null | undefined, id: string): ItemCounts {
  return stats?.byItem[id] ?? ZERO;
}

/** Una evaluación o una actividad (lo que se entrega); el resto (video, página, documento) es una clase. */
export function isActivityType(lessonType: string | null | undefined): boolean {
  return lessonType === "quiz" || lessonType === "activity";
}

export interface ModuleSummary {
  activeLessons: number;
  activeActivities: number;
  submodules: number;
  /** Clases, actividades y submódulos apagados adentro del módulo. */
  inactive: number;
  pending: number;
  newComments: number;
  /** Todo lo que cuelga del módulo (para «Sin clases todavía»). */
  total: number;
}

/** Los contadores de un módulo cerrado: recorre también sus submódulos. */
export function moduleSummary(node: TreeNode, stats: ItemStats | null | undefined, newComments: Record<string, number> = {}): ModuleSummary {
  const s: ModuleSummary = { activeLessons: 0, activeActivities: 0, submodules: 0, inactive: 0, pending: 0, newComments: 0, total: 0 };
  const walk = (n: TreeNode) => {
    for (const c of n.children) {
      s.total++;
      if (c.status === "inactive") s.inactive++;
      if (c.kind === "submodule") s.submodules++;
      if (c.kind === "lesson") {
        if (c.status === "active") {
          if (isActivityType(c.lesson_type)) s.activeActivities++;
          else s.activeLessons++;
        }
        s.pending += countsOf(stats, c.id).pending;
        s.newComments += Math.max(0, newComments[c.id] ?? 0);
      }
      walk(c);
    }
  };
  walk(node);
  return s;
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("es")} ${n === 1 ? one : many}`;

/** Los textos del encabezado de un módulo cerrado (sin los avisos naranjas, que van aparte). */
export function moduleCountLabels(s: ModuleSummary): string[] {
  if (s.total === 0) return ["Sin clases todavía"];
  const out = [plural(s.activeLessons, "clase activa", "clases activas"), plural(s.activeActivities, "actividad activa", "actividades activas")];
  if (s.submodules > 0) out.push(plural(s.submodules, "submódulo", "submódulos"));
  if (s.inactive > 0) out.push(plural(s.inactive, "apagada", "apagadas"));
  return out;
}

export interface LessonStatsView {
  /** Los textos grises («19 la vieron», «6 comentarios», «16 entregas», «Corrección automática»). */
  parts: string[];
  /** «3 por revisar» (actividad) o «2 nuevos» (comentarios sin contestar): el aviso naranja, si hay. */
  highlight: { kind: "pending" | "comments"; label: string } | null;
  /** Una actividad que todavía no hay entregas por revisar: «0 por revisar» en gris. */
  nonePending: boolean;
}

/** Los números de una fila (clase o actividad). Sin `stats` no hay números (la consulta falló o no hay permiso). */
export function lessonStatsView(
  row: { id: string; lesson_type: string | null; form_id?: string | null },
  stats: ItemStats | null | undefined,
  newComments: Record<string, number> = {},
): LessonStatsView {
  if (!stats) return { parts: [], highlight: null, nonePending: false };
  const c = countsOf(stats, row.id);
  if (isActivityType(row.lesson_type)) {
    if (row.form_id === null) return { parts: ["Sin formulario todavía"], highlight: null, nonePending: false };
    const parts = [plural(c.submissions, "entrega", "entregas")];
    if (row.lesson_type === "quiz") return { parts: [...parts, "Corrección automática"], highlight: null, nonePending: false };
    return { parts, highlight: c.pending > 0 ? { kind: "pending", label: `${c.pending.toLocaleString("es")} por revisar` } : null, nonePending: c.pending === 0 };
  }
  const fresh = Math.max(0, newComments[row.id] ?? 0);
  return {
    parts: [`${c.viewed.toLocaleString("es")} ${c.viewed === 1 ? "la vio" : "la vieron"}`, plural(c.comments, "comentario", "comentarios")],
    highlight: fresh > 0 ? { kind: "comments", label: plural(fresh, "nuevo", "nuevos") } : null,
    nonePending: false,
  };
}

/** «24 estudiantes con acceso al programa hoy». */
export function studentsLabel(stats: ItemStats | null | undefined): string | null {
  if (!stats) return null;
  return `${plural(stats.students, "estudiante", "estudiantes")} con acceso al programa hoy`;
}
