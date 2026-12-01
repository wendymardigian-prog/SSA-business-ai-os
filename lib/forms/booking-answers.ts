/**
 * Las respuestas del formulario del que viene una reunión (`bookings.form_submission_id`, 00540), listas para mostrar
 * en el panel de la reunión y en la descripción del evento de Google.
 *
 * `formAnswerLines` es PURA: en el orden en que se preguntaron, con la etiqueta guardada en la respuesta, sin los
 * campos ocultos (los llena la URL, no la persona) ni los vacíos. Las fechas se escriben para leer.
 *
 * `loadBookingFormAnswers` lee con el cliente que recibe: con la SESIÓN en el panel (la RLS de `form_submissions`
 * decide si la persona la ve) y con el de servicio en el job de Google. Nunca lanza: ante cualquier error, `null`.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { answerToText, orderedAnswers, type StoredAnswer } from "./responses";
import { readableDateAnswer } from "./automation/variables";

type Db = SupabaseClient<Database>;

export interface FormAnswerLine {
  key: string;
  label: string;
  value: string;
}

export interface BookingFormAnswers {
  submissionId: string;
  formId: string;
  formName: string;
  number: number | null;
  lines: FormAnswerLine[];
}

/** Tipos que no se muestran: los completa la URL o el sistema, no la persona. */
const SKIPPED_TYPES = new Set(["hidden"]);

export function formAnswerLines(answers: Record<string, StoredAnswer> | null | undefined, fieldOrder: string[]): FormAnswerLine[] {
  if (!answers || typeof answers !== "object") return [];
  const lines: FormAnswerLine[] = [];
  for (const [key, answer] of orderedAnswers(answers, fieldOrder)) {
    if (!answer || typeof answer !== "object" || SKIPPED_TYPES.has(answer.type)) continue;
    let value = answerToText(answer.value).trim();
    if (!value) continue;
    if (answer.type === "date") value = readableDateAnswer(value);
    lines.push({ key, label: (answer.label || key).trim(), value });
  }
  return lines;
}

function fieldKeys(definition: unknown): string[] {
  const fields = (definition as { fields?: unknown } | null)?.fields;
  if (!Array.isArray(fields)) return [];
  return fields.map((f) => (f && typeof f === "object" ? (f as { key?: unknown }).key : null)).filter((k): k is string => typeof k === "string");
}

export async function loadBookingFormAnswers(client: Db, submissionId: string | null | undefined): Promise<BookingFormAnswers | null> {
  if (!submissionId) return null;
  try {
    const { data: submission, error } = await client
      .from("form_submissions")
      .select("id, form_id, form_version_id, answers, number")
      .eq("id", submissionId)
      .maybeSingle();
    if (error || !submission) return null;
    const row = submission as { id: string; form_id: string; form_version_id: string; answers: unknown; number?: number | null };
    const [{ data: form }, { data: version }] = await Promise.all([
      client.from("forms").select("name").eq("id", row.form_id).maybeSingle(),
      client.from("form_versions").select("definition").eq("id", row.form_version_id).maybeSingle(),
    ]);
    const lines = formAnswerLines(row.answers as Record<string, StoredAnswer>, fieldKeys(version?.definition));
    return {
      submissionId: row.id,
      formId: row.form_id,
      formName: (form as { name?: string } | null)?.name?.trim() || "Formulario",
      number: typeof row.number === "number" ? row.number : null,
      lines,
    };
  } catch (err) {
    console.error("[forms] no pude leer las respuestas de la reunión:", err instanceof Error ? err.message : "error");
    return null;
  }
}
