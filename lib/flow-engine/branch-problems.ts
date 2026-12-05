/**
 * Que le falta a un nodo «Condiciones» para poder publicarse. PURO (sin el catalogo de campos: corre en el
 * servidor al publicar, donde el catalogo no esta).
 *
 * Una condicion a medio armar (sin campo, sin operador o sin el valor que el operador pide) nunca se cumple
 * (`condition-eval.ts`): publicarla deja un camino que no recibe a nadie sin que se note. El editor de pasos ya la
 * frena con `treeConditionProblems` (que si tiene el catalogo); esto cubre el lienzo.
 *
 * Los seis operadores viejos (`equals`, `exists`...) guardados sin tipo no se miran: tienen su semantica de siempre.
 */
import { isLegacyOperator, type BranchCondition } from "./condition-eval";

/** Operadores que no piden valor. */
const NO_VALUE = new Set(["is_empty", "is_not_empty", "is_true", "is_false"]);
/** Operadores que piden una lista (`values`). */
const LIST_VALUE = new Set(["is_any_of", "includes_any", "includes_all"]);

const filled = (value: unknown): boolean => typeof value === "string" && value.trim() !== "";

/** Que le falta a una condicion, o `null` si esta completa. */
export function rawConditionProblem(raw: unknown): string | null {
  const c = (raw ?? {}) as Partial<BranchCondition>;
  if (!filled(c.field)) return "falta elegir el dato";
  if (!filled(c.operator)) return "falta elegir cómo se compara";
  const op = c.operator as string;
  // Un operador viejo SIN tipo se evalua con su semantica de siempre (`contains` existe en los dos mundos).
  if ((!c.valueType && isLegacyOperator(op)) || NO_VALUE.has(op)) return null;
  if (LIST_VALUE.has(op)) return Array.isArray(c.values) && c.values.some(filled) ? null : "falta elegir al menos una opción";
  if (!filled(c.value)) return "falta completar el valor";
  if (op === "between" && !filled(c.value2)) return "falta completar el «hasta»";
  return null;
}

/** Los problemas de un nodo `branch`, con el nombre del paso y del camino. */
export function branchNodeProblems(node: { data?: unknown }): string[] {
  const data = (node.data ?? {}) as { label?: unknown; paths?: unknown };
  const step = filled(data.label) ? `«${(data.label as string).trim()}»` : "Condiciones";
  const paths = Array.isArray(data.paths) ? data.paths : [];
  const out: string[] = [];
  paths.forEach((rawPath, index) => {
    const path = (rawPath ?? {}) as { label?: unknown; conditions?: unknown };
    const name = filled(path.label) ? (path.label as string).trim() : `Camino ${index + 1}`;
    const conditions = Array.isArray(path.conditions) ? path.conditions : [];
    if (conditions.length === 0) {
      out.push(`El paso ${step}, camino «${name}»: no tiene condiciones.`);
      return;
    }
    for (const condition of conditions) {
      const problem = rawConditionProblem(condition);
      if (problem) {
        out.push(`El paso ${step}, camino «${name}»: una condición está a medio armar (${problem}).`);
        return;
      }
    }
  });
  return out;
}
