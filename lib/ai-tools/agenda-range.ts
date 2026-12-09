import { civilDate, endOfDay, startOfDay } from "@/lib/dates";

/**
 * Las fechas de «Ver la agenda» del asistente (lib/ai-tools/registry.ts). Pura.
 *
 * Una reunión tiene dos fechas: cuándo es (`start_at`) y cuándo se agendó (`created_at`). La herramienta busca por una
 * u otra, en días de la zona de quien pregunta, y devuelve las dos ya escritas en esa zona: así el modelo no convierte
 * desde UTC (antes respondía «14:45 UTC»).
 */

export type AgendaDateField = "reunion" | "creacion";

export const AGENDA_LIMIT = 50;

export type AgendaRange = {
  column: "start_at" | "created_at";
  gte: string | null;
  lte: string | null;
  ascending: boolean;
};

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** La zona de la persona, o UTC si no es válida: una zona mal guardada nunca tumba la herramienta. */
export function safeTimeZone(timeZone: string | null | undefined): string {
  if (!timeZone) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(0);
    return timeZone;
  } catch {
    return "UTC";
  }
}

function parseDay(raw: string): { year: number; month: number; day: number } | null {
  if (!DATE_ONLY.test(raw)) return null;
  const [year, month, day] = raw.split("-").map(Number);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null;
  return { year, month, day };
}

/**
 * Arma el rango a consultar. Sin fechas y por reunión: lo de siempre (desde hace 24 h en adelante). Sin fechas y por
 * creación: lo agendado hoy. Con solo `desde`, hasta el final de hoy; con solo `hasta`, sin inicio.
 */
export function agendaRange(
  input: { fecha_por?: AgendaDateField; desde?: string; hasta?: string },
  timeZone: string,
  now: Date = new Date(),
): { ok: true; range: AgendaRange } | { ok: false; error: string } {
  const tz = safeTimeZone(timeZone);
  const byCreation = input.fecha_por === "creacion";
  const column = byCreation ? "created_at" : "start_at";
  const ascending = !byCreation;

  if (!input.desde && !input.hasta) {
    if (!byCreation) return { ok: true, range: { column, gte: new Date(now.getTime() - 24 * 3_600_000).toISOString(), lte: null, ascending } };
    const today = civilDate(now, tz);
    return {
      ok: true,
      range: { column, gte: startOfDay(today.year, today.month, today.day, tz).toISOString(), lte: endOfDay(today.year, today.month, today.day, tz).toISOString(), ascending },
    };
  }

  const from = input.desde ? parseDay(input.desde) : null;
  const to = input.hasta ? parseDay(input.hasta) : null;
  if (input.desde && !from) return { ok: false, error: `La fecha «desde» (${input.desde}) no es válida. Usá AAAA-MM-DD.` };
  if (input.hasta && !to) return { ok: false, error: `La fecha «hasta» (${input.hasta}) no es válida. Usá AAAA-MM-DD.` };

  const gte = from ? startOfDay(from.year, from.month, from.day, tz) : null;
  let lte: Date | null = null;
  if (to) lte = endOfDay(to.year, to.month, to.day, tz);
  else {
    const today = civilDate(now, tz);
    lte = endOfDay(today.year, today.month, today.day, tz);
  }
  if (gte && lte && gte.getTime() > lte.getTime()) return { ok: false, error: "La fecha «desde» es posterior a «hasta»." };

  return { ok: true, range: { column, gte: gte?.toISOString() ?? null, lte: lte.toISOString(), ascending } };
}

/** «lun 8/12/2026 14:45», en la zona dada. */
export function formatAgendaInstant(iso: string | null | undefined, timeZone: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: safeTimeZone(timeZone),
    weekday: "short",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

/** Suma a cada fila la reunión y la fecha en que se agendó, escritas en la zona de quien pregunta. */
export function withLocalTimes<T extends { start_at?: string | null; created_at?: string | null }>(
  rows: readonly T[],
  timeZone: string,
): Array<T & { inicio_local: string | null; agendada_local: string | null }> {
  return rows.map((r) => ({ ...r, inicio_local: formatAgendaInstant(r.start_at, timeZone), agendada_local: formatAgendaInstant(r.created_at, timeZone) }));
}
