/**
 * Las reglas y los participantes de un evento rotatorio (`event_types.round_robin`).
 *
 * Gemela de `public.round_robin_settings_problems` (00557): las dos devuelven los mismos
 * códigos para la misma entrada (`settings.cases.json`, corre en vitest y en
 * scripts/verify-round-robin.mjs). Si se cambia una regla, se cambian las dos y se suma el caso.
 *
 * Puro: lo importa también el navegador (el editor del evento).
 */

export type RoundRobinMode = "equal" | "priority";
export type RoundRobinPeriod = "week" | "last_7_days" | "month" | "last_30_days";
export type RoundRobinOnReschedule = "same_host" | "redistribute";
export type RoundRobinExistingOwner = "ignore" | "prefer" | "only";
export type RoundRobinOwnerRole = "vendedor" | "setter";

export interface RoundRobinParticipant {
  user_id: string;
  /** 1 es la más alta, 9 la más baja. */
  priority: number;
  active: boolean;
  /** Tope propio; null = el del evento. */
  max_per_day: number | null;
  max_per_week: number | null;
  /** Punto de partida (RR-05): se suma a las reuniones reales mientras dura el período en que se fijó. */
  start_bonus: number;
  start_bonus_at: string | null;
}

export interface RoundRobinSettings {
  v: 1;
  mode: RoundRobinMode;
  max_lead: number;
  period: RoundRobinPeriod;
  on_reschedule: RoundRobinOnReschedule;
  existing_owner: RoundRobinExistingOwner;
  owner_role: RoundRobinOwnerRole;
  participants: RoundRobinParticipant[];
}

export const ROUND_ROBIN_MODES: readonly RoundRobinMode[] = ["equal", "priority"];
export const ROUND_ROBIN_PERIODS: readonly RoundRobinPeriod[] = ["week", "last_7_days", "month", "last_30_days"];
export const ROUND_ROBIN_ON_RESCHEDULE: readonly RoundRobinOnReschedule[] = ["same_host", "redistribute"];
export const ROUND_ROBIN_EXISTING_OWNER: readonly RoundRobinExistingOwner[] = ["ignore", "prefer", "only"];
export const ROUND_ROBIN_OWNER_ROLES: readonly RoundRobinOwnerRole[] = ["vendedor", "setter"];

export const MAX_LEAD_MIN = 1;
export const MAX_LEAD_MAX = 20;
export const PRIORITY_MIN = 1;
export const PRIORITY_MAX = 9;
export const DEFAULT_PRIORITY = 5;
export const MAX_PARTICIPANTS = 50;
export const PARTICIPANT_MAX_PER_DAY = 100;
export const PARTICIPANT_MAX_PER_WEEK = 500;

/** Las reglas con las que nace un rotatorio (los valores por defecto del doc). */
export function defaultRoundRobinSettings(mode: RoundRobinMode = "equal"): RoundRobinSettings {
  return {
    v: 1,
    mode,
    max_lead: 3,
    period: "month",
    on_reschedule: "same_host",
    existing_owner: "prefer",
    owner_role: "vendedor",
    participants: [],
  };
}

export function newParticipant(userId: string, priority = DEFAULT_PRIORITY): RoundRobinParticipant {
  return { user_id: userId.toLowerCase(), priority, active: true, max_per_day: null, max_per_week: null, start_bonus: 0, start_bonus_at: null };
}

const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function intIn(v: unknown, lo: number, hi: number): boolean {
  return typeof v === "number" && Number.isFinite(v) && Math.floor(v) === v && v >= lo && v <= hi;
}

function oneOf(v: unknown, list: readonly string[]): boolean {
  return typeof v === "string" && list.includes(v);
}

