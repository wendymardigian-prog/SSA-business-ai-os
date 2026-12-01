/**
 * El envío de un formulario público (F12). SOLO servidor.
 *
 * El orden importa, y cada paso existe por algo:
 *   1. Tope por IP (60/h) y, ya con el formulario, por formulario (30/h).
 *      Un envío cortado por el tope NO deja `form_rejected`: un ataque llenaría
 *      `analytics_events`. Lo cuenta `rate_limits`.
 *   2. Formulario disponible (versión vigente y su definición completa, con los
 *      ocultos `fixed`). No disponible → 404, también para un envío en curso.
 *   3. Forma del pedido (Zod).
 *   4. IDEMPOTENCIA: si ya existe una respuesta con esa clave se devuelve la
 *      misma sin guardar ni disparar nada.
 *   5. Honeypot: lleno → éxito falso, sin guardar, con `form_rejected`.
 *      La protección anti-spam es honeypot + tope por IP + idempotencia; el
 *      captcha está documentado en docs/pendientes/turnstile-captcha.md.
 *   6. Versión: si se republicó mientras se completaba, se valida contra la
 *      vigente; si no pasa, 409 `form_changed`.
 *   7. Validación total (visibilidad recalculada, obligatorios, formatos,
 *      opciones, rangos). Lo oculto por condición se descarta.
 *   8. Archivos por su tipo REAL, a un bucket privado.
 *   9. Ocultos `fixed`: los pone el servidor.
 *  10. Guardar con la RPC (idempotente por índice único). La RPC resuelve el
 *      contacto (el del link firmado, o el que coincide por teléfono, email o
 *      usuario de red social).
 *  10b. Contrato: casilla aceptada, firma válida (PNG real, ≤ 200 KB, con
 *      trazos), email del firmante. La imagen va a un bucket privado ANTES de la
 *      RPC; la huella la calcula la base sobre el texto GUARDADO de la versión
 *      (el navegador no manda el texto: nada de lo suyo entra en la huella).
 *  11. Con el commit hecho: el toque de atribución y el aviso. Si fallan, la
 *      respuesta ya está guardada y el envío sigue siendo un éxito.
 *  12. Responder con la pantalla de éxito ya armada: el final que le toca (un mensaje, otra página o el camino que
 *      se cumple), con el número de respuesta y el link ya codificado. Se guarda qué camino tomó y el link
 *      (`form_submissions.outcome`) y, si un evento está apagado, se avisa («Destino roto»).
 *
 * Todo lo que tiene que ver con la base y el almacenamiento entra
 * por `SubmitPorts`: así el orden se prueba entero sin tocar nada real, y
 * `verify-forms` lo corre con los puertos de verdad.
 *
 * Los logs llevan solo `form_id`, `submission_id` y el resultado: nunca
 * respuestas, emails, teléfonos ni la firma.
 */
import { z } from "zod";
import { countryFromTimezone } from "@/lib/scheduling/phone-countries";
import { sanitizeAttribution, parseCookieHeader } from "@/lib/attribution/collect";
import { COOKIE_KEYS } from "@/lib/attribution/keys";
import { sniffUploadMime } from "@/lib/content/media";
import type { LimitResult, LimitSpec } from "@/lib/antispam/rate-limit";
import { FORM_LIMITS, HOUR_MS } from "./limits";
import type { FormField, FormType, PublicFormType } from "./fields";
import { DEFAULT_SUCCESS, eventIdsOf, type RenderedSuccess, type SuccessConfig } from "./success";
import { endResolver, knownPaths, resolveEnd, type EndOutcome, type EventInfo } from "./success-paths";
import { toLabeledAnswers, validateSubmission, type NormalizedValue } from "./submission-schema";
import { answerToText } from "./responses";
import { normalizeSitePath } from "./site-submit";
import { applyContactMappingDetailed } from "./contact-mapping";
import type { ContactNote } from "./contact-outcome";
import { MARKETING_CONSENT_TARGET, type ContactConfig, type CustomFieldDef } from "./contact-config";
import type { ContractConfig } from "./defaults";
import { validateSignature } from "./contract/signature";
import { buildLegal } from "./contract/legal";
import { signerEmailField, signerNameFromAnswers } from "./contract/config";
import { contractSuccess } from "./contract/success";
import { copyDownloadPath } from "./contract/copy-link";
import { contractDate, contractValues, renderContractTemplate, templateVariables, type ContractLinkContext } from "./contract/variables";
import { brandName } from "@/lib/brand";
import { capiEventId } from "@/lib/meta/capi/build-event";

// ── Lo que el servidor necesita de afuera ────────────────────────────────────

