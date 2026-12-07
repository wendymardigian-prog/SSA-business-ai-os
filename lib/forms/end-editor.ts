/**
 * Las reglas del editor de «Después de enviar». PURO: los componentes de `components/forms/builder/end/`
 * solo las componen.
 */
import { describeGroup, type BranchCondition } from "@/lib/flow-engine/condition-eval";
import { answerPath } from "./automation/variable-schema";
import type { ContactConfig } from "./contact-config";
import type { FormField } from "./fields";
import {
  FALLBACK_ID,
  UTM_SHORT,
  type EndResult,
  type LinkParam,
  type MessageResult,
  type PageResult,
  type SuccessBranch,
  type SuccessConfig,
} from "./success";
import { newBranchId } from "./success-paths";
import type { EndEventOption } from "./end-editor-types";

export const DEFAULT_MESSAGE: MessageResult = { kind: "message", title: "¡Gracias!", body: "Recibimos tu respuesta." };

/** Las preguntas que pueden ir como variable (todas menos los archivos). */
function variableFields(fields: FormField[]): FormField[] {
  return fields.filter((f) => f.type !== "file");
}

/** Las variables del buscador, en orden: respuestas, contacto, el formulario y la respuesta, atribución. */
export function endVariablePaths(fields: FormField[], options: { hasScore?: boolean } = {}): string[] {
  return [
    ...variableFields(fields).map((f) => answerPath(f.key)),
    "contact.name",
    "contact.email",
    "contact.phone",
    "form.name",
    "response.number",
    "response.id",
    ...(options.hasScore ? ["response.score"] : []),
    ...UTM_SHORT.map((s) => `utm.${s}`),
  ];
}

/** El nombre de cada pregunta como variable (para el buscador y «Así queda el link»). */
export function endSchemaLabels(fields: FormField[]): Record<string, string> {
  return Object.fromEntries(variableFields(fields).map((f) => [answerPath(f.key), f.label?.trim() || f.key]));
}

/** El nombre de una variable para mostrar. */
export function endVariableLabel(path: string, fields: FormField[]): string {
  const labels: Record<string, string> = {
    ...endSchemaLabels(fields),
    "contact.name": "Nombre completo (contacto)",
    "contact.email": "Email (contacto)",
    "contact.phone": "Teléfono (contacto)",
    "form.name": "Nombre del formulario",
    "response.number": "Número de respuesta",
    "response.id": "Identificador de la respuesta",
    "response.score": "Puntuación total",
  };
  if (labels[path]) return labels[path];
  if (path.startsWith("utm.")) return `UTM ${path.slice(4)}`;
  if (path.startsWith("answer.")) return "Pregunta borrada";
  return path;
}

/**
 * La pregunta que da el nombre, el email o el teléfono: la que se guarda en ese dato del contacto, o la primera de ese
 * tipo. Sin ninguna, el dato del contacto vinculado.
 */
function sourceFor(kind: "name" | "email" | "phone", fields: FormField[], contact: ContactConfig | null): string {
  const target = kind === "name" ? "contact.display_name" : kind === "email" ? "contact.email" : "contact.phone";
  const mapped = contact?.map.find((m) => m.target === target && fields.some((f) => f.key === m.fieldKey));
  if (mapped) return answerPath(mapped.fieldKey);
  const byType = fields.find((f) => f.type === (kind === "name" ? "short_text" : kind));
  if (byType && (kind !== "name" || /nombre|name/i.test(`${byType.key} ${byType.label}`))) return answerPath(byType.key);
  return `contact.${kind}`;
}

/**
 * Los parámetros que ya vienen puestos con un evento: name, email, phone y la clave de cada pregunta del
 * formulario del evento que coincide con una de este formulario. Todos editables.
 */
export function defaultEventParams(fields: FormField[], contact: ContactConfig | null, event: Pick<EndEventOption, "questionKeys"> | null): LinkParam[] {
  const params: LinkParam[] = (["name", "email", "phone"] as const).map((kind) => ({ key: kind, value: { kind: "var", path: sourceFor(kind, fields, contact) } }));
  for (const key of event?.questionKeys ?? []) {
    const field = fields.find((f) => f.key === key || f.key.replace(/-/g, "_") === key);
    if (field) params.push({ key, value: { kind: "var", path: answerPath(field.key) } });
  }
  return params;
}

/** Un camino nuevo: sin condiciones (queda incompleto hasta ponerle una) y con un mensaje. */
export function newBranch(position: number, random?: () => number): SuccessBranch {
  return { id: newBranchId(random), name: `Camino ${position}`, conditions: { logic: "and", conditions: [] }, result: { ...DEFAULT_MESSAGE } };
}

