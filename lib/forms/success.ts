/**
 * La pantalla de éxito de un formulario (F7) y «Después de enviar» según las respuestas.
 *
 * Se arma EN EL SERVIDOR al responder el envío: la definición pública nunca lleva la configuración de éxito
 * (`get_public_form` no la devuelve), así que ni un link, ni un camino, ni un mensaje con variables se pueden leer
 * sin enviar.
 *
 * Tres modos:
 *   - `message`  siempre el mismo mensaje, con variables.
 *   - `page`     llevar a otra página: una dirección o un evento de la agenda, con parámetros `clave = valor`.
 *   - `branches` caminos con condiciones (el mismo evaluador que las automatizaciones); gana el primero que se
 *                cumple y, si ninguno, `fallback` («Si no se cumple ninguno», que siempre existe).
 *
 * El viejo `{ mode: "redirect", url, passParams }` se sigue LEYENDO: `validateSuccess` lo pasa a `page` con los mismos
 * parámetros que sumaba (`submission_id` y las UTM). Se escribe siempre la forma nueva.
 *
 * Al guardar el borrador se valida solo la FORMA (se guarda a medio escribir); lo que falta para que funcione lo
 * dice `successProblems` (Publicar) y, al enviar, lo que no sirve cae al final por defecto.
 *
 * Variables (`{{…}}`, una que no resuelve queda VACÍA, nunca cruda): ver `END_VARIABLE_RE`.
 */
import { z } from "zod";
import type { ConditionGroup } from "@/lib/flow-engine/condition-eval";
import { UTM_KEYS } from "@/lib/attribution/keys";

// ── Tipos ────────────────────────────────────────────────────────────────────

/** El valor de un parámetro del link: una variable o un texto fijo. */
export type ParamValue = { kind: "var"; path: string } | { kind: "text"; text: string };

export interface LinkParam {
  key: string;
  value: ParamValue;
}

/** Llevar a otra página: una dirección (con variables) o un evento de la agenda. */
export type PageResult =
  | { kind: "page"; dest: "url"; url: string; params: LinkParam[] }
  | { kind: "page"; dest: "event"; eventTypeId: string; params: LinkParam[] };

export interface MessageFields {
  title?: string;
  body?: string;
  button?: { label: string; url: string };
  /** Solo contratos: el botón "Descargar contrato" con la copia firmada (link de 24 h, `contract/copy-link.ts`). */
  downloadContract?: boolean;
}

export type MessageResult = { kind: "message" } & MessageFields;

/** Lo que pasa en un camino (o en el final por defecto). */
export type EndResult = MessageResult | PageResult;

export interface SuccessBranch {
  /** `c_xxxxxx`: no cambia aunque se renombre o se reordene. */
  id: string;
  name: string;
  conditions: ConditionGroup;
  result: EndResult;
}

export type SuccessConfig =
  | ({ mode: "message" } & MessageFields)
  | { mode: "page"; page: PageResult }
  | { mode: "branches"; branches: SuccessBranch[]; fallback: EndResult };

export const DEFAULT_SUCCESS: SuccessConfig = {
  mode: "message",
  title: "¡Gracias!",
  body: "Recibimos tu respuesta.",
};

/** El id del final por defecto en `outcome` y en los avisos. */
export const FALLBACK_ID = "fallback";

export const SUCCESS_LIMITS = {
  branches: 20,
  conditions: 20,
  params: 30,
  name: 60,
  url: 2000,
  paramText: 500,
} as const;

// ── Variables ────────────────────────────────────────────────────────────────

export const UTM_SHORT = ["source", "medium", "campaign", "content", "term", "id"] as const;

/**
 * Las variables de un final. `answer.<clave>` (la clave de la pregunta; los guiones valen como guion bajo),
 * `contact.name|email|phone` (del contacto vinculado), `form.name`, `response.number|id|score` y `utm.<x>`.
 */
export const END_VARIABLE_RE = /^(answer\.[a-z0-9][a-z0-9_-]{0,79}|contact\.(name|email|phone)|form\.name|response\.(number|id|score)|utm\.(source|medium|campaign|content|term|id))$/;

/** Cualquier `{{…}}` (también uno desconocido: se vacía igual, nunca queda crudo). */
const TOKEN_RE = /\{\{\s*([^{}]*?)\s*\}\}/g;

export function isEndVariable(path: string): boolean {
  return END_VARIABLE_RE.test(path);
}

// ── Forma (guardar el borrador) ──────────────────────────────────────────────

