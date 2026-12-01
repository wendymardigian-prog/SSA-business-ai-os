/**
 * «Formulario sin terminar» (00541). SOLO servidor, siempre con el cliente de servicio.
 *
 * Cada guardado parcial agenda un chequeo para `updated_at + N minutos` (job `form_partial_abandon`, con clave de
 * dedupe por fila: hay uno pendiente como mucho). Cuando corre:
 *   - si la visita ya envió o ya se dio por abandonada, nada;
 *   - si tuvo actividad después, se reagenda para cuando se cumpla el plazo desde esa actividad;
 *   - si no, se RECLAMA (`in_progress → abandoned`, condicional a la misma `updated_at`: un guardado que llega en el
 *     medio gana y el reclamo no pasa) y, con el vínculo de contactos prendido y un dato que identifica (nunca el
 *     nombre solo), se crea o vincula el contacto con la regla única, se anota el toque con la atribución, un
 *     contacto NUEVO queda «Sin suscribir» y se emite `form_abandoned` UNA sola vez.
 *
 * Si la base falla al buscar o crear el contacto, el reclamo se devuelve y el job lanza: la cola reintenta (no hay
 * proveedores externos acá). El toque y la suscripción nunca frenan lo demás.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/types/database";
import { scheduleJob } from "@/lib/scheduler";
import { findOrCreateContact } from "@/lib/contacts/find-or-create";
import { hasStrongIdentity, normalizeIdentity } from "@/lib/contacts/identity";
import { recordTouch } from "@/lib/contacts/touch";
import { formTouch } from "@/lib/contacts/touch-entry";
import { setEmailStatus } from "@/lib/email/subscription";
import { parseStoredContactConfig } from "./contact-config";
import { applyContactMappingDetailed } from "./contact-mapping";
import { abandonDecision, contactDefaultsFromHint, identityFromHint, parsePartialSettings, unionKeys } from "./partial";
import { addressSeenBefore, fieldsOf, loadCustomFields } from "./server-ports";

type Db = SupabaseClient<Database>;

export const FORM_PARTIAL_ABANDON_JOB = "form_partial_abandon";
export const FORM_ABANDONED_EVENT = "form_abandoned";

export function abandonDedupeKey(partialId: string): string {
  return `${FORM_PARTIAL_ABANDON_JOB}:${partialId}`;
}

/** Agenda el chequeo. Si ya hay uno pendiente para esa fila, lo deja: al correr mira la actividad y se reagenda. */
export async function scheduleAbandonCheck(service: Db, partialId: string, runAt: Date): Promise<void> {
  try {
    await scheduleJob(service, FORM_PARTIAL_ABANDON_JOB, { partial_id: partialId }, runAt, abandonDedupeKey(partialId));
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    if (code === "23505") return; // ya hay uno pendiente
    console.error(`[forms] no pude agendar el chequeo de sin terminar (code=${code ?? "?"})`);
  }
}

export type AbandonResult = "skipped" | "rescheduled" | "abandoned" | "abandoned_with_contact";

export async function runAbandonCheck(service: Db, partialId: string, now = new Date()): Promise<AbandonResult> {
  const { data: row, error } = await service
    .from("form_partial_responses")
    .select("id, workspace_id, form_id, form_version_id, status, updated_at, answers, attribution, answered_count")
    .eq("id", partialId)
    .maybeSingle();
  if (error) throw new Error(`no pude leer la incompleta (code=${error.code ?? "?"})`);
  // Una visita que solo vio preguntas (sin responder ninguna) no es una incompleta.
  if (!row || row.answered_count === 0) return "skipped";

  const { data: form, error: formError } = await service
    .from("forms")
    .select("id, workspace_id, name, type, contact_config, partial_settings")
    .eq("id", row.form_id)
    .maybeSingle();
  if (formError) throw new Error(`no pude leer el formulario (code=${formError.code ?? "?"})`);
  if (!form || form.workspace_id !== row.workspace_id) return "skipped";

  const minutes = parsePartialSettings(form.partial_settings).abandonAfterMinutes;
  const decision = abandonDecision({ status: row.status, updatedAt: new Date(row.updated_at), now, minutes });
  if (decision.kind === "skip") return "skipped";
  if (decision.kind === "wait") {
    await scheduleAbandonCheck(service, row.id, decision.until);
    return "rescheduled";
  }

  // El reclamo: si en el medio llegó otro guardado (otra `updated_at`) o terminó, no pasa.
  const { data: claimed, error: claimError } = await service
    .from("form_partial_responses")
    .update({ status: "abandoned", abandoned_at: now.toISOString() })
    .eq("id", row.id)
    .eq("status", "in_progress")
    .eq("updated_at", row.updated_at)
    .select("id");
  if (claimError) throw new Error(`no pude marcar la incompleta (code=${claimError.code ?? "?"})`);
  if (!claimed || claimed.length === 0) return "skipped";

  const contactConfig = parseStoredContactConfig(form.contact_config);
  if (contactConfig.mode === "none") return "abandoned";

  try {
    const contact = await resolveContact(service, {
      workspaceId: row.workspace_id,
      versionId: row.form_version_id,
      answers: row.answers,
      contactConfig,
    });
    if (!contact) return "abandoned";

    await service.from("form_partial_responses").update({ contact_id: contact.contactId, contact_created: contact.created }).eq("id", row.id);
    await afterContact(service, {
      partialId: row.id,
      workspaceId: row.workspace_id,
      formId: form.id,
      formName: form.name,
      formType: form.type,
      contactId: contact.contactId,
      created: contact.created,
      attribution: (row.attribution ?? {}) as Record<string, unknown>,
    });
    return "abandoned_with_contact";
  } catch (err) {
    // La base falló: se devuelve el reclamo para que el reintento lo vuelva a intentar.
    await service.from("form_partial_responses").update({ status: "in_progress", abandoned_at: null }).eq("id", row.id).eq("status", "abandoned").is("contact_id", null);
    throw err instanceof Error ? err : new Error("no pude crear el contacto de la incompleta");
  }
}

