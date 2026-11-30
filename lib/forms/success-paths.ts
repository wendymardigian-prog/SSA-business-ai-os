/**
 * «Después de enviar» según las respuestas: qué final le toca a una respuesta. PURO.
 *
 * Usa el MISMO evaluador que las automatizaciones (`lib/flow-engine/condition-eval.ts`), con sus operadores. Se
 * revisan los caminos en orden y gana el primero que se cumple; si ninguno, «Si no se cumple ninguno».
 *
 *  - Un camino incompleto (sin condiciones, con una pregunta que ya no está o una condición a medias) se SALTA:
 *    nunca se cumple (decisión de producto: se puede publicar igual, y se avisa).
 *  - Un camino cuyo evento está apagado, borrado o con su dueño inactivo («Destino roto») cae al final por defecto y
 *    se anota para avisar. Si el por defecto también está roto, el mensaje de siempre.
 *  - Un link que no termina siendo una dirección http(s) válida se trata igual que un destino roto.
 *
 * Lo usan el envío (`submit.ts`), «Probar caminos» y la vista previa del editor: lo que se prueba es lo que pasa.
 */
import { evaluateGroupDetailed, MissingFieldError, type ConditionFieldSpec, type FieldResolver, type FieldValue } from "@/lib/flow-engine/condition-eval";
import { answerValueOf, conditionTypeOfField, answerPath } from "@/lib/forms/automation/variable-schema";
import type { FormField } from "@/lib/forms/fields";
import {
  DEFAULT_SUCCESS,
  FALLBACK_ID,
  UTM_SHORT,
  messageOf,
  renderMessage,
  type EndResult,
  type PageResult,
  type RenderedSuccess,
  type SuccessBranch,
  type SuccessConfig,
  type SuccessContext,
} from "./success";
import { buildPageUrl } from "./success-link";

// ── Qué se puede comparar ────────────────────────────────────────────────────

export const END_GROUPS = {
  answers: "Respuestas",
  response: "La respuesta",
  attribution: "Atribución",
  contact: "Contacto",
} as const;

/** Las preguntas que pueden decidir un camino: todas menos archivos y ocultos. */
export function decidingFields(fields: FormField[]): FormField[] {
  return fields.filter((f) => f.type !== "file" && f.type !== "hidden");
}

/** Los campos de las condiciones de un camino (para el editor y para saber qué existe). */
export function endConditionFields(fields: FormField[], options: { hasScore?: boolean } = {}): ConditionFieldSpec[] {
  const out: ConditionFieldSpec[] = decidingFields(fields).map((field) => {
    const type = conditionTypeOfField(field.type);
    return {
      path: answerPath(field.key),
      label: field.label || field.key,
      type,
      ...(type === "single_select" || type === "multi_select" ? { options: (field.options ?? []).map((o) => ({ value: o, label: o })) } : {}),
      group: END_GROUPS.answers,
    };
  });
  if (options.hasScore) out.push({ path: "response.score", label: "Puntuación total", type: "number", group: END_GROUPS.response });
  for (const short of UTM_SHORT) out.push({ path: `utm.${short}`, label: `UTM ${short}`, type: "text", group: END_GROUPS.attribution });
  out.push({ path: "contact.is_new", label: "Contacto nuevo", type: "boolean", group: END_GROUPS.contact, hint: "Sí si la respuesta creó el contacto" });
  return out;
}

// ── Leer los valores de una respuesta ────────────────────────────────────────

export interface ResolverInput {
  /** Las preguntas de la versión con la que se respondió. */
  fields: Array<Pick<FormField, "key">>;
  /** Las respuestas como las guarda la base: `{ <clave>: { value } }`. */
  answers: Record<string, { value?: unknown } | undefined> | null | undefined;
  score?: number | null;
  attribution?: Record<string, unknown> | null;
  /** `true` si la respuesta creó el contacto; `null` sin contacto. */
  contactIsNew?: boolean | null;
}

/** El lector de campos para el evaluador. Lo que no existe lanza `MissingFieldError` (= no se cumple). */
export function endResolver(input: ResolverInput): FieldResolver {
  return (path: string): FieldValue => {
    if (path.startsWith("answer.")) return answerValueOf(path, { fields: input.fields, answers: input.answers });
    if (path === "response.score" || path === "submission.score") return input.score ?? undefined;
    if (path.startsWith("utm.")) {
      const value = input.attribution?.[`utm_${path.slice(4)}`];
      return typeof value === "string" && value ? value : undefined;
    }
    if (path === "contact.is_new") return input.contactIsNew ?? undefined;
    throw new MissingFieldError(path);
  };
}