const httpUrl = z
  .string()
  .trim()
  .max(SUCCESS_LIMITS.url)
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }, "La dirección tiene que empezar con http:// o https://");

/** Las variables también pueden ir en la URL del botón: ahí se valida ya resuelta. */
const buttonUrl = z.string().trim().min(1).max(SUCCESS_LIMITS.url);

const messageShape = {
  title: z.string().max(200).optional(),
  body: z.string().max(2000).optional(),
  button: z.object({ label: z.string().trim().min(1).max(60), url: buttonUrl }).optional(),
  downloadContract: z.boolean().optional(),
};

const paramValueSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("var"), path: z.string().max(100) }),
  z.object({ kind: z.literal("text"), text: z.string().max(SUCCESS_LIMITS.paramText) }),
]);

// La clave se escribe libre: a medio escribir puede estar vacía (Publicar lo avisa).
const paramSchema = z.object({ key: z.string().max(40), value: paramValueSchema });

const pageSchema = z.discriminatedUnion("dest", [
  z.object({
    kind: z.literal("page"),
    dest: z.literal("url"),
    url: z.string().max(SUCCESS_LIMITS.url),
    params: z.array(paramSchema).max(SUCCESS_LIMITS.params).default([]),
  }),
  z.object({
    kind: z.literal("page"),
    dest: z.literal("event"),
    eventTypeId: z.string().max(64),
    params: z.array(paramSchema).max(SUCCESS_LIMITS.params).default([]),
  }),
]);

const messageResultSchema = z.object({ kind: z.literal("message"), ...messageShape });

const endResultSchema = z.union([messageResultSchema, pageSchema]);

const conditionSchema = z.object({
  /** El id de la fila en el editor (no cuenta para evaluar). */
  id: z.string().max(40).optional(),
  field: z.string().max(200),
  operator: z.string().max(40),
  value: z.string().max(500).optional(),
  value2: z.string().max(500).optional(),
  values: z.array(z.string().max(500)).max(100).optional(),
  valueType: z.enum(["text", "number", "single_select", "multi_select", "date", "boolean"]).optional(),
});

const branchSchema = z.object({
  id: z.string().regex(/^c_[a-z0-9]{4,20}$/),
  name: z.string().max(SUCCESS_LIMITS.name),
  conditions: z.object({
    logic: z.enum(["and", "or"]),
    conditions: z.array(conditionSchema).max(SUCCESS_LIMITS.conditions),
  }),
  result: endResultSchema,
});

const successSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("message"), ...messageShape }),
  z.object({ mode: z.literal("page"), page: pageSchema }),
  z.object({
    mode: z.literal("branches"),
    branches: z.array(branchSchema).max(SUCCESS_LIMITS.branches),
    fallback: endResultSchema,
  }),
]);

const legacyRedirectSchema = z.object({
  mode: z.literal("redirect"),
  url: httpUrl,
  passParams: z.boolean().default(false),
});

/**
 * La redirección de antes, con lo mismo que sumaba: `submission_id` (el id de la respuesta) y cada UTM con valor.
 * Un parámetro vacío no se pone, igual que antes.
 */
export function pageFromLegacyRedirect(url: string, passParams: boolean): PageResult {
  const params: LinkParam[] = passParams
    ? [
        { key: "submission_id", value: { kind: "var", path: "response.id" } },
        ...UTM_KEYS.filter((k) => (UTM_SHORT as readonly string[]).includes(k.slice(4))).map((k) => ({
          key: k,
          value: { kind: "var", path: `utm.${k.slice(4)}` } as ParamValue,
        })),
      ]
    : [];
  return { kind: "page", dest: "url", url, params };
}

export type SuccessResult = { ok: true; success: SuccessConfig } | { ok: false; error: string };

export function validateSuccess(input: unknown): SuccessResult {
  if (input && typeof input === "object" && (input as { mode?: unknown }).mode === "redirect") {
    const legacy = legacyRedirectSchema.safeParse(input);
    if (!legacy.success) return { ok: false, error: legacy.error.issues[0]?.message ?? "La pantalla de éxito no es válida" };
    return { ok: true, success: { mode: "page", page: pageFromLegacyRedirect(legacy.data.url, legacy.data.passParams) } };
  }
  const parsed = successSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "La pantalla de éxito no es válida" };
  return { ok: true, success: parsed.data as SuccessConfig };
}

/** El mensaje de un modo `message` como resultado (para tratarlo igual que el de un camino). */
export function messageOf(success: Extract<SuccessConfig, { mode: "message" }>): MessageResult {
  const { mode: _mode, ...fields } = success;
  return { kind: "message", ...fields };
}