async function resolveContact(
  service: Db,
  args: { workspaceId: string; versionId: string | null; answers: Json; contactConfig: ReturnType<typeof parseStoredContactConfig> },
): Promise<{ contactId: string; created: boolean } | null> {
  if (!args.versionId) return null;
  const { data: version, error } = await service.from("form_versions").select("definition").eq("id", args.versionId).maybeSingle();
  if (error) throw new Error(`no pude leer la versión (code=${error.code ?? "?"})`);
  if (!version) return null;
  const fields = fieldsOf(version.definition);

  const values: Record<string, unknown> = {};
  for (const [key, answer] of Object.entries((args.answers ?? {}) as Record<string, { value?: unknown } | null>)) {
    if (answer && answer.value !== undefined) values[key] = answer.value;
  }
  const customFields = await loadCustomFields(service, args.workspaceId, args.contactConfig.map.map((m) => m.target));
  const { hint } = applyContactMappingDetailed(fields, args.contactConfig, values, customFields);
  const identity = identityFromHint(hint);
  if (!hasStrongIdentity(normalizeIdentity(identity))) return null;

  const result = await findOrCreateContact(service, {
    workspaceId: args.workspaceId,
    identity,
    defaults: contactDefaultsFromHint(hint),
    mode: args.contactConfig.mode === "link_only" ? "find_only" : "create",
  });
  return result.contactId ? { contactId: result.contactId, created: result.created } : null;
}

async function afterContact(
  service: Db,
  args: { partialId: string; workspaceId: string; formId: string; formName: string; formType: string; contactId: string; created: boolean; attribution: Record<string, unknown> },
): Promise<void> {
  // El toque: de dónde vino la persona (la URL completa con sus parámetros va en `entry_url`).
  try {
    await recordTouch(service, {
      workspaceId: args.workspaceId,
      contactId: args.contactId,
      touch: { ...formTouch({ submissionId: args.partialId, formId: args.formId, formName: args.formName, attribution: args.attribution }), dedupeKey: `form_partial:${args.partialId}` },
    });
  } catch {
    console.error(`[forms] no pude anotar el toque de la incompleta (form=${args.formId})`);
  }

  // Quien no envió nunca aceptó emails de marketing: un contacto NUEVO queda «Sin suscribir».
  if (args.created) {
    try {
      if (!(await addressSeenBefore(service, args.workspaceId, args.contactId))) {
        await setEmailStatus(service, args.contactId, {
          status: "not_subscribed",
          mode: "system",
          source: "form_partial",
          extra: { form_id: args.formId, partial_id: args.partialId },
        });
      }
    } catch {
      console.error(`[forms] no pude dejar sin suscribir al contacto de la incompleta (form=${args.formId})`);
    }
  }

  // El evento: solo escalares, nunca `booking_id`. Un fallo no deshace el contacto.
  const { data: event, error } = await service
    .from("automation_events")
    .insert({
      workspace_id: args.workspaceId,
      event_type: FORM_ABANDONED_EVENT,
      contact_id: args.contactId,
      payload: { partial_id: args.partialId, form_id: args.formId, form_type: args.formType } as unknown as Json,
    })
    .select("id")
    .single();
  if (error || !event) {
    console.error(`[forms] no pude emitir form_abandoned (form=${args.formId}, code=${error?.code ?? "?"})`);
    return;
  }
  await service.from("form_partial_responses").update({ abandon_event_id: event.id }).eq("id", args.partialId);
}

/**
 * Al enviar (después del commit, nunca frena el envío): la visita pasa a `completed` con su respuesta y se cancelan
 * las automatizaciones de «sin terminar» que todavía estaban esperando. Lo que ya se mandó no se deshace.
 */
export async function completePartial(
  service: Db,
  args: { formId: string; sessionId: string; submissionId: string; answeredKeys?: string[] },
): Promise<void> {
  // Lo enviado también cuenta como visto y completado en el abandono por pregunta.
  const { data: current } = await service
    .from("form_partial_responses")
    .select("seen_fields, answered_fields")
    .eq("form_id", args.formId)
    .eq("session_id", args.sessionId)
    .neq("status", "completed")
    .maybeSingle();
  const keys = args.answeredKeys ?? [];
  const { data: rows, error } = await service
    .from("form_partial_responses")
    .update({
      status: "completed",
      completed_at: new Date().toISOString(),
      submission_id: args.submissionId,
      ...(current ? { seen_fields: unionKeys(current.seen_fields, keys), answered_fields: unionKeys(current.answered_fields, keys) } : {}),
    })
    .eq("form_id", args.formId)
    .eq("session_id", args.sessionId)
    .neq("status", "completed")
    .select("id, abandon_event_id");
  if (error) {
    console.error(`[forms] no pude cerrar la incompleta (form=${args.formId}, code=${error.code ?? "?"})`);
    return;
  }
  const eventIds = (rows ?? []).map((r) => r.abandon_event_id).filter((id): id is string => !!id);
  if (eventIds.length === 0) return;
  const { error: cancelError } = await service
    .from("flow_sessions")
    .update({ status: "cancelled", end_reason: "form_completed" })
    .eq("source_type", "form")
    .in("source_id", eventIds)
    .eq("status", "active");
  if (cancelError) console.error(`[forms] no pude cancelar la recuperación (form=${args.formId}, code=${cancelError.code ?? "?"})`);
}
