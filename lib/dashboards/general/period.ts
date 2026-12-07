/**
 * Dashboard General: el período elegido, pasado a días civiles en la zona de
 * quien mira, con el anterior de igual largo y la ventana de vencimientos.
 *
 * Puro. «Este mes» mira los vencimientos del mes ENTERO (lo que vence el 30
 * también es del período, aunque hoy sea 23), como en el diseño.
 */

import { civilDate } from "@/lib/dates";
import { previousPeriod, type PeriodPreset, type ResolvedPeriod } from "@/lib/dashboards/period";
import { addDays, monthEnd, rangeLabel, weekStart } from "./buckets";
import type { GeneralPeriod } from "./types";

const day = (iso: string, tz: string) => {
  const c = civilDate(new Date(iso), tz);
  return `${c.year}-${String(c.month).padStart(2, "0")}-${String(c.day).padStart(2, "0")}`;
};

export function generalPeriod(preset: PeriodPreset | null, custom: boolean, range: ResolvedPeriod, now: Date, tz: string): GeneralPeriod {
  const today = day(now.toISOString(), tz);
  const fromDay = range.from ? day(range.from, tz) : null;
  const toDay = range.to ? day(range.to, tz) : today;
  const prev = previousPeriod(range, now);
  const prevFromDay = prev.from ? day(prev.from, tz) : null;
  const prevToDay = prev.to ? day(prev.to, tz) : null;

  let dueTo = toDay;
  if (!custom && range.to === null) {
    if (preset === "este-mes") dueTo = monthEnd(today);
    else if (preset === "esta-semana") dueTo = addDays(weekStart(today), 6);
    else if (preset === "este-ano") dueTo = `${today.slice(0, 4)}-12-31`;
  }

  return {
    fromDay,
    toDay,
    today,
    prevFromDay,
    prevToDay,
    dueFrom: fromDay,
    dueTo,
    fromIso: range.from,
    toIso: range.to ?? now.toISOString(),
    label: fromDay ? rangeLabel(fromDay, toDay) : "Todo el historial",
    prevLabel: prevFromDay && prevToDay ? rangeLabel(prevFromDay, prevToDay) : null,
  };
}
