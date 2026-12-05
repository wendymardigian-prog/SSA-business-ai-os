// @plantilla-quitar(servicios)
/**
 * Las variables del servicio de un cliente para los mensajes (`{{service.*}}` en automatizaciones, secuencias, broadcasts
 * y el email de la copia del contrato; `{{servicio.*}}` en el texto del contrato). PURO: sin base ni red.
 *
 * - `pickCurrentService`: de qué servicio se toman los datos cuando el mensaje no viene de un servicio puntual.
 * - `serviceEndFromDuration`: la fecha de fin con la duración de la variante, para una venta que todavía no tiene
 *   servicio (el contrato se firma antes de que exista). Gemela de `app_servicio.svc_create_service` (00547).
 * - `serviceDaysLeft`, `serviceStatusLabel`, `serviceDurationText`: los textos que ve el cliente.
 *
 * Las fechas legibles («3 de diciembre de 2026») son fechas civiles: no pasan por ninguna zona horaria.
 */

import { addDays, addMonths } from "./engine-rules";
import { longDate } from "./certificate";
import { describeDuration } from "@/lib/catalog/variants";

export interface ServiceCandidate {
  id: string;
  status: string;
  created_at: string | null;
}

/**
 * El servicio vigente de una persona: el activo o pausado más reciente; si no tiene, el que espera confirmación; si
 * tampoco, el último terminado. Cancelados y renovados (reemplazados por otro) nunca. A igual estado gana el de
 * `created_at` más reciente (la misma regla que `resolveServiceForFlow`). Casos en `current-service.cases.json`.
 */
export function pickCurrentService<T extends ServiceCandidate>(services: readonly T[]): T | null {
  const tiers: ReadonlyArray<ReadonlyArray<string>> = [["active", "paused"], ["pending_confirmation"], ["completed"]];
  for (const tier of tiers) {
    const inTier = services.filter((s) => tier.includes(s.status));
    if (inTier.length === 0) continue;
    return [...inTier].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))[0];
  }
  return null;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * La fecha de fin con la duración de la variante. Gemela de `svc_create_service` (00547, el bloque de `v_ends`):
 * días → inicio + N − 1; semanas → inicio + 7N − 1; meses → inicio + N meses − 1; de por vida (o sin duración) → null.
 * Casos en `service-end.cases.json`: si cambia la regla de la base, cambia acá y se suma el caso.
 */
export function serviceEndFromDuration(start: string | null | undefined, type: string | null | undefined, value: number | null | undefined): string | null {
  if (!start || !ISO_DATE.test(start.slice(0, 10))) return null;
  const day = start.slice(0, 10);
  const n = typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : null;
  if (!n) return null;
  switch (type) {
    case "days":
      return addDays(day, n - 1);
    case "weeks":
      return addDays(day, 7 * n - 1);
    case "months":
      return addDays(addMonths(day, n), -1);
    default:
      return null;
  }
}

/** Cuántos días faltan hasta la fecha de fin (incluida la de hoy: el último día da 0). Nunca negativo; sin fin, null. */
export function serviceDaysLeft(endsOn: string | null | undefined, today: string | null | undefined): number | null {
  if (!endsOn || !today || !ISO_DATE.test(endsOn.slice(0, 10)) || !ISO_DATE.test(today.slice(0, 10))) return null;
  const end = Date.parse(`${endsOn.slice(0, 10)}T00:00:00Z`);
  const now = Date.parse(`${today.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(end) || Number.isNaN(now)) return null;
  return Math.max(0, Math.round((end - now) / 86_400_000));
}

const STATUS_LABELS: Record<string, string> = {
  pending_confirmation: "Por confirmar",
  active: "Activo",
  paused: "Pausado",
  completed: "Terminado",
  cancelled: "Cancelado",
  renewed: "Renovado",
};

/** El estado en palabras, como lo lee un cliente. Uno desconocido, vacío. */
export function serviceStatusLabel(status: string | null | undefined): string {
  return (status && STATUS_LABELS[status]) || "";
}

/** «6 meses», «3 semanas», «De por vida». Sin duración conocida, vacío (nunca «—» adentro de un mensaje). */
export function serviceDurationText(type: string | null | undefined, value: number | null | undefined): string {
  if (!type) return "";
  const text = describeDuration(type, value);
  return text === "—" ? "" : text;
}

/** «3 de diciembre de 2026», o vacío. */
export function serviceDateText(day: string | null | undefined): string {
  return longDate(day ?? null) ?? "";
}

/** La fecha civil de hoy en una zona IANA (la del negocio). Una zona inválida cae a UTC. */
export function todayIn(timeZone: string | null | undefined, now: Date = new Date()): string {
  const format = (tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  try {
    return format(timeZone || "UTC");
  } catch {
    return format("UTC");
  }
}
