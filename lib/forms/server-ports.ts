/**
 * Los puertos REALES del envío y del beacon: base, Vault y Storage.
 * SOLO servidor. `submit.ts` y `beacon.ts` no saben nada de esto: reciben estos
 * puertos, y los tests reciben unos simulados.
 */
import { randomUUID } from "node:crypto";
import { resolveBrand } from "@/lib/brand";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/types/database";
import { checkLimit, formsKeys } from "@/lib/antispam/rate-limit";
import { hashIp } from "@/lib/scheduling/antispam";
import { validateSuccess, DEFAULT_SUCCESS } from "./success";
import { parseStoredContactConfig, isCustomTarget, customSlugOf, type CustomFieldDef } from "./contact-config";
import { createCopyToken } from "./contract/copy-link";
import { loadContractLinkContext } from "./contract/link-context";
import { getOrCreateLinkSecret, verifyFormLink } from "./signed-link";
import { notifyRecipients, contactOutcome, notificationContent } from "./notify";
import { handleOutcomeAlerts, loadEndEvents, parseSuccessAlerts } from "./broken-destination";
import { parseStoredContractConfig } from "./contract/config";
import { CONTRACTS_BUCKET } from "./contract/storage";
import { recordFormTouch } from "@/lib/contacts/touch-entry";
import { setEmailStatus } from "@/lib/email/subscription";
import { rememberCapiRequestContext } from "@/lib/meta/capi/run";
import { createNotification } from "@/lib/notifications/create";
import { SLUG_PATTERN } from "./list";
import { isPublicFormType, type FormField } from "./fields";
import type { BeaconPorts } from "./beacon";
import type { ExistingSubmission, LoadedForm, SaveInput, SaveResult, SubmitPorts } from "./submit";
import type { PartialPorts } from "./partial-save";
import { parsePartialSettings, unionKeys } from "./partial";
import { completePartial, scheduleAbandonCheck } from "./partial-abandon";

type Db = SupabaseClient<Database>;

export const UPLOADS_BUCKET = "form-uploads";
export { CONTRACTS_BUCKET };

/** Los campos de una definición guardada (jsonb) como `FormField[]`. */
export function fieldsOf(definition: Json | null | undefined): FormField[] {
  const raw = (definition as { fields?: unknown } | null)?.fields;
  return Array.isArray(raw) ? (raw as FormField[]) : [];
}

export async function loadPublishedForm(service: Db, slug: string): Promise<LoadedForm | null> {
  if (!SLUG_PATTERN.test(slug)) return null;

  const { data: form } = await service
    .from("forms")
    .select("id, workspace_id, name, type, slug, status, success, success_alerts, updated_by, current_version_id, contact_config, notify_enabled, notify_user_ids, contract_config")
    .ilike("slug", slug)
    .eq("status", "published")
    .not("current_version_id", "is", null)
    .maybeSingle();
  if (!form?.current_version_id) return null;
  // Un reporte de fin de día no tiene envío público: se completa con la sesión iniciada.
  if (!isPublicFormType(form.type)) return null;

  const [{ data: version }, { data: workspace }] = await Promise.all([
    service.from("form_versions").select("id, version_number, definition, contract_text, success").eq("id", form.current_version_id).maybeSingle(),
    service.from("workspaces").select("timezone, brand_name").eq("id", form.workspace_id).maybeSingle(),
  ]);
  if (!version) return null;

  // 00540: el final se congela al publicar; una versión anterior (sin copia) usa el del formulario.
  const success = validateSuccess(version.success ?? form.success);
  const contactConfig = parseStoredContactConfig(form.contact_config);
  return {
    id: form.id,
    workspaceId: form.workspace_id,
    name: form.name,
    type: form.type,
    slug: form.slug,
    versionId: version.id,
    versionNumber: version.version_number,
    fields: fieldsOf(version.definition),
    success: success.ok ? success.success : DEFAULT_SUCCESS,
    successAlerts: parseSuccessAlerts((form as { success_alerts?: unknown }).success_alerts),
    updatedBy: form.updated_by ?? null,
    workspaceTimezone: workspace?.timezone ?? "UTC",
    // El nombre que va en el contrato: el de la marca de ESTE negocio, o el de la instalación (00266).
    businessName: resolveBrand(workspace).name,
    contactConfig,
    customFields: await loadCustomFields(service, form.workspace_id, contactConfig.map.map((m) => m.target)),
    notifyEnabled: form.notify_enabled,
    notifyUserIds: form.notify_user_ids ?? [],
    contract: form.type === "contract" ? parseStoredContractConfig(form.contract_config, form.name) : null,
    contractText: form.type === "contract" ? version.contract_text ?? null : null,
  };
}

