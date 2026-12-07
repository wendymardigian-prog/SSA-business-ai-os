/**
 * El motivo de una asignación (RR-11): lo que `book_round_robin` guarda en
 * `bookings.metadata.round_robin` y la frase que lee el equipo.
 *
 * Se guarda la regla y los números, nunca nombres: la frase se arma al mostrarla. Puro: lo usan
 * la lista de la Agenda y el panel de la reunión.
 */

import { PERIOD_PHRASE, type RoundRobinMode, type RoundRobinPeriod } from "./settings";

export type AssignmentHow = "rule" | "owner" | "same_host" | "fallback" | "manual";

export interface RoundRobinMeta {
  v: 1;
  how: AssignmentHow;
  rule: string;
  mode: RoundRobinMode;
  period: RoundRobinPeriod;
  count: number;
  priority: number | null;
  candidates?: Array<{ user_id: string; count: number; priority: number | null }>;
}

const HOWS: readonly AssignmentHow[] = ["rule", "owner", "same_host", "fallback", "manual"];

export function readRoundRobinMeta(metadata: unknown): RoundRobinMeta | null {
  if (typeof metadata !== "object" || metadata === null) return null;
  const raw = (metadata as Record<string, unknown>).round_robin;
  if (typeof raw !== "object" || raw === null) return null;
  const m = raw as Record<string, unknown>;
  if (m.v !== 1 || typeof m.how !== "string" || !HOWS.includes(m.how as AssignmentHow)) return null;
  return {
    v: 1,
    how: m.how as AssignmentHow,
    rule: typeof m.rule === "string" ? m.rule : "",
    mode: m.mode === "priority" ? "priority" : "equal",
    period: (typeof m.period === "string" && m.period in PERIOD_PHRASE ? m.period : "month") as RoundRobinPeriod,
    count: typeof m.count === "number" ? m.count : 0,
    priority: typeof m.priority === "number" ? m.priority : null,
    candidates: Array.isArray(m.candidates) ? (m.candidates as RoundRobinMeta["candidates"]) : undefined,
  };
}

function plural(n: number): string {
  return n === 1 ? "1 reunión" : `${n} reuniones`;
}

/** La frase, sin el nombre de la persona (se muestra al lado). */
export function roundRobinReason(meta: RoundRobinMeta): string {
  if (meta.how === "manual") return "Elegida a mano";
  if (meta.how === "same_host") return "Misma persona al reagendar";
  if (meta.how === "owner" && meta.rule === "owner") return "Es la persona responsable del contacto";
  const prefix = meta.how === "fallback" ? "Quien la tenía no tenía horarios; se repartió de nuevo: " : "";
  const period = PERIOD_PHRASE[meta.period];
  let text: string;
  switch (meta.rule) {
    case "fewest":
      text = `llevaba ${plural(meta.count)} ${period}, quien menos entre los libres`;
      break;
    case "priority":
      text = meta.priority !== null ? `prioridad ${meta.priority}, la más alta libre a esa hora` : "la prioridad más alta libre a esa hora";
      break;
    case "longest_idle":
      text = "quien llevaba más tiempo sin recibir una reunión de este evento";
      break;
    case "list_order":
      text = "empate en todo: la primera de la lista";
      break;
    case "only_one":
      text = "la única persona libre a esa hora";
      break;
    case "next_free":
      text = "el horario se le ocupó justo a quien le tocaba y pasó a la siguiente";
      break;
    default:
      text = "repartida por el rotatorio";
  }
  const sentence = prefix + text;
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}
