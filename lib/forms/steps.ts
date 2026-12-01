/**
 * «Una pregunta por pantalla» (00541): qué preguntas son pasos, cuánto falta, cuándo se avanza solo y qué error
 * frena el «Siguiente». Puro: el componente solo lo compone.
 *
 * La lista de pasos se recalcula con las respuestas (las condiciones pueden mostrar u ocultar preguntas): una
 * pregunta oculta no es un paso, igual que en la página única no se dibuja. La validación es la MISMA que la del
 * envío (`validateSubmission`): un paso pasa si su pregunta no tiene error.
 */
import type { FormField } from "./fields";
import { validateSubmission, type SubmissionOptions } from "./submission-schema";

/** Las preguntas que son un paso, en orden: visibles, con interfaz (un oculto no) y no ocultas por el prellenado. */
export function stepKeys(fields: FormField[], visible: ReadonlySet<string>, hiddenByPrefill: ReadonlySet<string> = new Set()): string[] {
  return fields.filter((f) => f.type !== "hidden" && visible.has(f.key) && !hiddenByPrefill.has(f.key)).map((f) => f.key);
}

/** Un índice válido para una lista de `total` pasos (la lista puede achicarse al cambiar una respuesta). */
export function clampStep(index: number, total: number): number {
  if (total <= 0) return 0;
  if (!Number.isFinite(index) || index < 0) return 0;
  return Math.min(Math.floor(index), total - 1);
}

/** El avance de 0 a 100: con la pregunta `index` a la vista, ya se respondieron `index` de `total`. */
export function progressPercent(index: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((clampStep(index, total) / total) * 100);
}

/** «Pregunta 2 de 5». */
export function stepLabel(index: number, total: number): string {
  return `Pregunta ${clampStep(index, total) + 1} de ${Math.max(total, 1)}`;
}

/** Los tipos que avanzan solos al elegir: una sola opción, estrellas y NPS. */
const AUTO_ADVANCE = new Set<FormField["type"]>(["single_select", "rating", "nps"]);

/** ¿Elegir este valor pasa solo a la pregunta siguiente? Solo si cambió a algo elegido (no al borrar). */
export function shouldAutoAdvance(field: Pick<FormField, "type">, previous: unknown, next: unknown): boolean {
  if (!AUTO_ADVANCE.has(field.type)) return false;
  if (next === undefined || next === null || next === "") return false;
  return previous !== next;
}

/**
 * El error de la pregunta del paso, con la misma regla que el envío. Los archivos se cuentan aparte (son bytes):
 * `fileCounts` y, si los hay, el chequeo de tamaño y tipo que hace el navegador (`fileProblem`).
 */
export function stepError(
  fields: FormField[],
  answers: Record<string, unknown>,
  key: string,
  options: SubmissionOptions & { fileProblem?: string | null } = {},
): string | null {
  if (options.fileProblem) return options.fileProblem;
  const result = validateSubmission(fields, answers, { defaultCountry: options.defaultCountry, fileCounts: options.fileCounts });
  return result.errors[key] ?? null;
}

/** El primer paso con error (para volver ahí si el servidor rechaza el envío). -1 si ninguno. */
export function firstStepWithError(keys: string[], errors: Record<string, string>): number {
  return keys.findIndex((key) => !!errors[key]);
}
