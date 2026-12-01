/**
 * Respuestas parciales (00541): lo que alguien va completando antes de enviar. Puro.
 *
 *   - Qué se guarda: SOLO lo que pasa la misma validación que el envío (`validateSubmission`), sin archivos ni
 *     firma (esos se suben recién al enviar) y sin los ocultos `fixed` (los pone el servidor). Lo que todavía está
 *     mal escrito se descarta: una incompleta nunca guarda basura.
 *   - Cuándo cuenta como «sin terminar»: `abandonAfterMinutes` sin actividad (`forms.partial_settings`).
 *   - Con qué dato se puede crear o vincular el contacto: los mismos del mapeo del formulario (email, teléfono,
 *     WhatsApp, usuarios de redes). Nunca el nombre solo.
 */
import { z } from "zod";
import type { FormField } from "./fields";
import { toLabeledAnswers, validateSubmission, type LabeledAnswer } from "./submission-schema";
import type { ContactHint } from "./contact-mapping";
import type { ContactIdentity } from "@/lib/contacts/identity";

/** El tope del pedido (texto solo, sin archivos). */
export const PARTIAL_MAX_BYTES = 64 * 1024;

export const partialPayloadSchema = z.object({
  session_id: z.string().uuid(),
  version_id: z.string().uuid().optional(),
  answers: z.record(z.string(), z.unknown()),
  last_field_key: z.string().max(60).optional(),
  step_index: z.number().int().min(0).max(500).optional(),
  // Las preguntas que la visita VIO (métricas por pregunta): solo claves, nunca valores.
  seen_fields: z.array(z.string().min(1).max(60)).max(200).optional(),
  honeypot: z.string().max(500).optional(),
  attribution: z.unknown().optional(),
  client_meta: z
    .object({
      timezone: z.string().max(64).optional(),
      locale: z.string().max(35).optional(),
      screen: z.string().max(30).optional(),
    })
    .optional(),
  origin: z.enum(["public_page", "embed", "site"]).optional(),
  site_path: z.string().max(300).optional(),
});

export type PartialPayload = z.infer<typeof partialPayloadSchema>;

/** Las respuestas que se guardan, con etiqueta (igual que una enviada), y cuántas son. */
export function partialAnswers(
  fields: FormField[],
  answers: Record<string, unknown>,
  options: { defaultCountry?: string | null } = {},
): { values: Record<string, unknown>; labeled: Record<string, LabeledAnswer>; count: number } {
  const result = validateSubmission(fields, answers, { defaultCountry: options.defaultCountry });
  const values: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.type === "file") continue;
    if (field.type === "hidden" && field.hidden?.source === "fixed") continue;
    if (!(field.key in result.values)) continue;
    values[field.key] = result.values[field.key];
  }
  const counted = fields.filter((f) => f.type !== "hidden" && f.key in values).length;
  return { values, labeled: toLabeledAnswers(fields, values), count: counted };
}

/**
 * Qué preguntas vio y cuáles completó la visita (métricas por pregunta). Solo claves de preguntas con interfaz (un
 * oculto no cuenta) que existen en la versión; una completada cuenta también como vista.
 */
export function seenAndAnswered(fields: FormField[], seenRaw: string[] | undefined, values: Record<string, unknown>): { seen: string[]; answered: string[] } {
  const visibleKeys = fields.filter((f) => f.type !== "hidden").map((f) => f.key);
  const answered = visibleKeys.filter((key) => key in values);
  const claimed = new Set(seenRaw ?? []);
  const seen = visibleKeys.filter((key) => claimed.has(key) || answered.includes(key));
  return { seen, answered };
}

/** La unión de dos listas de claves, sin repetir y en el orden en que aparecen. */
export function unionKeys(a: readonly string[] | null | undefined, b: readonly string[] | null | undefined): string[] {
  return [...new Set([...(a ?? []), ...(b ?? [])])];
}

/** La última pregunta respondida (en el orden del formulario) o la que mandó el navegador si existe. */
export function lastFieldKey(fields: FormField[], values: Record<string, unknown>, claimed?: string): string | null {
  if (claimed && fields.some((f) => f.key === claimed)) return claimed;
  let last: string | null = null;
  for (const field of fields) if (field.type !== "hidden" && field.key in values) last = field.key;
  return last;
}

// ── Cuándo cuenta como «sin terminar» ───────────────────────────────────────

export const ABANDON_MINUTE_OPTIONS = [15, 30, 60, 120, 1440] as const;
export type AbandonMinutes = (typeof ABANDON_MINUTE_OPTIONS)[number];
export const DEFAULT_ABANDON_MINUTES: AbandonMinutes = 30;

export interface PartialSettings {
  abandonAfterMinutes: AbandonMinutes;
}

export function isAbandonMinutes(value: unknown): value is AbandonMinutes {
  return typeof value === "number" && (ABANDON_MINUTE_OPTIONS as readonly number[]).includes(value);
}

export function parsePartialSettings(raw: unknown): PartialSettings {
  const minutes = raw && typeof raw === "object" ? (raw as { abandonAfterMinutes?: unknown }).abandonAfterMinutes : undefined;
  return { abandonAfterMinutes: isAbandonMinutes(minutes) ? minutes : DEFAULT_ABANDON_MINUTES };
}

export const ABANDON_MINUTE_LABELS: Record<AbandonMinutes, string> = {
  15: "15 minutos",
  30: "30 minutos",
  60: "1 hora",
  120: "2 horas",
  1440: "24 horas",
};

export function abandonDueAt(updatedAt: Date, minutes: number): Date {
  return new Date(updatedAt.getTime() + minutes * 60_000);
}

export type AbandonDecision = { kind: "skip" } | { kind: "wait"; until: Date } | { kind: "abandon" };

/**
 * Qué hace el chequeo de abandono con una incompleta: si ya terminó o ya se dio por abandonada, nada; si tuvo
 * actividad hace menos de `minutes`, esperar a que se cumpla; si no, darla por abandonada.
 */
export function abandonDecision(args: { status: string; updatedAt: Date; now: Date; minutes: number }): AbandonDecision {
  if (args.status !== "in_progress") return { kind: "skip" };
  const due = abandonDueAt(args.updatedAt, args.minutes);
  return args.now.getTime() >= due.getTime() ? { kind: "abandon" } : { kind: "wait", until: due };
}

/** La identidad para la regla única de contactos, a partir del mapeo. Sin el nombre: un nombre solo no identifica. */
export function identityFromHint(hint: Pick<ContactHint, "email" | "phone" | "whatsapp_phone" | "social">): ContactIdentity {
  const social = hint.social ?? {};
  return {
    email: hint.email ?? null,
    phone: hint.phone ?? null,
    whatsapp_phone: hint.whatsapp_phone ?? null,
    instagram: social.instagram ?? null,
    tiktok: social.tiktok ?? null,
    x: social.x ?? null,
    linkedin: social.linkedin ?? null,
    facebook: social.facebook ?? null,
  };
}

/** Lo que el contacto NUEVO recibe además de la identidad (nombre y país), como en un envío. */
export function contactDefaultsFromHint(hint: Pick<ContactHint, "display_name" | "country">): Record<string, unknown> {
  return {
    ...(hint.display_name ? { display_name: hint.display_name } : {}),
    ...(hint.country ? { country: hint.country } : {}),
  };
}