// ── Caminos incompletos ──────────────────────────────────────────────────────

export type BranchIssue = "no_conditions" | "missing_field" | "half_condition";

const NO_VALUE_OPERATORS = new Set(["is_empty", "is_not_empty", "is_true", "is_false", "exists"]);
const LIST_OPERATORS = new Set(["is_any_of", "includes_any", "includes_all"]);

/**
 * Por qué un camino está incompleto (vacío = está bien). `known`: las rutas que existen (las del formulario); sin
 * pasarlo no se mira si la pregunta existe.
 */
export function branchIssues(branch: Pick<SuccessBranch, "conditions">, known?: ReadonlySet<string>): BranchIssue[] {
  const conditions = branch.conditions?.conditions ?? [];
  if (conditions.length === 0) return ["no_conditions"];
  const issues = new Set<BranchIssue>();
  for (const c of conditions) {
    if (!c.field || !c.operator) issues.add("half_condition");
    else if (known && !known.has(c.field)) issues.add("missing_field");
    else if (LIST_OPERATORS.has(c.operator)) {
      if (!c.values || c.values.length === 0) issues.add("half_condition");
    } else if (c.operator === "between") {
      if (!c.value?.trim() || !c.value2?.trim()) issues.add("half_condition");
    } else if (!NO_VALUE_OPERATORS.has(c.operator) && !(c.value ?? "").trim()) issues.add("half_condition");
  }
  return [...issues];
}

/** Las rutas que existen para un formulario (para `branchIssues`). */
export function knownPaths(fields: FormField[], options: { hasScore?: boolean } = {}): Set<string> {
  return new Set(endConditionFields(fields, options).map((f) => f.path));
}

/** Las claves de las preguntas que usa cada camino (para «Decide los caminos…» y para avisar antes de borrar). */
export function branchesUsingField(success: SuccessConfig, fieldKey: string): number[] {
  if (success.mode !== "branches") return [];
  const path = answerPath(fieldKey);
  const out: number[] = [];
  success.branches.forEach((b, i) => {
    if ((b.conditions?.conditions ?? []).some((c) => c.field === path)) out.push(i + 1);
  });
  return out;
}

// ── Elegir el final ──────────────────────────────────────────────────────────

/** Un evento de la agenda ya cargado. `url: null` = roto (apagado, borrado o su dueño inactivo). */
export interface EventInfo {
  id: string;
  name: string;
  url: string | null;
}

export interface EndOutcome {
  /** El camino que se tomó; `null` = el final fijo o «Si no se cumple ninguno». */
  path: { id: string; name: string } | null;
  kind: "message" | "page";
  url?: string;
  /** Los destinos rotos que se encontraron (para «Destino roto» y el aviso). */
  broken?: Array<{ id: string; eventTypeId: string | null }>;
}

export interface ResolveEndInput {
  success: SuccessConfig;
  resolve: FieldResolver;
  ctx: SuccessContext;
  events: ReadonlyMap<string, EventInfo>;
  /** Las rutas que existen (para saltar caminos incompletos). */
  known?: ReadonlySet<string>;
  escape?: boolean;
}

export interface ResolvedEnd {
  rendered: RenderedSuccess;
  outcome: EndOutcome;
  /** El índice del camino que se cumplió (o -1), para «Probar caminos». */
  index: number;
  /** Qué pasó en cada camino mirado, en orden: para «Probar caminos». */
  evaluated: Array<{ id: string; passed: boolean; skipped?: boolean }>;
}

type PageAttempt = { ok: true; rendered: RenderedSuccess; url: string } | { ok: false; eventTypeId: string | null };

function renderPage(page: PageResult, ctx: SuccessContext, events: ReadonlyMap<string, EventInfo>): PageAttempt {
  if (page.dest === "event") {
    const event = events.get(page.eventTypeId);
    if (!event?.url) return { ok: false, eventTypeId: page.eventTypeId || null };
    const rid = ctx.number != null ? String(ctx.number) : null;
    const url = buildPageUrl(event.url, page.params, ctx, { isEvent: true, rid });
    if (!url) return { ok: false, eventTypeId: page.eventTypeId };
    return { ok: true, url, rendered: { mode: "redirect", url, target: "event", eventName: event.name } };
  }
  const url = buildPageUrl(page.url, page.params, ctx);
  if (!url) return { ok: false, eventTypeId: null };
  return { ok: true, url, rendered: { mode: "redirect", url, target: "url" } };
}

