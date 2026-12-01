/**
 * Cuándo es una reunión, dicho como lo diría una persona: «hoy a las 15:00», «mañana a las 10:30» o «el jueves 3/12 a las
 * 15:00». En la zona que se pasa (la de quien atiende) y contra `now`. PURO.
 *
 * Lo usa `{{booking.when_host}}` (el aviso por WhatsApp a quien atiende cuando entra una agenda). Se cuenta por día CIVIL
 * en esa zona, no por 24 h: una reunión a las 00:30 de mañana es «mañana» aunque falten 40 minutos.
 */

function civilParts(date: Date, tz: string): { y: number; m: number; d: number; weekday: string; time: string } {
  const parts = new Intl.DateTimeFormat("es", {
    timeZone: tz,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { y: Number(get("year")), m: Number(get("month")), d: Number(get("day")), weekday: get("weekday"), time: `${get("hour")}:${get("minute")}` };
}

/** Días civiles entre dos fechas (a - b), sin importar la hora. */
function civilDayDiff(a: { y: number; m: number; d: number }, b: { y: number; m: number; d: number }): number {
  return Math.round((Date.UTC(a.y, a.m - 1, a.d) - Date.UTC(b.y, b.m - 1, b.d)) / 86_400_000);
}

export function relativeWhen(startAt: Date | string, tz: string, now: Date = new Date()): string {
  const start = typeof startAt === "string" ? new Date(startAt) : startAt;
  if (Number.isNaN(start.getTime())) return "";
  let zone = tz;
  try {
    new Intl.DateTimeFormat("es", { timeZone: zone });
  } catch {
    zone = "UTC";
  }
  const when = civilParts(start, zone);
  const today = civilParts(now, zone);
  const diff = civilDayDiff(when, today);
  if (diff === 0) return `hoy a las ${when.time}`;
  if (diff === 1) return `mañana a las ${when.time}`;
  return `el ${when.weekday} ${when.d}/${when.m} a las ${when.time}`;
}
