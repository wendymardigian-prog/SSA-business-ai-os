/**
 * El abandono por pregunta (00541): por cada pregunta del formulario, cuántas visitas la vieron, cuántas la
 * completaron y cuánto se perdió contra la pregunta anterior. Puro: las cuentas salen de `form_question_funnel`.
 *
 *   - Vista: en «Una pregunta por pantalla», cuando se mostró; en «Todo en una página», cuando apareció en pantalla.
 *   - Completada: tiene una respuesta válida guardada (al salir del campo o al enviar).
 *   - % completada = completadas / vistas.
 *   - Abandono contra la anterior = 1 − completadas / completadas de la pregunta anterior. La primera se compara
 *     contra sus propias vistas. Sin base (la anterior en 0) es «—», nunca 0. Una pregunta opcional puede quedar con
 *     menos completadas sin que nadie se haya ido: se marca como opcional para leerla con eso en mente.
 */
import type { FormField } from "./fields";

export interface FunnelCount {
  field_key: string;
  views: number | string;
  completed: number | string;
}

export interface FunnelRow {
  key: string;
  label: string;
  required: boolean;
  views: number;
  completed: number;
  /** 0 a 1, o null si nadie la vio. */
  completionRate: number | null;
  /** 0 a 1, o null sin base. Nunca negativo (una opcional anterior con menos respuestas no inventa una «ganancia»). */
  dropVsPrevious: number | null;
}

export function buildFunnel(fields: FormField[], counts: FunnelCount[]): FunnelRow[] {
  const byKey = new Map(counts.map((c) => [c.field_key, { views: Number(c.views) || 0, completed: Number(c.completed) || 0 }]));
  const rows: FunnelRow[] = [];
  let previousCompleted: number | null = null;
  for (const field of fields) {
    if (field.type === "hidden") continue;
    const c = byKey.get(field.key) ?? { views: 0, completed: 0 };
    const base = previousCompleted === null ? c.views : previousCompleted;
    rows.push({
      key: field.key,
      label: field.label || field.key,
      required: field.required,
      views: c.views,
      completed: c.completed,
      completionRate: c.views > 0 ? c.completed / c.views : null,
      dropVsPrevious: base > 0 ? Math.max(0, 1 - c.completed / base) : null,
    });
    previousCompleted = c.completed;
  }
  return rows;
}

/** ¿Hay algo para mostrar? (Antes de la primera visita con esta medición, todo está en 0.) */
export function funnelHasData(rows: FunnelRow[]): boolean {
  return rows.some((r) => r.views > 0 || r.completed > 0);
}