export interface LoadedForm {
  id: string;
  workspaceId: string;
  name: string;
  /** Un EOD nunca llega acá: no tiene envío público (`loadPublishedForm` lo descarta). */
  type: PublicFormType;
  slug: string;
  versionId: string;
  versionNumber: number;
  /** Los campos de la versión vigente, con los ocultos `fixed` y su valor. */
  fields: FormField[];
  /** El final publicado con la versión (00540) o, en una versión anterior, el del formulario. */
  success: SuccessConfig;
  /** Los caminos con «Destino roto» que ya avisaron (`forms.success_alerts`). */
  successAlerts?: Record<string, string>;
  /** Quien editó el formulario por última vez (recibe el aviso de «Destino roto»). */
  updatedBy?: string | null;
  workspaceTimezone: string;
  /** El nombre del negocio para el contrato (00266). Sin dato, el de la instalación. */
  businessName?: string;
  /** Cómo la respuesta se vuelve un contacto (F15). */
  contactConfig: ContactConfig;
  /** Los campos personalizados del workspace (para el mapeo). */
  customFields: CustomFieldDef[];
  /** Avisar a alguien de cada respuesta nueva (F18). */
  notifyEnabled: boolean;
  notifyUserIds: string[];
  /** Solo en un contrato: título, casilla, firma y copias. */
  contract: ContractConfig | null;
  /** Solo en un contrato: el texto congelado de la versión vigente (la plantilla, con sus variables). */
  contractText?: string | null;
}

export interface ExistingSubmission {
  id: string;
  status: "received" | "no_contact" | "spam";
  answers: Record<string, { label: string; type: string; value: unknown }>;
  attribution: Record<string, unknown>;
}

export interface SaveInput {
  form: LoadedForm;
  idempotencyKey: string;
  /** Con etiqueta: `{ <key>: { label, type, value } }`. */
  answers: Record<string, { label: string; type: string; value: unknown }>;
  attribution: Record<string, unknown>;
  meta: Record<string, unknown>;
  uploadPrefix: string | null;
  /** Lo que la base necesita para crear o vincular el contacto, más los ids de un link firmado válido. */
  contactHint: Record<string, unknown>;
  /** Solo en un contrato: lo que `record_contract_signature` guarda junto con la respuesta. */
  contract: { signaturePath: string | null; legal: Record<string, unknown>; signerName: string; signerEmail: string } | null;
}

export interface SavedContact {
  contactId: string | null;
  contactCreated: boolean;
  matchedBy: string | null;
  conflictContactId: string | null;
}

export type SaveResult =
  | ({ ok: true; duplicate: boolean; submissionId: string; status: string; signatureId?: string | null } & SavedContact)
  | { ok: false; error: "already_answered" | "failed" };

/** Un link firmado verificado: el contacto al que pertenece y, si los trae, sus ids de servicio, venta y paso. */
export interface VerifiedLink {
  contactId: string;
  serviceId: string | null;
  saleId: string | null;
  /** El paso del camino que abrió el botón del portal (00503); opcional para los puertos de prueba viejos. */
  itemId?: string | null;
}

export interface SubmitPorts {
  limit(spec: LimitSpec): Promise<LimitResult>;
  limitKeys: {
    submit(ip: string): string;
    submitForm(formId: string, ip: string): string;
  };
  hashIp(ip: string): string;
  loadForm(slug: string): Promise<LoadedForm | null>;
  findSubmission(formId: string, idempotencyKey: string): Promise<ExistingSubmission | null>;
  recordRejected(input: { workspaceId: string; formId: string; versionId: string; reason: "honeypot" }): Promise<void>;
  upload(path: string, bytes: Uint8Array, mime: string): Promise<boolean>;
  /** La imagen de la firma, al bucket privado de contratos. */
  uploadContractFile(path: string, bytes: Uint8Array, mime: string): Promise<boolean>;
  /** Borra la imagen de la firma si la respuesta no se pudo guardar (mejor esfuerzo). */
  discardContractFile(path: string): Promise<void>;
  save(input: SaveInput): Promise<SaveResult>;
  /** Verifica el link firmado de la persona (formato, firma, vencimiento, formulario, contacto). `null` = se ignora. */
  verifyLink(form: LoadedForm, token: string): Promise<VerifiedLink | null>;
  /** Anota el toque de atribución del contacto. No lanza hacia afuera: `submit` igual lo envuelve. */
  recordTouch(input: {
    form: LoadedForm;
    submissionId: string;
    contactId: string;
    attribution: Record<string, unknown>;
  }): Promise<void>;
  /**
   * La casilla de emails de marketing (00278): cambia la suscripción del contacto con la regla de
   * `marketingConsentAction`. Opcional para los puertos de prueba que no la necesitan.
   */
  applyEmailConsent?(input: {
    form: LoadedForm;
    submissionId: string;
    contactId: string;
    action: MarketingConsentAction;
  }): Promise<void>;
  /**
   * La IP y el navegador de quien respondió, para la API de Conversiones de Meta (00328): Meta los pide para un evento
   * de web y la respuesta solo guarda un hash de la IP. Opcional para los puertos de prueba. No lanza.
   */
  rememberRequestContext?(input: { form: LoadedForm; submissionId: string; ip: string; userAgent: string | null }): Promise<void>;
  /** Avisa de la respuesta nueva a quien corresponda. */
  notify(input: {
    form: LoadedForm;
    submissionId: string;
    contactId: string | null;
    contactCreated: boolean;
  }): Promise<void>;
  newId(): string;
  /**
   * El link de 24 h para bajar la copia firmada ("Descargar contrato"). `null` si no se pudo armar: la pantalla de
   * éxito sale igual, sin el botón. Opcional para los puertos de prueba que no lo necesitan.
   */
  contractCopyToken?(form: LoadedForm, submissionId: string): Promise<string | null>;
  /**
   * Modo Contrato: los datos del contacto y de la venta de un link firmado YA verificado (para `{{contacto.*}}` y
   * `{{venta.*}}`). `null` si no hay. Opcional para los puertos de prueba.
   */
  contractLinkContext?(form: LoadedForm, link: VerifiedLink): Promise<ContractLinkContext | null>;
  /**
   * Lo que el final necesita de la respuesta ya guardada: su número (00540), la puntuación y el contacto vinculado.
   * Opcional para los puertos de prueba.
   */
  loadEndContext?(form: LoadedForm, submissionId: string): Promise<EndContextData>;
  /** Los eventos de la agenda que usa el final, con su link (`url: null` = «Destino roto»). Puede lanzar. */
  loadEndEvents?(form: LoadedForm, ids: string[]): Promise<Map<string, EventInfo>>;
  /** Guarda qué camino tomó la respuesta y el link final, y avisa de un destino roto. No lanza. */
  recordOutcome?(form: LoadedForm, submissionId: string, outcome: EndOutcome): Promise<void>;
  /**
   * Respuestas parciales (00541): la visita que envió pasa a `completed` y se cancelan las automatizaciones de «sin
   * terminar» que estaban esperando. No lanza. Opcional para los puertos de prueba.
   */
  completePartial?(input: { formId: string; sessionId: string; submissionId: string; answeredKeys: string[] }): Promise<void>;
}

