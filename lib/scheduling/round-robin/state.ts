/**
 * Cuántas reuniones lleva cada participante de un rotatorio (RR-04 y RR-05).
 *
 * Gemela de `private.round_robin_state` (00557), con los mismos casos (`state.cases.json`).
 *
 * - Cuentan las reuniones DE ESTE evento, en cualquier estado salvo cancelado, en el día en
 *   que se agendaron (`created_at`), dentro del período del evento y en la zona del negocio.
 * - El punto de partida se suma solo mientras dura el período en que se fijó.
 * - `lastAt` es la última reunión (no cancelada) que recibió, de cualquier fecha: el desempate
 *   «más tiempo sin recibir una».
 */

import { addDays, dateInTz, startOfDayUtc, weekdayInTz } from "@/lib/scheduling/time/tz";
import type { RoundRobinPeriod, RoundRobinSettings } from "./settings";

export interface RoundRobinRow {
  host_user_id: string;
  created_at: string;
  status_group: string;
}

export interface ParticipantState {
  /** Reales + punto de partida vigente: el número con el que se reparte. */
  count: number;
  real: number;
  bonus: number;
  lastAt: string | null;
}

export type RoundRobinState = Record<string, ParticipantState>;

const DAY_MS = 24 * 60 * 60 * 1000;

/** El inicio del período de conteo. */
export function periodStart(period: RoundRobinPeriod, now: Date, tz: string): Date {
  if (period === "last_7_days") return new Date(now.getTime() - 7 * DAY_MS);
  if (period === "last_30_days") return new Date(now.getTime() - 30 * DAY_MS);
  const today = dateInTz(now, tz);
  if (period === "month") return startOfDayUtc(`${today.slice(0, 8)}01`, tz);
  // Semana de lunes a domingo.
  const back = (weekdayInTz(now, tz) + 6) % 7;
  return startOfDayUtc(addDays(today, -back), tz);
}

export function roundRobinState(settings: Pick<RoundRobinSettings, "period" | "participants">, rows: RoundRobinRow[], now: Date, tz: string): RoundRobinState {
  const start = periodStart(settings.period, now, tz).getTime();
  const nowMs = now.getTime();
  const out: RoundRobinState = {};
  for (const p of settings.participants) {
    const uid = p.user_id.toLowerCase();
    let real = 0;
    let last: number | null = null;
    for (const r of rows) {
      if (r.host_user_id.toLowerCase() !== uid || r.status_group === "cancelled") continue;
      const at = Date.parse(r.created_at);
      if (at > nowMs) continue;
      if (at >= start) real++;
      if (last === null || at > last) last = at;
    }
    const bonusAt = p.start_bonus_at ? Date.parse(p.start_bonus_at) : null;
    const rolling = settings.period === "last_7_days" || settings.period === "last_30_days";
    const bonusActive =
      p.start_bonus > 0 && bonusAt !== null && bonusAt <= nowMs && (rolling ? bonusAt > start : bonusAt >= start);
    const bonus = bonusActive ? p.start_bonus : 0;
    out[uid] = { count: real + bonus, real, bonus, lastAt: last === null ? null : new Date(last).toISOString() };
  }
  return out;
}