/** Lo que pasa al cambiar el modo de «Qué pasa al enviar»: se conserva lo que se pueda. */
export function switchMode(current: SuccessConfig, mode: SuccessConfig["mode"]): SuccessConfig {
  if (current.mode === mode) return current;
  const message: MessageResult =
    current.mode === "message" ? { kind: "message", ...withoutMode(current) } : current.mode === "branches" && current.fallback.kind === "message" ? current.fallback : DEFAULT_MESSAGE;
  const page: PageResult =
    current.mode === "page" ? current.page : current.mode === "branches" && current.fallback.kind === "page" ? current.fallback : { kind: "page", dest: "url", url: "https://", params: [] };
  if (mode === "message") {
    const { kind: _kind, ...rest } = message;
    return { mode: "message", ...rest };
  }
  if (mode === "page") return { mode: "page", page };
  const fallback: EndResult = current.mode === "page" ? page : message;
  return { mode: "branches", branches: [newBranch(1)], fallback };
}

function withoutMode<T extends { mode: string }>(value: T): Omit<T, "mode"> {
  const { mode: _mode, ...rest } = value;
  return rest;
}

/** Mueve un camino de un lugar a otro (arrastrar, o «Subir»/«Bajar»). */
export function moveBranch(branches: SuccessBranch[], from: number, to: number): SuccessBranch[] {
  if (from === to || from < 0 || to < 0 || from >= branches.length || to >= branches.length) return branches;
  const next = [...branches];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** «Si Facturación anual es una de …» para la lista de caminos. */
export function branchSummary(branch: SuccessBranch, fields: FormField[]): string {
  if (branch.conditions.conditions.length === 0) return "Sin condiciones todavía";
  const labelOf = (c: BranchCondition) => ({ fieldLabel: endVariableLabel(c.field, fields).replace(/^Pregunta borrada$/, "una pregunta borrada") });
  const contextFor = (c: BranchCondition) => (c.field === "contact.is_new" ? { fieldLabel: "Contacto nuevo" } : labelOf(c));
  return `Si ${describeGroup(branch.conditions, contextFor)}`;
}

function hostAndPath(url: string): string {
  try {
    const u = new URL(url.replace(/\{\{[^{}]*\}\}/g, "x"));
    return `${u.host}${u.pathname === "/" ? "" : u.pathname}`;
  } catch {
    return url || "sin dirección";
  }
}

/** «Mensaje · «¡Gracias!»», «Agenda · Llamada A», «Otra página · x.com/llamada». */
export function resultSummary(result: EndResult, events: ReadonlyMap<string, Pick<EndEventOption, "name">> | null): { kind: "message" | "event" | "url"; text: string } {
  if (result.kind === "message") return { kind: "message", text: `Mensaje · «${(result.title || result.body || "").trim().slice(0, 40)}»` };
  if (result.dest === "event") {
    const name = result.eventTypeId ? (events?.get(result.eventTypeId)?.name ?? (events ? "evento apagado o borrado" : "evento")) : "sin elegir";
    return { kind: "event", text: `Agenda · ${name}` };
  }
  return { kind: "url", text: `Otra página · ${hostAndPath(result.url)}` };
}

/** Los ids de las vistas del final debajo del formulario (una pestaña por camino). */
export function endPreviewTabs(success: SuccessConfig): Array<{ id: string; label: string; number: number | null }> {
  if (success.mode !== "branches") return [];
  return [
    ...success.branches.map((b, i) => {
      const name = b.name.trim();
      // «Camino 2 · Camino 2» no dice nada: el nombre por defecto no se repite.
      const own = name && !/^camino \d+$/i.test(name) ? ` · ${name}` : "";
      return { id: b.id, label: `Camino ${i + 1}${own}`, number: i + 1 };
    }),
    { id: FALLBACK_ID, label: "Si no se cumple ninguno", number: null },
  ];
}

/** Una respuesta de ejemplo para la vista previa: lo escrito en cada pregunta, o un valor inventado según el tipo. */
export function sampleAnswers(fields: FormField[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    if (f.type === "file" || f.type === "hidden") continue;
    if (f.type === "email") out[f.key] = "laura@ejemplo.com";
    else if (f.type === "phone") out[f.key] = "+5491122334455";
    else if (f.type === "number" || f.type === "rating" || f.type === "nps") out[f.key] = "5";
    else if (f.type === "single_select" || f.type === "multi_select") out[f.key] = f.options?.[0] ?? "";
    else if (f.type === "date") out[f.key] = "2026-12-01";
    else if (f.type === "consent") out[f.key] = "Sí";
    else out[f.key] = /nombre|name/i.test(`${f.key} ${f.label}`) ? "Laura Gómez" : "Texto de ejemplo";
  }
  return out;
}
