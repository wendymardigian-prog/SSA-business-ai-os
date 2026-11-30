/**
 * Lo que hay que revisar de «Después de enviar» antes de publicar. PURO: lo usan el editor (para marcarlo) y
 * `publishForm` (los mismos motivos que bloquean).
 *
 *  - Bloquea: lo que haría que el final no funcione nunca (una página sin dirección o sin evento, una dirección que no
 *    es http(s), una clave de parámetro inválida).
 *  - Avisa sin bloquear (decisión de producto): un camino incompleto (se salta, no se cumple nunca), un camino que
 *    lleva a un evento apagado o borrado («Destino roto»), un parámetro con una pregunta que ya no está.
 */
import type { FormField } from "./fields";
import { FALLBACK_ID, isEndVariable, type EndResult, type LinkParam, type SuccessBranch, type SuccessConfig } from "./success";
import { PARAM_KEY_RE, buildPageUrl } from "./success-link";
import { branchIssues, knownPaths, type BranchIssue } from "./success-paths";
import { answerPath } from "./automation/variable-schema";

export interface SuccessProblems {
  /** Frenan Publicar. */
  blocking: string[];
  /** Se avisan, no frenan. */
  warnings: string[];
  /** Por camino (id, `page` o `fallback`): para las marcas de la lista. */
  byPath: Record<string, { incomplete?: BranchIssue[]; broken?: boolean; errors?: string[] }>;
}

export interface SuccessCheckContext {
  fields: FormField[];
  hasScore?: boolean;
  /** Los eventos que existen y se pueden abrir (activos u ocultos). Sin pasarlo, no se mira si están rotos. */
  openEventIds?: ReadonlySet<string>;
}

/** ¿La dirección, con cada variable llena, es una dirección http(s) válida? */
function validBase(url: string): boolean {
  return buildPageUrl(url.replace(/\{\{[^{}]*\}\}/g, "x"), [], { formName: "", answers: {} }) !== null;
}

export function pathName(success: SuccessConfig, id: string): string {
  if (id === "page") return "«Llevar a otra página»";
  if (id === FALLBACK_ID) return "«Si no se cumple ninguno»";
  if (success.mode !== "branches") return "Un camino";
  const index = success.branches.findIndex((b) => b.id === id);
  const branch = success.branches[index];
  if (!branch) return "Un camino";
  return `El camino ${index + 1}${branch.name.trim() ? ` («${branch.name.trim()}»)` : ""}`;
}

function paramErrors(params: LinkParam[], fieldKeys: ReadonlySet<string>): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  for (const param of params) {
    const key = param.key.trim();
    const empty = param.value.kind === "text" ? param.value.text.trim() === "" : !param.value.path;
    if (!key && empty) continue;
    if (!key) errors.push("hay un parámetro sin clave");
    else if (!PARAM_KEY_RE.test(key)) errors.push(`la clave «${key}» solo puede llevar letras, números, «_», «.» y «-»`);
    if (param.value.kind === "var") {
      if (!isEndVariable(param.value.path)) errors.push(`el valor de «${key || "?"}» no es una variable válida`);
      else if (param.value.path.startsWith("answer.") && !fieldKeys.has(param.value.path)) warnings.push(`el parámetro «${key}» usa una pregunta que ya no está (no se pone)`);
    }
  }
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] };
}

function resultErrors(result: EndResult, fieldKeys: ReadonlySet<string>): { errors: string[]; warnings: string[] } {
  if (result.kind === "message") return { errors: [], warnings: [] };
  const { errors, warnings } = paramErrors(result.params, fieldKeys);
  if (result.dest === "event") {
    if (!result.eventTypeId) errors.unshift("falta elegir el evento");
  } else if (!result.url.trim()) {
    errors.unshift("falta la dirección");
  } else if (!validBase(result.url)) {
    errors.unshift("la dirección tiene que empezar con http:// o https://");
  }
  return { errors, warnings };
}

export function successProblems(success: SuccessConfig, ctx: SuccessCheckContext): SuccessProblems {
  const out: SuccessProblems = { blocking: [], warnings: [], byPath: {} };
  const fieldKeys = new Set(ctx.fields.map((f) => answerPath(f.key)));
  const known = knownPaths(ctx.fields, { hasScore: ctx.hasScore });

  const check = (id: string, result: EndResult) => {
    const name = pathName(success, id);
    const { errors, warnings } = resultErrors(result, fieldKeys);
    for (const e of errors) out.blocking.push(`${name}: ${e}`);
    for (const w of warnings) out.warnings.push(`${name}: ${w}`);
    const broken = Boolean(ctx.openEventIds && result.kind === "page" && result.dest === "event" && result.eventTypeId && !ctx.openEventIds.has(result.eventTypeId));
    if (broken) out.warnings.push(`${name} lleva a un evento apagado o borrado: se verá el final de «Si no se cumple ninguno»`);
    if (errors.length || broken) out.byPath[id] = { ...(out.byPath[id] ?? {}), ...(errors.length ? { errors } : {}), ...(broken ? { broken } : {}) };
  };

  if (success.mode === "page") check("page", success.page);
  if (success.mode === "branches") {
    success.branches.forEach((branch: SuccessBranch) => {
      const issues = branchIssues(branch, known);
      if (issues.length > 0) {
        out.byPath[branch.id] = { incomplete: issues };
        out.warnings.push(`${pathName(success, branch.id)} está incompleto: no se va a cumplir nunca`);
      }
      check(branch.id, branch.result);
    });
    check(FALLBACK_ID, success.fallback);
  }
  return out;
}

/** El texto de por qué un camino está incompleto. */
export function issueText(issue: BranchIssue): string {
  switch (issue) {
    case "no_conditions":
      return "Le falta al menos una condición";
    case "missing_field":
      return "Usa una pregunta que ya no está en el formulario";
    default:
      return "Hay una condición a medio completar";
  }
}