/** Los códigos de lo que está mal, ordenados y sin repetir. Vacío = válida. */
export function roundRobinSettingsProblems(value: unknown, options: { strictIds?: boolean } = {}): string[] {
  const strictIds = options.strictIds ?? true;
  if (!isObject(value)) return ["not_object"];
  const problems = new Set<string>();
  if (value.v !== 1) problems.add("version");
  if (!oneOf(value.mode, ROUND_ROBIN_MODES)) problems.add("mode");
  if (!intIn(value.max_lead, MAX_LEAD_MIN, MAX_LEAD_MAX)) problems.add("max_lead");
  if (!oneOf(value.period, ROUND_ROBIN_PERIODS)) problems.add("period");
  if (!oneOf(value.on_reschedule, ROUND_ROBIN_ON_RESCHEDULE)) problems.add("on_reschedule");
  if (!oneOf(value.existing_owner, ROUND_ROBIN_EXISTING_OWNER)) problems.add("existing_owner");
  if (!oneOf(value.owner_role, ROUND_ROBIN_OWNER_ROLES)) problems.add("owner_role");

  if (!Array.isArray(value.participants)) {
    problems.add("participants");
  } else {
    if (value.participants.length > MAX_PARTICIPANTS) problems.add("too_many");
    const seen = new Set<string>();
    for (const item of value.participants) {
      if (!isObject(item)) {
        problems.add("participant");
        continue;
      }
      const uid = item.user_id;
      if (typeof uid !== "string" || uid.trim() === "" || (strictIds && !UUID_RE.test(uid))) problems.add("participant");
      else if (seen.has(uid.toLowerCase())) problems.add("duplicate");
      else seen.add(uid.toLowerCase());

      if (!intIn(item.priority, PRIORITY_MIN, PRIORITY_MAX)) problems.add("priority");
      if (typeof item.active !== "boolean") problems.add("active");
      if (item.max_per_day !== undefined && item.max_per_day !== null && !intIn(item.max_per_day, 1, PARTICIPANT_MAX_PER_DAY)) problems.add("max_per_day");
      if (item.max_per_week !== undefined && item.max_per_week !== null && !intIn(item.max_per_week, 1, PARTICIPANT_MAX_PER_WEEK)) problems.add("max_per_week");
      if (!intIn(item.start_bonus, 0, 100_000)) problems.add("start_bonus");
      if (item.start_bonus_at !== undefined && item.start_bonus_at !== null && (typeof item.start_bonus_at !== "string" || !TS_RE.test(item.start_bonus_at))) {
        problems.add("start_bonus_at");
      }
    }
  }
  return [...problems].sort();
}

/** La columna leída de la base: null si no es un rotatorio válido (nunca debería pasar: la base lo exige). */
export function parseRoundRobin(value: unknown): RoundRobinSettings | null {
  // Lo que viene de la base ya pasó el CHECK (con ids de verdad): al leer no se vuelve a exigir el formato del id.
  if (roundRobinSettingsProblems(value, { strictIds: false }).length > 0) return null;
  const v = value as RoundRobinSettings;
  return {
    ...v,
    participants: v.participants.map((p) => ({
      ...p,
      user_id: p.user_id.toLowerCase(),
      max_per_day: p.max_per_day ?? null,
      max_per_week: p.max_per_week ?? null,
      start_bonus_at: p.start_bonus_at ?? null,
    })),
  };
}

/** Todos los participantes de la columna (activos o no); vacío si no es un rotatorio válido. */
export function roundRobinParticipantIds(value: unknown): string[] {
  return parseRoundRobin(value)?.participants.map((p) => p.user_id) ?? [];
}

export function activeParticipants(settings: RoundRobinSettings): RoundRobinParticipant[] {
  return settings.participants.filter((p) => p.active);
}

/** Textos para la pantalla. */
export const MODE_LABEL: Record<RoundRobinMode, string> = {
  equal: "Por igual",
  priority: "Por prioridad",
};

export const MODE_HELP: Record<RoundRobinMode, string> = {
  equal: "Las reuniones se reparten parejo: nadie se escapa más de la ventaja máxima de quien menos tiene.",
  priority: "Siempre gana la persona de mayor prioridad que esté libre en ese horario, sin tope.",
};

export const PERIOD_LABEL: Record<RoundRobinPeriod, string> = {
  week: "Semana en curso",
  last_7_days: "Últimos 7 días",
  month: "Mes en curso",
  last_30_days: "Últimos 30 días",
};

/** Cómo se nombra el período en una frase: «este mes», «esta semana». */
export const PERIOD_PHRASE: Record<RoundRobinPeriod, string> = {
  week: "esta semana",
  last_7_days: "en los últimos 7 días",
  month: "este mes",
  last_30_days: "en los últimos 30 días",
};

export const ON_RESCHEDULE_LABEL: Record<RoundRobinOnReschedule, string> = {
  same_host: "Con la misma persona",
  redistribute: "Volver a repartir",
};

export const EXISTING_OWNER_LABEL: Record<RoundRobinExistingOwner, string> = {
  ignore: "Da igual",
  prefer: "A él si está libre",
  only: "Solo sus horarios",
};

export const OWNER_ROLE_LABEL: Record<RoundRobinOwnerRole, string> = {
  vendedor: "El vendedor del contacto",
  setter: "El setter del contacto",
};