export interface EndContextData {
  number: number | null;
  score: number | null;
  contact: { name: string | null; email: string | null; phone: string | null } | null;
}

// ── Entrada y salida ─────────────────────────────────────────────────────────

export interface UploadedFile {
  fieldKey: string;
  name: string;
  /** El tipo que declaró el navegador (no se confía). */
  declaredType: string;
  bytes: Uint8Array;
}

export interface SubmitInput {
  slug: string;
  ip: string;
  userAgent: string | null;
  cookieHeader: string | null;
  payload: unknown;
  files: UploadedFile[];
}

export interface SubmitOutcome {
  status: number;
  body: Record<string, unknown>;
}

const payloadSchema = z.object({
  idempotency_key: z.string().uuid(),
  // Obligatorio salvo en la web de un cliente (`origin: "site"`): una web externa no puede leer la versión
  // y se usa la publicada. Los formularios propios lo siguen mandando (con él, el 409 `form_changed`).
  version_id: z.string().uuid().optional(),
  answers: z.record(z.string(), z.unknown()),
  honeypot: z.string().max(500).optional(),
  attribution: z.unknown().optional(),
  client_meta: z
    .object({
      timezone: z.string().max(64).optional(),
      locale: z.string().max(35).optional(),
      screen: z.string().max(30).optional(),
    })
    .optional(),
  origin: z.enum(["public_page", "embed", "site"]).optional(),
  site_path: z.string().max(300).optional(),
  // Contratos y links firmados (FO2/FO3): se aceptan en la forma, se usan después.
  link_token: z.string().max(2000).optional(),
  signature: z.string().max(400_000).optional(),
  signature_strokes: z.number().int().min(0).max(10_000).optional(),
  accepted: z.boolean().optional(),
  // La visita de las respuestas parciales (00541): solo para cerrar su incompleta al enviar.
  partial_session_id: z.string().uuid().optional(),
});

export type SubmitPayload = z.infer<typeof payloadSchema>;

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};

const fail = (status: number, error: string, extra: Record<string, unknown> = {}): SubmitOutcome => ({
  status,
  body: { ok: false, error, ...extra },
});

