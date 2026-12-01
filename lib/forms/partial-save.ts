/**
 * Guardar lo que alguien va completando (00541). Mismo patrón que el envío: recibe puertos (base, topes, cola) y
 * los tests le pasan unos simulados. SOLO servidor.
 *
 * Orden: tope por IP → formulario publicado → forma del pedido → honeypot (se ignora en silencio) → validación
 * (lo inválido se descarta, no frena) → guardar → agendar el chequeo de «sin terminar».
 *
 * Nunca responde un error con datos: el navegador solo necesita saber si se guardó. Nunca loguea respuestas, la
 * URL ni la IP.
 */
import { countryFromTimezone } from "@/lib/scheduling/phone-countries";
import type { LimitResult, LimitSpec } from "@/lib/antispam/rate-limit";
import { applyHiddenSources, buildAttribution, type LoadedForm } from "./submit";
import { lastFieldKey, partialAnswers, partialPayloadSchema, seenAndAnswered } from "./partial";
import { normalizeSitePath } from "./site-submit";
import type { LabeledAnswer } from "./submission-schema";

export const PARTIAL_LIMITS = {
  /** Guardados por IP y hora: cada campo que se completa es uno, y una oficina comparte IP. */
  perIpPerHour: 600,
  /** Guardados de una misma visita por hora. */
  perSessionPerHour: 300,
} as const;

const HOUR_MS = 60 * 60 * 1000;

export interface PartialRow {
  workspaceId: string;
  formId: string;
  versionId: string;
  sessionId: string;
  answers: Record<string, LabeledAnswer>;
  answeredCount: number;
  /** Las preguntas que vio y las que completó (métricas por pregunta). El puerto las UNE con lo que ya había. */
  seenFields: string[];
  answeredFields: string[];
  lastFieldKey: string | null;
  stepIndex: number | null;
  attribution: Record<string, unknown>;
  meta: Record<string, unknown>;
}

export interface PartialPorts {
  limit(spec: LimitSpec): Promise<LimitResult>;
  limitKeys: { ip(ip: string): string; session(formId: string, sessionId: string): string };
  hashIp(ip: string): string;
  loadForm(slug: string): Promise<LoadedForm | null>;
  /** `completed` si esa visita ya envió (no se vuelve a escribir); si no, guarda y devuelve el id de la fila. */
  save(row: PartialRow): Promise<{ ok: true; id: string } | { ok: false; reason: "completed" | "failed" }>;
  /** Agenda (o deja como está) el chequeo de «sin terminar» de esa fila. No lanza. */
  scheduleAbandonCheck(input: { partialId: string; formId: string; minutes: number }): Promise<void>;
  /** Los minutos sin actividad que cuentan como «sin terminar» para ese formulario. */
  abandonMinutes(formId: string): Promise<number>;
}

export interface PartialInput {
  slug: string;
  ip: string;
  userAgent: string | null;
  cookieHeader: string | null;
  payload: unknown;
}

export type PartialOutcome =
  | { status: 204; result: "saved" | "ignored" | "completed" | "empty" }
  | { status: 400 | 404 | 409 | 429 | 500; result: string };

export async function savePartial(ports: PartialPorts, input: PartialInput): Promise<PartialOutcome> {
  const ipLimit = await ports.limit({ key: ports.limitKeys.ip(input.ip), max: PARTIAL_LIMITS.perIpPerHour, windowMs: HOUR_MS });
  if (!ipLimit.allowed) return { status: 429, result: "rate_limited" };

  const form = await ports.loadForm(input.slug);
  if (!form) return { status: 404, result: "unavailable" };

  const parsed = partialPayloadSchema.safeParse(input.payload);
  if (!parsed.success) return { status: 400, result: "invalid_request" };
  const payload = parsed.data;

  // Un bot que llenó el campo trampa: «guardado», sin guardar nada.
  if (payload.honeypot && payload.honeypot.trim() !== "") return { status: 204, result: "ignored" };
  // Una pestaña con una versión vieja abierta: no se guarda con preguntas que ya no son las de ahora. Al enviar
  // pasa lo de siempre (409 y recargar, conservando lo escrito en el navegador).
  if (payload.version_id && payload.version_id !== form.versionId) return { status: 409, result: "form_changed" };

  const sessionLimit = await ports.limit({ key: ports.limitKeys.session(form.id, payload.session_id), max: PARTIAL_LIMITS.perSessionPerHour, windowMs: HOUR_MS });
  if (!sessionLimit.allowed) return { status: 429, result: "rate_limited" };

  const attribution = buildAttribution(payload, input.cookieHeader);
  const answersIn = applyHiddenSources(form.fields, payload.answers, attribution);
  const defaultCountry = countryFromTimezone(payload.client_meta?.timezone) ?? countryFromTimezone(form.workspaceTimezone) ?? null;
  const { values, labeled, count } = partialAnswers(form.fields, answersIn, { defaultCountry });
  const { seen, answered } = seenAndAnswered(form.fields, payload.seen_fields, values);
  // Ni vio ni respondió nada (solo ocultos de la URL): no se crea una fila. Una visita que solo VIO preguntas sí
  // (para el abandono por pregunta), pero no cuenta como incompleta ni agenda «sin terminar».
  if (count === 0 && seen.length === 0) return { status: 204, result: "empty" };

  const origin = payload.origin ?? "public_page";
  const saved = await ports.save({
    workspaceId: form.workspaceId,
    formId: form.id,
    versionId: form.versionId,
    sessionId: payload.session_id,
    answers: labeled,
    answeredCount: count,
    seenFields: seen,
    answeredFields: answered,
    lastFieldKey: lastFieldKey(form.fields, values, payload.last_field_key),
    stepIndex: payload.step_index ?? null,
    attribution,
    meta: {
      ip_hash: ports.hashIp(input.ip),
      user_agent: input.userAgent ? input.userAgent.slice(0, 300) : null,
      origin,
      ...(origin === "site" && normalizeSitePath(payload.site_path) ? { site_path: normalizeSitePath(payload.site_path) } : {}),
      timezone: payload.client_meta?.timezone ?? null,
      locale: payload.client_meta?.locale ?? null,
    },
  });
  if (!saved.ok) return saved.reason === "completed" ? { status: 204, result: "completed" } : { status: 500, result: "failed" };

  if (count > 0) await ports.scheduleAbandonCheck({ partialId: saved.id, formId: form.id, minutes: await ports.abandonMinutes(form.id) });
  return { status: 204, result: "saved" };
}