/**
 * ¿La dirección de este contacto ya estaba en OTRO contacto del workspace (vivo o borrado)? Para la casilla de
 * marketing: "Sin suscribir" es solo para una persona nueva. Si la base no contesta, `true` (no se toca nada).
 * `ilike` puede dar de más (el `_` de un email es un comodín): de más es "ya existía", el lado seguro.
 */
export async function addressSeenBefore(service: Db, workspaceId: string, contactId: string): Promise<boolean> {
  const { data: me, error } = await service.from("contacts").select("email, secondary_email").eq("id", contactId).maybeSingle();
  if (error || !me) return true;
  const addresses = [me.email, me.secondary_email].map((a) => (a ?? "").trim().toLowerCase()).filter(Boolean);
  for (const address of addresses) {
    for (const column of ["email", "secondary_email"] as const) {
      const { data, error: e } = await service.from("contacts").select("id").eq("workspace_id", workspaceId).neq("id", contactId).ilike(column, address).limit(1);
      if (e) return true;
      if ((data ?? []).length > 0) return true;
    }
  }
  return false;
}

/** Los campos personalizados que el mapeo nombra (si no nombra ninguno, ni se consulta). */
export async function loadCustomFields(service: Db, workspaceId: string, targets: string[]): Promise<CustomFieldDef[]> {
  const slugs = targets.filter(isCustomTarget).map(customSlugOf);
  if (slugs.length === 0) return [];
  const { data } = await service.from("custom_field_definitions").select("id, slug, name, type").eq("workspace_id", workspaceId).is("deleted_at", null).in("slug", slugs);
  return (data ?? []) as CustomFieldDef[];
}

