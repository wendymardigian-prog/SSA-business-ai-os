/**
 * La lista «Incompletas» de un formulario (00541): lo que se ve de cada visita que no envió. Puro.
 */
import { answerToText } from "./responses";

export type PartialStatus = "in_progress" | "abandoned" | "completed";

export const PARTIAL_STATUS_LABELS: Record<PartialStatus, string> = {
  in_progress: "Completando",
  abandoned: "Sin terminar",
  completed: "Terminó y envió",
};

export function partialStatusLabel(status: string): string {
  return PARTIAL_STATUS_LABELS[status as PartialStatus] ?? status;
}

/** Las respuestas en texto, en el orden en que llegaron, sin vacíos. */
export function partialAnswerLines(answers: unknown): Array<{ key: string; label: string; text: string }> {
  if (!answers || typeof answers !== "object") return [];
  const out: Array<{ key: string; label: string; text: string }> = [];
  for (const [key, raw] of Object.entries(answers as Record<string, unknown>)) {
    const stored = raw && typeof raw === "object" ? (raw as { label?: unknown; type?: unknown; value?: unknown }) : null;
    if (!stored || stored.type === "hidden") continue;
    const text = answerToText(stored.value);
    if (!text) continue;
    out.push({ key, label: typeof stored.label === "string" && stored.label ? stored.label : key, text });
  }
  return out;
}

/** «instagram / paid / lanzamiento»: de dónde vino, en una línea. Vacío si no trajo UTM. */
export function partialSourceLine(attribution: unknown): string {
  if (!attribution || typeof attribution !== "object") return "";
  const a = attribution as Record<string, unknown>;
  return ["utm_source", "utm_medium", "utm_campaign"]
    .map((k) => (typeof a[k] === "string" ? (a[k] as string).trim() : ""))
    .filter(Boolean)
    .join(" / ");
}

/** La URL de entrada completa (ya saneada al guardar), si la hay. */
export function partialEntryUrl(attribution: unknown): string | null {
  if (!attribution || typeof attribution !== "object") return null;
  const url = (attribution as Record<string, unknown>).entry_url;
  return typeof url === "string" && /^https?:\/\//i.test(url) ? url : null;
}