/** El nombre del archivo tal como se muestra: sin rutas ni caracteres raros. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "archivo";
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 120);
  return cleaned || "archivo";
}

/** ¿El final necesita leer la respuesta guardada? Un mensaje, solo si usa el contacto, el número o la puntuación. */
export function needsEndContext(success: SuccessConfig): boolean {
  if (success.mode !== "message") return true;
  return /\{\{\s*(contact|response)\./.test(`${success.title ?? ""} ${success.body ?? ""} ${success.button?.url ?? ""}`);
}

interface EndInput {
  submissionId: string;
  values: Record<string, unknown>;
  /** Las respuestas como las guarda la base (`{ <clave>: { label, type, value } }`), para las condiciones. */
  labeled: Record<string, { value?: unknown } | undefined>;
  attribution: Record<string, unknown>;
  /** `true` si esta respuesta creó el contacto; `null` si no se sabe (un duplicado) o no hay. */
  contactIsNew: boolean | null;
  /** Guardar qué camino tomó y avisar de un destino roto: solo una respuesta nueva. */
  persist: boolean;
  /** Honeypot: un bot nunca recibe un link ni un camino, solo el mensaje. */
  honeypot?: boolean;
}

async function successBody(ports: SubmitPorts, form: LoadedForm, input: EndInput): Promise<RenderedSuccess> {
  const texts: Record<string, string> = {};
  for (const [key, value] of Object.entries(input.values)) texts[key] = answerToText(value);
  // Un contrato dice a dónde va la copia firmada (si la persona no escribió su propio mensaje).
  const emailField = form.type === "contract" ? signerEmailField(form.fields) : undefined;
  let success: SuccessConfig = form.type === "contract" ? contractSuccess(form.success, emailField ? texts[emailField.key] ?? "" : "") : form.success;
  if (input.honeypot && success.mode !== "message") success = DEFAULT_SUCCESS;

  // El número de respuesta, la puntuación y el contacto (para las variables, las condiciones y `rid`).
  let end: EndContextData = { number: null, score: null, contact: null };
  if (input.submissionId && ports.loadEndContext && needsEndContext(success)) {
    try {
      end = await ports.loadEndContext(form, input.submissionId);
    } catch {
      console.error(`[forms] no pude leer el número de la respuesta (form=${form.id})`);
    }
  }

  // Los eventos de la agenda: si no se pueden leer, el final por defecto, SIN avisar de un destino roto (no lo es).
  let events = new Map<string, EventInfo>();
  let eventsFailed = false;
  const ids = eventIdsOf(success);
  if (ids.length > 0 && ports.loadEndEvents) {
    try {
      events = await ports.loadEndEvents(form, ids);
    } catch {
      eventsFailed = true;
      console.error(`[forms] no pude leer los eventos del final (form=${form.id})`);
    }
  }

  const resolved = resolveEnd({
    success,
    resolve: endResolver({ fields: form.fields, answers: input.labeled, score: end.score, attribution: input.attribution, contactIsNew: input.contactIsNew }),
    ctx: {
      formName: form.name,
      answers: texts,
      submissionId: input.submissionId || undefined,
      number: end.number,
      score: end.score,
      attribution: input.attribution,
      contact: end.contact,
    },
    events,
    known: knownPaths(form.fields, { hasScore: form.type === "survey" }),
  });
  const rendered = resolved.rendered;

  // "Descargar contrato": solo un contrato, solo con mensaje, solo si está prendido y solo para una respuesta real.
  if (form.type === "contract" && success.mode === "message" && success.downloadContract && input.submissionId && ports.contractCopyToken) {
    try {
      const token = await ports.contractCopyToken(form, input.submissionId);
      if (token) rendered.download = { url: copyDownloadPath(form.slug, token) };
    } catch {
      console.error(`[forms] no pude armar el link de la copia (form=${form.id})`);
    }
  }

  if (input.persist && input.submissionId && ports.recordOutcome) {
    const outcome = eventsFailed ? { ...resolved.outcome, broken: undefined } : resolved.outcome;
    try {
      await ports.recordOutcome(form, input.submissionId, outcome);
    } catch {
      console.error(`[forms] no pude guardar el camino de la respuesta (form=${form.id}, submission=${input.submissionId})`);
    }
  }
  return rendered;
}

async function duplicateOutcome(ports: SubmitPorts, form: LoadedForm, existing: ExistingSubmission): Promise<SubmitOutcome> {
  const values: Record<string, unknown> = {};
  for (const [key, answer] of Object.entries(existing.answers ?? {})) values[key] = answer.value;
  return {
    status: 200,
    body: {
      ok: true,
      duplicate: true,
      submission_id: existing.id,
      // El código con el que se le mandaría esta respuesta a la API de Conversiones: la web lo usa como `eventID` del Pixel.
      meta_event_id: capiEventId({ type: "form", submissionId: existing.id, metaEventId: metaEventIdOf(existing.attribution) }),
      success: await successBody(ports, form, {
        submissionId: existing.id,
        values,
        labeled: existing.answers ?? {},
        attribution: existing.attribution ?? {},
        contactIsNew: null,
        persist: false,
      }),
    },
  };
}

function logResult(formId: string, result: string, submissionId?: string) {
  // Sin respuestas, emails, teléfonos ni firma: solo ids y el resultado.
  console.info(`[forms] submit form=${formId} result=${result}${submissionId ? ` submission=${submissionId}` : ""}`);
}

// ── El envío ─────────────────────────────────────────────────────────────────

export async function submitForm(ports: SubmitPorts, input: SubmitInput): Promise<SubmitOutcome> {
  // 1. Tope por IP (total).
  const ipLimit = await ports.limit({
    key: ports.limitKeys.submit(input.ip),
    max: FORM_LIMITS.submitPerIpPerHour,
    windowMs: HOUR_MS,
  });
  if (!ipLimit.allowed) return fail(429, "rate_limited", { message: "Hiciste demasiados envíos. Probá de nuevo más tarde." });

  // 2. Formulario disponible.
  const form = await ports.loadForm(input.slug);
  if (!form) return fail(404, "unavailable");

  const formLimit = await ports.limit({
    key: ports.limitKeys.submitForm(form.id, input.ip),
    max: FORM_LIMITS.submitPerIpPerFormPerHour,
    windowMs: HOUR_MS,
  });
  if (!formLimit.allowed) return fail(429, "rate_limited", { message: "Hiciste demasiados envíos de este formulario. Probá de nuevo más tarde." });

  // 3. Forma del pedido.
  const parsed = payloadSchema.safeParse(input.payload);
  if (!parsed.success) return fail(400, "invalid_request", { message: "El envío no es válido. Recargá la página e intentá de nuevo." });
  const payload = parsed.data;
  if (!payload.version_id && payload.origin !== "site") {
    return fail(400, "invalid_request", { message: "El envío no es válido. Recargá la página e intentá de nuevo." });
  }

  // 4. Idempotencia.
  const already = await ports.findSubmission(form.id, payload.idempotency_key);
  if (already) {
    logResult(form.id, "duplicate", already.id);
    return await duplicateOutcome(ports, form, already);
  }

  // 5. Honeypot: éxito falso, sin guardar.
  if (payload.honeypot && payload.honeypot.trim() !== "") {
    await ports.recordRejected({ workspaceId: form.workspaceId, formId: form.id, versionId: form.versionId, reason: "honeypot" });
    logResult(form.id, "rejected_honeypot");
    return {
      status: 200,
      body: {
        ok: true,
        submission_id: ports.newId(),
        success: await successBody(ports, form, { submissionId: "", values: {}, labeled: {}, attribution: {}, contactIsNew: null, persist: false, honeypot: true }),
      },
    };
  }

  // 6 y 7. Validación total contra la versión VIGENTE.
  // Sin `version_id` (la web de un cliente) se valida contra la publicada y no hay 409.
  const versionChanged = payload.version_id !== undefined && payload.version_id !== form.versionId;
  const attribution = buildAttribution(payload, input.cookieHeader);

  const answersIn = applyHiddenSources(form.fields, payload.answers, attribution);

  const filesByKey = new Map<string, UploadedFile[]>();
  for (const file of input.files) {
    const list = filesByKey.get(file.fieldKey) ?? [];
    list.push(file);
    filesByKey.set(file.fieldKey, list);
  }
  const fileCounts: Record<string, number> = {};
  for (const [key, list] of filesByKey) fileCounts[key] = list.length;

  const defaultCountry =
    countryFromTimezone(payload.client_meta?.timezone) ?? countryFromTimezone(form.workspaceTimezone) ?? null;

  const result = validateSubmission(form.fields, answersIn, { defaultCountry, fileCounts });
  const errors: Record<string, string> = { ...result.errors };

  // 8. Archivos, por su tipo real.
  const visible = new Set(result.visible);
  const stored: Record<string, Array<{ path: string; name: string; size: number; mime: string }>> = {};
  const uploadPrefix = `${form.workspaceId}/${form.id}/${payload.idempotency_key}`;
  const pendingUploads: Array<{ path: string; bytes: Uint8Array; mime: string }> = [];

  for (const field of form.fields) {
    if (field.type !== "file" || !visible.has(field.key) || !field.file) continue;
    const list = filesByKey.get(field.key) ?? [];
    if (list.length === 0) continue;
    if (list.length > field.file.maxFiles) {
      errors[field.key] = `Podés subir hasta ${field.file.maxFiles} archivo${field.file.maxFiles === 1 ? "" : "s"}`;
      continue;
    }
    const kept: Array<{ path: string; name: string; size: number; mime: string }> = [];
    for (const file of list) {
      if (file.bytes.byteLength > field.file.maxMb * 1024 * 1024) {
        errors[field.key] = `El archivo pesa más de ${field.file.maxMb} MB`;
        break;
      }
      const real = sniffUploadMime(file.bytes, file.declaredType);
      if (!real || !field.file.accept.includes(real)) {
        errors[field.key] = "Ese tipo de archivo no está permitido";
        break;
      }
      const ext = EXT_BY_MIME[real] ?? "bin";
      const path = `${uploadPrefix}/${field.key}/${ports.newId()}.${ext}`;
      pendingUploads.push({ path, bytes: file.bytes, mime: real });
      kept.push({ path, name: safeFileName(file.name), size: file.bytes.byteLength, mime: real });
    }
    if (!errors[field.key]) stored[field.key] = kept;
  }

  if (Object.keys(errors).length > 0) {
    if (versionChanged) {
      return fail(409, "form_changed", { message: "El formulario cambió: recargá la página." });
    }
    return fail(400, "invalid", { fields: errors, message: "Revisá los campos marcados." });
  }

  // 10b. Contrato: aceptación, firma y firmante, ANTES de subir nada.
  let signature: { bytes: Uint8Array; path: string } | null = null;
  let contractSave: SaveInput["contract"] = null;
  if (form.type === "contract") {
    if (payload.accepted !== true) return fail(400, "accept_required", { message: "Tenés que aceptar el contrato para poder firmarlo." });
    const config = form.contract;
    const checked = validateSignature({ signature: payload.signature, strokes: payload.signature_strokes, required: config?.signatureRequired ?? true });
    if (!checked.ok) {
      return fail(400, checked.error, {
        message: checked.error === "signature_required" ? "Falta tu firma. Dibujala en el recuadro." : "La firma no es válida. Volvé a dibujarla.",
      });
    }
    const emailField = signerEmailField(form.fields);
    const signerEmail = emailField ? String(result.values[emailField.key] ?? "").trim().toLowerCase() : "";
    if (!emailField || !signerEmail) {
      return fail(400, "invalid", {
        fields: { [emailField?.key ?? "email"]: "Escribí tu email: ahí te mandamos la copia firmada" },
        message: "Revisá los campos marcados.",
      });
    }
    if (checked.bytes) signature = { bytes: checked.bytes, path: `${form.workspaceId}/${form.id}/${payload.idempotency_key}/signature.png` };
    contractSave = {
      signaturePath: signature?.path ?? null,
      legal: buildLegal({
        ip: input.ip,
        userAgent: input.userAgent,
        timezone: payload.client_meta?.timezone,
        locale: payload.client_meta?.locale,
        attribution,
        acceptedLabel: config?.acceptLabel ?? "",
        signatureStrokes: payload.signature_strokes ?? 0,
      }),
      signerName: signerNameFromAnswers(form.fields, result.values),
      signerEmail,
    };
  }

  // Recién acá se sube nada: un envío inválido no deja archivos sueltos.
  for (const upload of pendingUploads) {
    const ok = await ports.upload(upload.path, upload.bytes, upload.mime);
    if (!ok) {
      logResult(form.id, "upload_failed");
      return fail(500, "upload_failed", { message: "No pudimos guardar el archivo. Probá de nuevo." });
    }
  }

  // La imagen de la firma, antes de la RPC: si la RPC falla se descarta.
  if (signature) {
    const stored = await ports.uploadContractFile(signature.path, signature.bytes, "image/png");
    if (!stored) {
      logResult(form.id, "signature_upload_failed");
      return fail(500, "upload_failed", { message: "No pudimos guardar tu firma. Probá de nuevo." });
    }
  }

  // 9. Ocultos `fixed`.
  const values: Record<string, NormalizedValue | unknown> = { ...result.values };
  for (const field of form.fields) {
    if (field.type === "hidden" && field.hidden?.source === "fixed" && field.hidden.value && visible.has(field.key)) {
      values[field.key] = field.hidden.value;
    }
  }
  for (const [key, list] of Object.entries(stored)) values[key] = list;

  // 10. Guardar. El contacto sale del mapeo (con las respuestas ya validadas) o del link firmado.
  // Con el interruptor de contactos apagado (R3) no viaja nada: ni el mapeo ni un link firmado.
  const linksContacts = form.contactConfig.mode !== "none";
  const mapped = linksContacts ? applyContactMappingDetailed(form.fields, form.contactConfig, values, form.customFields) : null;
  const contactHint: Record<string, unknown> = mapped ? { ...mapped.hint } : {};
  const rendersContract = contractNeedsRender(form);
  // El link firmado se verifica si sirve para algo: vincular el contacto o completar las variables del contrato.
  const link = payload.link_token && (linksContacts || rendersContract) ? await ports.verifyLink(form, payload.link_token) : null;
  if (linksContacts && link) {
    contactHint.signed_contact_id = link.contactId;
    if (link.serviceId) contactHint.signed_service_id = link.serviceId;
    if (link.saleId) contactHint.signed_sale_id = link.saleId;
  }

  // 10c. Modo Contrato: el texto que se firma lo arma el SERVIDOR con la plantilla congelada y las respuestas ya
  // validadas (nunca el navegador). La base comprueba que sea esa plantilla con solo los huecos completados (00242).
  const meta = buildMeta(ports, input, payload, mapped?.notes ?? []);
  // El paso del camino sale SOLO de un link firmado válido (nunca de la URL ni del cuerpo): la base completa ese paso.
  if (linksContacts && link?.itemId) meta.service_item_id = link.itemId;
  if (rendersContract) meta.contract_render = await buildContractRender(ports, form, values, link);

  const labeledAnswers = toLabeledAnswers(form.fields, values);
  const saved = await ports.save({
    form,
    idempotencyKey: payload.idempotency_key,
    answers: labeledAnswers,
    attribution,
    meta,
    uploadPrefix: pendingUploads.length > 0 ? uploadPrefix : null,
    contactHint,
    contract: contractSave,
  });

  if (!saved.ok) {
    if (signature) await ports.discardContractFile(signature.path).catch(() => undefined);
    if (saved.error === "already_answered") return fail(409, "already_answered", { message: "Ya respondiste, ¡gracias!" });
    logResult(form.id, "save_failed");
    return fail(500, "server_error", { message: "No pudimos guardar tu respuesta. Probá de nuevo." });
  }

  // 11. Lo que va DESPUÉS del commit: el toque y el aviso. Una falla acá se registra y nada más.
  if (!saved.duplicate) await afterSave(ports, form, saved, attribution, values, input);
  if (payload.partial_session_id && ports.completePartial) {
    try {
      const answeredKeys = form.fields.filter((f) => f.type !== "hidden" && f.key in values).map((f) => f.key);
      await ports.completePartial({ formId: form.id, sessionId: payload.partial_session_id, submissionId: saved.submissionId, answeredKeys });
    } catch {
      console.error(`[forms] no pude cerrar la incompleta (form=${form.id})`);
    }
  }

  // 12. Responder.
  logResult(form.id, saved.duplicate ? "duplicate" : "saved", saved.submissionId);
  return {
    status: 200,
    body: {
      ok: true,
      duplicate: saved.duplicate,
      submission_id: saved.submissionId,
      meta_event_id: capiEventId({ type: "form", submissionId: saved.submissionId, metaEventId: metaEventIdOf(payload.attribution) }),
      success: await successBody(ports, form, {
        submissionId: saved.submissionId,
        values,
        labeled: labeledAnswers,
        attribution,
        contactIsNew: saved.contactId ? saved.contactCreated : null,
        persist: !saved.duplicate,
      }),
    },
  };
}

// ── Piezas ───────────────────────────────────────────────────────────────────

/**
 * Los ocultos, como los resuelve el servidor: un `fixed` nunca viene del navegador (lo pone el servidor) y uno de
 * `attribution` sale de la atribución ya saneada. Lo usan el envío y el guardado parcial (00541).
 */
export function applyHiddenSources(fields: FormField[], answers: Record<string, unknown>, attribution: Record<string, unknown>): Record<string, unknown> {
  const answersIn: Record<string, unknown> = { ...answers };
  for (const field of fields) {
    if (field.type !== "hidden" || !field.hidden) continue;
    if (field.hidden.source === "fixed") delete answersIn[field.key]; // lo pone el servidor
    else if (field.hidden.source === "attribution") {
      const value = field.hidden.param ? attribution[field.hidden.param] : undefined;
      if (typeof value === "string" && value) answersIn[field.key] = value;
      else delete answersIn[field.key];
    }
  }
  return answersIn;
}

/** ¿Este contrato se arma con variables? En modo Contrato siempre; en otro modo, solo si la plantilla tiene alguna. */
export function contractNeedsRender(form: Pick<LoadedForm, "type" | "contract" | "contractText">): boolean {
  if (form.type !== "contract" || !form.contractText) return false;
  return form.contract?.mode === "contract" || templateVariables(form.contractText).length > 0;
}

/** El texto final y la firma del negocio que viajan en `meta.contract_render` (lo guarda `record_contract_signature`). */
async function buildContractRender(
  ports: SubmitPorts,
  form: LoadedForm,
  values: Record<string, unknown>,
  link: VerifiedLink | null,
): Promise<{ text: string; business_signer: { name: string; role: string; signature_path: string } | null }> {
  const answers: Record<string, string> = {};
  for (const field of form.fields) answers[field.key] = answerToText(values[field.key]);
  let linkContext: ContractLinkContext | null = null;
  if (link && ports.contractLinkContext) {
    try {
      linkContext = await ports.contractLinkContext(form, link);
    } catch {
      // Sin los datos del link, esas variables quedan en «—»: la firma sale igual.
      console.error(`[forms] no pude leer los datos del link para el contrato (form=${form.id})`);
    }
  }
  const text = renderContractTemplate(
    form.contractText ?? "",
    contractValues({ answers, link: linkContext, businessName: form.businessName ?? brandName(), date: contractDate(new Date(), form.workspaceTimezone) }),
  );
  const signer = form.contract?.mode === "contract" && form.contract.businessSigner.enabled ? form.contract.businessSigner : null;
  return {
    text,
    business_signer: signer?.signaturePath && signer.name ? { name: signer.name, role: signer.role, signature_path: signer.signaturePath } : null,
  };
}

async function afterSave(
  ports: SubmitPorts,
  form: LoadedForm,
  saved: Extract<SaveResult, { ok: true }>,
  attribution: Record<string, unknown>,
  values: Record<string, unknown>,
  input: Pick<SubmitInput, "ip" | "userAgent">,
): Promise<void> {
  if (saved.contactId) {
    try {
      await ports.recordTouch({ form, submissionId: saved.submissionId, contactId: saved.contactId, attribution });
    } catch {
      // Sin detalles: el error podría traer datos de la persona.
      console.error(`[forms] no pude anotar el toque (form=${form.id}, submission=${saved.submissionId})`);
    }
    // La casilla de marketing: también en una respuesta marcada como spam (un contacto creado sin la
    // casilla no tiene que quedar "Suscripto").
    const action = marketingConsentAction(form, values, saved);
    if (action && ports.applyEmailConsent) {
      try {
        await ports.applyEmailConsent({ form, submissionId: saved.submissionId, contactId: saved.contactId, action });
      } catch {
        console.error(`[forms] no pude aplicar la casilla de emails (form=${form.id}, submission=${saved.submissionId})`);
      }
    }
  }
  // Una respuesta marcada como spam no avisa a nadie.
  if (saved.status === "spam") return;
  if (ports.rememberRequestContext) {
    try {
      await ports.rememberRequestContext({ form, submissionId: saved.submissionId, ip: input.ip, userAgent: input.userAgent });
    } catch {
      console.error(`[forms] no pude guardar el contexto para Meta (form=${form.id}, submission=${saved.submissionId})`);
    }
  }
  try {
    await ports.notify({ form, submissionId: saved.submissionId, contactId: saved.contactId, contactCreated: saved.contactCreated });
  } catch {
    console.error(`[forms] no pude avisar de la respuesta (form=${form.id}, submission=${saved.submissionId})`);
  }
}

/** La atribución de la visita, vuelta a sanear: el navegador no es de fiar. */
export function buildAttribution(payload: Pick<SubmitPayload, "attribution">, cookieHeader: string | null): Record<string, unknown> {
  const attribution = sanitizeAttribution(payload.attribution) as Record<string, unknown>;
  // Las cookies de anuncios del mismo dominio llegan solas en el pedido.
  const cookies = parseCookieHeader(cookieHeader);
  const fromCookies: Record<string, string | undefined> = {
    [COOKIE_KEYS._fbp]: cookies["_fbp"],
    [COOKIE_KEYS._fbc]: cookies["_fbc"],
  };
  for (const [key, value] of Object.entries(fromCookies)) {
    if (value && !attribution[key]) attribution[key] = value.slice(0, 200);
  }
  return attribution;
}

function buildMeta(ports: SubmitPorts, input: SubmitInput, payload: SubmitPayload, contactNotes: ContactNote[]): Record<string, unknown> {
  const origin = payload.origin ?? "public_page";
  return {
    ip_hash: ports.hashIp(input.ip),
    user_agent: input.userAgent ? input.userAgent.slice(0, 300) : null,
    origin,
    // La ruta de la página del sitio, ya limpia (sin query ni hash): el navegador no es de fiar.
    ...(origin === "site" && normalizeSitePath(payload.site_path) ? { site_path: normalizeSitePath(payload.site_path) } : {}),
    timezone: payload.client_meta?.timezone ?? null,
    locale: payload.client_meta?.locale ?? null,
    // El id del evento del Pixel de Meta que mandó la web (para no contar dos veces el mismo lead cuando se sume
    // la API de Conversiones). Es de ESTE envío, no del toque: no va en la atribución.
    ...(metaEventIdOf(payload.attribution) ? { meta_event_id: metaEventIdOf(payload.attribution) } : {}),
    // El id anónimo del navegador que la web le pasó al Pixel (`external_id`): la API de Conversiones lo manda igual,
    // así Meta reconoce a la misma persona. También es del envío: no va en la atribución.
    ...(metaExternalIdOf(payload.attribution) ? { meta_external_id: metaExternalIdOf(payload.attribution) } : {}),
    // Datos que no se pudieron guardar en el contacto (país no reconocido…): el detalle de la respuesta los muestra.
    ...(contactNotes.length > 0 ? { contact_notes: contactNotes.map((n) => ({ ...n, text: n.text.slice(0, 100) })) } : {}),
  };
}

/** Lo que se acepta como id de evento del Pixel: letras, números y `._:-`, hasta 100. */
export const META_EVENT_ID_PATTERN = /^[A-Za-z0-9._:-]{1,100}$/;

/** El `external_id` (id anónimo del navegador) que la web manda dentro de `attribution`, si tiene forma válida. */
export function metaExternalIdOf(attribution: unknown): string | null {
  if (!attribution || typeof attribution !== "object" || Array.isArray(attribution)) return null;
  const raw = (attribution as Record<string, unknown>).external_id;
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  return META_EVENT_ID_PATTERN.test(value) ? value : null;
}

/** El `meta_event_id` que la web manda dentro de `attribution`, si tiene forma válida. */
export function metaEventIdOf(attribution: unknown): string | null {
  if (!attribution || typeof attribution !== "object" || Array.isArray(attribution)) return null;
  const raw = (attribution as Record<string, unknown>).meta_event_id;
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  return META_EVENT_ID_PATTERN.test(value) ? value : null;
}

/**
 * El tope del cuerpo de un envío a este formulario: con archivos o firma (contrato), el grande;
 * solo texto, 64 KB. La ruta lo aplica antes de leer (413).
 */
export function bodyLimitBytes(form: Pick<LoadedForm, "type" | "fields">): number {
  const big = form.type === "contract" || form.fields.some((f) => f.type === "file");
  return big ? FORM_LIMITS.maxBodyMb * 1024 * 1024 : FORM_LIMITS.maxBodyKbNoFiles * 1024;
}

/** Lo que hace la casilla de emails de marketing con la suscripción del contacto (00278). */
export type MarketingConsentAction =
  | { status: "subscribed"; mode: "consent" }
  | { status: "not_subscribed"; mode: "system" };

/**
 * La regla de la casilla "Suscripción a emails de marketing" de un formulario:
 *   - marcada → `subscribed` en modo `consent`: solo saca de "Sin suscribir" (la base nunca
 *     levanta una baja, un rebote ni una queja con este modo);
 *   - sin marcar (o sin responder) y la respuesta CREÓ el contacto → `not_subscribed`;
 *   - sin marcar y el contacto ya existía → nada: un "no" en un formulario no le saca la
 *     suscripción a quien ya la tenía.
 * Sin la casilla mapeada, sin contacto o con el vínculo apagado, nada.
 */
export function marketingConsentAction(
  form: Pick<LoadedForm, "fields" | "contactConfig">,
  values: Record<string, unknown>,
  saved: Pick<SavedContact, "contactId" | "contactCreated">,
): MarketingConsentAction | null {
  if (!saved.contactId || form.contactConfig.mode === "none") return null;
  const entry = form.contactConfig.map.find((m) => m.target === MARKETING_CONSENT_TARGET);
  if (!entry) return null;
  const field = form.fields.find((f) => f.key === entry.fieldKey);
  if (!field || field.type !== "consent") return null;
  if (values[entry.fieldKey] === true) return { status: "subscribed", mode: "consent" };
  return saved.contactCreated ? { status: "not_subscribed", mode: "system" } : null;
}