export function createSubmitPorts(service: Db): SubmitPorts {
  return {
    limit: (spec) => checkLimit(service, spec),
    limitKeys: { submit: formsKeys.submit, submitForm: formsKeys.submitForm },
    hashIp,
    loadForm: (slug) => loadPublishedForm(service, slug),

    async findSubmission(formId, idempotencyKey): Promise<ExistingSubmission | null> {
      const { data } = await service
        .from("form_submissions")
        .select("id, status, answers, attribution")
        .eq("form_id", formId)
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();
      if (!data) return null;
      return {
        id: data.id,
        status: data.status,
        answers: (data.answers ?? {}) as ExistingSubmission["answers"],
        attribution: (data.attribution ?? {}) as Record<string, unknown>,
      };
    },

    async recordRejected({ workspaceId, formId, versionId, reason }) {
      // Sin datos personales: ni IP, ni user agent, ni nada de lo que escribio la persona.
      const { error } = await service.from("analytics_events").insert({
        workspace_id: workspaceId,
        event_type: "form_rejected",
        contact_id: null,
        flow_id: null,
        metadata: { form_id: formId, version_id: versionId, reason },
      });
      if (error) console.error("[forms] no pude registrar el rechazo:", error.message);
    },

    async upload(path, bytes, mime) {
      const { error } = await service.storage.from(UPLOADS_BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
      if (error) console.error("[forms] no pude subir un archivo:", error.message);
      return !error;
    },

    async uploadContractFile(path, bytes, mime) {
      const { error } = await service.storage.from(CONTRACTS_BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
      if (error) console.error("[forms] no pude subir la firma:", error.message);
      return !error;
    },

    async discardContractFile(path) {
      const { error } = await service.storage.from(CONTRACTS_BUCKET).remove([path]);
      if (error) console.error("[forms] no pude borrar una firma que quedo sin respuesta:", error.message);
    },

    async save(input: SaveInput): Promise<SaveResult> {
      const { data, error } = await service.rpc("submit_form_response", {
        p_form_id: input.form.id,
        p_version_id: input.form.versionId,
        p_idempotency_key: input.idempotencyKey,
        p_answers: input.answers as unknown as Json,
        p_attribution: input.attribution as unknown as Json,
        p_meta: input.meta as unknown as Json,
        p_contact_hint: input.contactHint as unknown as Json,
        p_extra: {
          ...(input.uploadPrefix ? { upload_prefix: input.uploadPrefix } : {}),
          // Contrato: lo que `record_contract_signature` guarda. El texto NO viaja: la base usa el de la version.
          ...(input.contract
            ? {
                signature_path: input.contract.signaturePath,
                legal: input.contract.legal,
                signer_name: input.contract.signerName,
                signer_email: input.contract.signerEmail,
              }
            : {}),
        } as unknown as Json,
      });
      if (error) {
        if (error.code === "23505" && /uq_form_submissions_once/.test(error.message)) {
          return { ok: false, error: "already_answered" };
        }
        // Solo el codigo: el mensaje puede traer datos de la fila.
        console.error(`[forms] submit_form_response fallo (form=${input.form.id}, code=${error.code ?? "?"})`);
        return { ok: false, error: "failed" };
      }
      if (!data || data.ok !== true) return { ok: false, error: data?.error === "already_answered" ? "already_answered" : "failed" };
      return {
        ok: true,
        duplicate: data.duplicate === true,
        submissionId: data.submission_id,
        status: data.status,
        contactId: data.contact_id ?? null,
        contactCreated: data.contact_created === true,
        matchedBy: data.matched_by ?? null,
        conflictContactId: data.conflict_contact_id ?? null,
        signatureId: data.signature_id ?? null,
      };
    },

    async verifyLink(form, token) {
      const result = await verifyFormLink(service, token, { workspaceId: form.workspaceId, formId: form.id });
      return result.ok ? { contactId: result.contactId, serviceId: result.serviceId, saleId: result.saleId, itemId: result.itemId } : null;
    },

    async recordTouch({ form, submissionId, contactId, attribution }) {
      await recordFormTouch(service, {
        workspaceId: form.workspaceId,
        contactId,
        submissionId,
        formId: form.id,
        formName: form.name,
        attribution,
      });
    },

    // La IP y el navegador de quien respondió, para la API de Conversiones de Meta (00328). Solo si el negocio la
    // configuró; nunca lanza.
    async rememberRequestContext({ form, submissionId, ip, userAgent }) {
      await rememberCapiRequestContext(service, { workspaceId: form.workspaceId, sourceType: "form", sourceId: submissionId, ip, userAgent });
    },

    async applyEmailConsent({ form, submissionId, contactId, action }) {
      // "Sin suscribir" es SOLO para una persona nueva: si esa dirección ya estaba en otro contacto (vivo o
      // borrado), la persona ya existía y no marcar la casilla no es pedir la baja. Ante la duda, no se toca.
      if (action.status === "not_subscribed" && (await addressSeenBefore(service, form.workspaceId, contactId))) return;
      // La puerta única del estado de email (00271/00278): aplica a todos los contactos con esa dirección.
      await setEmailStatus(service, contactId, {
        status: action.status,
        mode: action.mode,
        source: "form_consent",
        extra: { form_id: form.id, submission_id: submissionId },
      });
    },

    async notify({ form, submissionId, contactId, contactCreated }) {
      const { title, body } = notificationContent({ formName: form.name, type: form.type, outcome: contactOutcome({ contactId, contactCreated }) });
      for (const recipientId of notifyRecipients({ notifyEnabled: form.notifyEnabled, notifyUserIds: form.notifyUserIds })) {
        await createNotification({
          supabase: service,
          workspaceId: form.workspaceId,
          type: "form_submitted",
          title,
          body,
          entityType: "form_submission",
          entityId: submissionId,
          recipientId,
          metadata: { form_id: form.id },
        });
      }
    },

    newId: () => randomUUID(),

    async contractLinkContext(form, link) {
      return loadContractLinkContext(service, form.workspaceId, link);
    },

    async contractCopyToken(form, submissionId) {
      const secret = await getOrCreateLinkSecret(service, form.workspaceId);
      return createCopyToken({ submissionId, formId: form.id }, secret);
    },

    async loadEndContext(form, submissionId) {
      const { data, error } = await service.from("form_submissions").select("number, score, contact_id").eq("id", submissionId).eq("form_id", form.id).maybeSingle();
      if (error || !data) throw new Error(`no pude leer la respuesta (code=${error?.code ?? "sin fila"})`);
      let contact: { name: string | null; email: string | null; phone: string | null } | null = null;
      if (data.contact_id) {
        const { data: c } = await service.from("contacts").select("display_name, email, phone").eq("id", data.contact_id).eq("workspace_id", form.workspaceId).maybeSingle();
        if (c) contact = { name: c.display_name ?? null, email: c.email ?? null, phone: c.phone ?? null };
      }
      return { number: typeof data.number === "number" ? data.number : null, score: data.score ?? null, contact };
    },

    loadEndEvents: (form, ids) => loadEndEvents(service, form.workspaceId, ids),

    completePartial: (input) => completePartial(service, input),

    async recordOutcome(form, submissionId, outcome) {
      const { error } = await service.from("form_submissions").update({ outcome: outcome as unknown as Json }).eq("id", submissionId).eq("form_id", form.id);
      if (error) console.error(`[forms] no pude guardar el camino (form=${form.id}, code=${error.code ?? "?"})`);
      await handleOutcomeAlerts(service, {
        workspaceId: form.workspaceId,
        formId: form.id,
        formName: form.name,
        updatedBy: form.updatedBy ?? null,
        success: form.success,
        alerts: form.successAlerts ?? {},
        outcome,
        fromSubmit: true,
      });
    },
  };
}

export function createBeaconPorts(service: Db): BeaconPorts {
  return {
    limit: (spec) => checkLimit(service, spec),
    limitKeys: { beacon: formsKeys.beacon, session: formsKeys.session },
    async loadPublishedForm(slug) {
      const form = await loadPublishedForm(service, slug);
      return form ? { id: form.id, workspaceId: form.workspaceId, versionId: form.versionId } : null;
    },
    async insertEvent({ workspaceId, eventType, metadata }) {
      const { error } = await service.from("analytics_events").insert({
        workspace_id: workspaceId,
        event_type: eventType,
        contact_id: null,
        flow_id: null,
        metadata,
      });
      if (error) console.error("[forms] no pude registrar la vista:", error.message);
    },
  };
}

/** Los puertos REALES del guardado parcial (00541). */
export function createPartialPorts(service: Db): PartialPorts {
  async function update(id: string, values: Database["public"]["Tables"]["form_partial_responses"]["Update"]): Promise<boolean> {
    // Nunca pisa una que ya terminó (puede haber terminado entre la lectura y acá).
    const { error } = await service.from("form_partial_responses").update(values).eq("id", id).neq("status", "completed");
    if (error) console.error(`[forms] no pude guardar la incompleta (code=${error.code ?? "?"})`);
    return !error;
  }

  function find(formId: string, sessionId: string) {
    return service.from("form_partial_responses").select("id, status, seen_fields, answered_fields").eq("form_id", formId).eq("session_id", sessionId).maybeSingle();
  }

  return {
    limit: (spec) => checkLimit(service, spec),
    limitKeys: { ip: formsKeys.partial, session: formsKeys.partialSession },
    hashIp,
    loadForm: (slug) => loadPublishedForm(service, slug),

    async save(row) {
      const { data: existing, error: readError } = await find(row.formId, row.sessionId);
      if (readError) {
        console.error(`[forms] no pude leer la incompleta (form=${row.formId}, code=${readError.code ?? "?"})`);
        return { ok: false, reason: "failed" };
      }
      if (existing?.status === "completed") return { ok: false, reason: "completed" };

      const values = (prior?: { seen_fields: string[] | null; answered_fields: string[] | null } | null) => ({
        form_version_id: row.versionId,
        answers: row.answers as unknown as Json,
        answered_count: row.answeredCount,
        // Se UNE con lo que ya había: al volver a abrir el link, el navegador arranca sin la lista de lo que vio.
        seen_fields: unionKeys(prior?.seen_fields, row.seenFields),
        answered_fields: unionKeys(prior?.answered_fields, row.answeredFields),
        last_field_key: row.lastFieldKey,
        step_index: row.stepIndex,
        attribution: row.attribution as Json,
        meta: row.meta as Json,
        updated_at: new Date().toISOString(),
      });
      if (existing) return (await update(existing.id, values(existing))) ? { ok: true, id: existing.id } : { ok: false, reason: "failed" };

      const { data, error } = await service
        .from("form_partial_responses")
        .insert({ workspace_id: row.workspaceId, form_id: row.formId, session_id: row.sessionId, ...values() })
        .select("id")
        .single();
      if (error?.code === "23505") {
        // Dos guardados de la misma visita a la vez: el otro la creó; este la actualiza.
        const { data: again } = await find(row.formId, row.sessionId);
        if (!again) return { ok: false, reason: "failed" };
        if (again.status === "completed") return { ok: false, reason: "completed" };
        return (await update(again.id, values(again))) ? { ok: true, id: again.id } : { ok: false, reason: "failed" };
      }
      if (error || !data) {
        console.error(`[forms] no pude crear la incompleta (form=${row.formId}, code=${error?.code ?? "?"})`);
        return { ok: false, reason: "failed" };
      }
      return { ok: true, id: data.id };
    },

    async scheduleAbandonCheck({ partialId, minutes }) {
      await scheduleAbandonCheck(service, partialId, new Date(Date.now() + minutes * 60_000));
    },

    async abandonMinutes(formId) {
      const { data } = await service.from("forms").select("partial_settings").eq("id", formId).maybeSingle();
      return parsePartialSettings(data?.partial_settings).abandonAfterMinutes;
    },
  };
}