function renderResult(
  result: EndResult,
  ctx: SuccessContext,
  events: ReadonlyMap<string, EventInfo>,
  escape: boolean,
): { ok: true; rendered: RenderedSuccess; kind: "message" | "page"; url?: string } | { ok: false; eventTypeId: string | null } {
  if (result.kind === "message") return { ok: true, rendered: renderMessage(result, ctx, { escape }), kind: "message" };
  const page = renderPage(result, ctx, events);
  return page.ok ? { ok: true, rendered: page.rendered, kind: "page", url: page.url } : page;
}

/** El final que le toca a esta respuesta, ya armado, y qué camino tomó. Nunca lanza. */
export function resolveEnd(input: ResolveEndInput): ResolvedEnd {
  const { success, ctx, events } = input;
  const escape = input.escape ?? false;
  const broken: NonNullable<EndOutcome["broken"]> = [];
  const evaluated: ResolvedEnd["evaluated"] = [];
  const defaultMessage = (): RenderedSuccess => renderMessage(DEFAULT_SUCCESS.mode === "message" ? DEFAULT_SUCCESS : {}, ctx, { escape });
  const withBroken = (outcome: EndOutcome): EndOutcome => (broken.length > 0 ? { ...outcome, broken } : outcome);

  if (success.mode === "message") {
    return { rendered: renderMessage(messageOf(success), ctx, { escape }), outcome: { path: null, kind: "message" }, index: -1, evaluated };
  }

  if (success.mode === "page") {
    const page = renderPage(success.page, ctx, events);
    if (page.ok) return { rendered: page.rendered, outcome: { path: null, kind: "page", url: page.url }, index: -1, evaluated };
    broken.push({ id: "page", eventTypeId: page.eventTypeId });
    return { rendered: defaultMessage(), outcome: withBroken({ path: null, kind: "message" }), index: -1, evaluated };
  }

  const branches = Array.isArray(success.branches) ? success.branches : [];
  for (let index = 0; index < branches.length; index++) {
    const branch = branches[index];
    if (branchIssues(branch, input.known).length > 0) {
      evaluated.push({ id: branch.id, passed: false, skipped: true });
      continue;
    }
    const { passed } = evaluateGroupDetailed(branch.conditions, input.resolve);
    evaluated.push({ id: branch.id, passed });
    if (!passed) continue;
    const done = renderResult(branch.result, ctx, events, escape);
    if (done.ok) {
      return {
        rendered: done.rendered,
        outcome: withBroken({ path: { id: branch.id, name: branch.name }, kind: done.kind, ...(done.url ? { url: done.url } : {}) }),
        index,
        evaluated,
      };
    }
    // Destino roto: se marca y la persona ve el final por defecto.
    broken.push({ id: branch.id, eventTypeId: done.eventTypeId });
    break;
  }

  const fallback = renderResult(success.fallback, ctx, events, escape);
  if (fallback.ok) {
    return { rendered: fallback.rendered, outcome: withBroken({ path: null, kind: fallback.kind, ...(fallback.url ? { url: fallback.url } : {}) }), index: -1, evaluated };
  }
  broken.push({ id: FALLBACK_ID, eventTypeId: fallback.eventTypeId });
  return { rendered: defaultMessage(), outcome: withBroken({ path: null, kind: "message" }), index: -1, evaluated };
}

/** Un id nuevo para un camino (`c_` + 8 letras/números). */
export function newBranchId(random: () => number = Math.random): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  let id = "c_";
  for (let i = 0; i < 8; i++) id += alphabet[Math.floor(random() * alphabet.length)];
  return id;
}

/** Lo guardado en `form_submissions.outcome`, leído con cuidado (para Respuestas). */
export function parseOutcome(raw: unknown): { pathName: string | null; kind: "message" | "page" | null; url: string | null; broken: boolean } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { pathName: null, kind: null, url: null, broken: false };
  const o = raw as { path?: { name?: unknown } | null; kind?: unknown; url?: unknown; broken?: unknown };
  const name = o.path && typeof o.path === "object" && typeof o.path.name === "string" ? o.path.name.trim() || "Camino sin nombre" : null;
  return {
    pathName: name,
    kind: o.kind === "message" || o.kind === "page" ? o.kind : null,
    url: typeof o.url === "string" ? o.url : null,
    broken: Array.isArray(o.broken) && o.broken.length > 0,
  };
}

/** El texto de la columna «Camino»: el camino que tomó, «Si no se cumple ninguno» o «—» sin caminos. */
export function outcomePathLabel(raw: unknown): string {
  if (!raw || typeof raw !== "object") return "—";
  const parsed = parseOutcome(raw);
  if (parsed.pathName) return parsed.pathName;
  return "Final por defecto";
}