/** Los ids de los eventos que usa un final (para cargarlos de una vez). */
export function eventIdsOf(success: SuccessConfig): string[] {
  const results: EndResult[] =
    success.mode === "page" ? [success.page] : success.mode === "branches" ? [...success.branches.map((b) => b.result), success.fallback] : [];
  const ids = results.filter((r): r is Extract<PageResult, { dest: "event" }> => r.kind === "page" && r.dest === "event").map((r) => r.eventTypeId);
  return [...new Set(ids.filter(Boolean))];
}

// ── Valores de las variables ─────────────────────────────────────────────────

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface SuccessContext {
  formName: string;
  /** Respuestas ya pasadas a texto, por clave del campo. */
  answers: Record<string, string>;
  submissionId?: string;
  /** El número de respuesta (correlativo del negocio, 00540). */
  number?: number | null;
  /** La puntuación de la encuesta, si tiene. */
  score?: number | null;
  /** Atribución de la visita: de acá salen las UTM. */
  attribution?: Record<string, unknown>;
  /** El contacto vinculado (vacío si el vínculo con contactos está apagado). */
  contact?: { name?: string | null; email?: string | null; phone?: string | null } | null;
}

/** El valor en texto de una variable. Lo que no existe o no tiene valor es "". */
export function variableText(path: string, ctx: SuccessContext): string {
  if (path === "form.name") return ctx.formName ?? "";
  if (path.startsWith("answer.")) {
    const wanted = path.slice("answer.".length).replace(/-/g, "_");
    for (const [key, value] of Object.entries(ctx.answers ?? {})) {
      if (key.replace(/-/g, "_") === wanted) return value ?? "";
    }
    return "";
  }
  if (path === "response.number") return ctx.number != null ? String(ctx.number) : "";
  if (path === "response.id") return ctx.submissionId ?? "";
  if (path === "response.score") return ctx.score != null && Number.isFinite(ctx.score) ? String(ctx.score) : "";
  if (path.startsWith("utm.")) {
    const raw = ctx.attribution?.[`utm_${path.slice(4)}`];
    return typeof raw === "string" ? raw : "";
  }
  if (path.startsWith("contact.")) {
    const value = ctx.contact?.[path.slice("contact.".length) as "name" | "email" | "phone"];
    return typeof value === "string" ? value : "";
  }
  return "";
}

/** Reemplaza cada `{{…}}` por su valor (transformado). Uno desconocido o vacío queda VACÍO. */
export function substituteVariables(template: string, ctx: SuccessContext, transform: (value: string) => string): string {
  return template.replace(TOKEN_RE, (_match, path: string) => {
    if (!isEndVariable(path)) return "";
    const value = variableText(path, ctx);
    return value ? transform(value) : "";
  });
}

/** Solo http(s): lo que quede de un botón después de resolver variables y que no lo sea se descarta. */
export function safeHttp(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

// ── Lo que recibe el navegador ───────────────────────────────────────────────

export interface RenderedSuccess {
  mode: "message" | "redirect";
  title?: string;
  body?: string;
  button?: { label: string; url: string };
  url?: string;
  /** Con `redirect`: si lleva a un evento de la agenda (cambia el texto de «Te estamos llevando…»). */
  target?: "event" | "url";
  /** Con un evento: su nombre, para «Te estamos llevando a elegir día y hora…». */
  eventName?: string;
  /** Solo un contrato con "Descargar contrato" prendido: dónde bajar la copia firmada. */
  download?: { url: string };
}

/**
 * Un mensaje con sus variables resueltas. `escape: true` (por defecto) devuelve texto con HTML escapado, para quien
 * lo vaya a incrustar como HTML. La API de envío usa `escape: false`: React ya escapa los nodos de texto.
 */
export function renderMessage(message: MessageFields, ctx: SuccessContext, options: { escape?: boolean } = {}): RenderedSuccess {
  const escape = options.escape ?? true;
  const text = (value: string) => (escape ? escapeHtml(value) : value);
  const out: RenderedSuccess = {
    mode: "message",
    title: substituteVariables(message.title ?? "", ctx, text),
    body: substituteVariables(message.body ?? "", ctx, text),
  };
  if (message.button) {
    const resolved = substituteVariables(message.button.url, ctx, encodeURIComponent);
    const url = safeHttp(resolved);
    if (url) out.button = { label: text(message.button.label), url };
  }
  return out;
}
