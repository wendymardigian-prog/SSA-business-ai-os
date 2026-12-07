import type { Platform } from "@/lib/platforms";
import type { TaskRow } from "@/lib/tasks/types"; // @plantilla-quitar(tareas)
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type { Platform };

export type FlowStatus = "draft" | "published" | "archived";
/** Cola de WhatsApp de las automatizaciones (00420). */
export type SendQueueStatus = "scheduled" | "queued" | "sending" | "sent" | "failed" | "overdue" | "expired" | "discarded";
export type SendQueuePriority = "urgent" | "normal" | "bulk";
export type SendQueueTargetKind = "conversation" | "group" | "number";
export type ConversationStatus = "open" | "closed" | "snoozed";
export type MessageDirection = "inbound" | "outbound";
export type MessageStatus = "pending" | "sent" | "delivered" | "failed";
/** Origen de un saliente (migracion 00074). null en entrantes. */
export type MessageOrigin =
  | "agent"
  | "user"
  | "flow"
  | "sequence"
  | "broadcast"
  | "external";
/** De donde sale la conexion del canal (migracion 00019). */
/**
 * Si el agente pudo entender un mensaje (migracion 00102).
 *
 * `unknown` es el default y es lo que tienen las filas anteriores a la
 * migracion: nunca se evaluaron y no se reprocesan.
 */
export type MessageInterpretability =
  | "text"
  | "transcribed"
  | "described"
  | "label_only"
  | "unreadable"
  | "unknown";

/** El estado de la transcripcion de un audio (migracion 00103). */
export type TranscriptStatus = "none" | "pending" | "ready" | "failed";

export type ChannelProvider = "zernio" | "evolution" | "resend";
export type ChannelConnectionStatus =
  | "connected"
  | "disconnected"
  | "connecting"
  | "error"
  | "unknown";
/** Clase de integracion en integration_configs (migracion 00020). */
export type IntegrationType =
  | "channel"
  | "ai_provider"
  | "email_provider"
  // Etapa 2 (migracion 00081). El CHECK de la tabla acepta los siete.
  | "social_network"
  | "publishing_service"
  | "google"
  | "meta"
  // Servicios A4 (00365): el bot de Slack del negocio para los avisos y la acción «Enviar a Slack».
  | "slack";

/** Proveedores que se conectan por OAuth con la app propia del negocio (00082). */
export type OAuthProvider = "google" | "linkedin" | "threads" | "google_calendar" | "google_drive" | "fathom"; // @plantilla-quitar(llamadas)
// @plantilla-sin(llamadas): export type OAuthProvider = "google" | "linkedin" | "threads" | "google_calendar" | "google_drive";

// @plantilla-desde(llamadas)
// ── Llamadas (00145) ──────────────────────────────────────────────────────
export type CallSource = "fathom" | "manual";
export type CallLinkMethod = "auto_email" | "auto_booking" | "auto_email_booking" | "manual" | "none";
export type CallTypeSource = "rule" | "ai" | "human";
export type CallAnalysisStatus =
  | "classifying"
  | "needs_review"
  | "pending"
  | "analyzing"
  | "analyzed"
  | "not_applicable"
  | "error";
export type CallLeadQualification = "calificado" | "con_reservas" | "no_calificado";

/** Una linea de la transcripcion (Fathom o importada). */
export interface CallTranscriptLine {
  speaker: { display_name: string };
  text: string;
  /** "HH:MM:SS" o "MM:SS". Vacio en una transcripcion importada sin tiempos. */
  timestamp: string;
}

/** Un invitado de la reunion (`calendar_invitees` de Fathom). */
export interface CallAttendee {
  name: string | null;
  email: string | null;
  is_external: boolean | null;
}
// @plantilla-hasta(llamadas)

// @plantilla-desde(formularios)
/** Formularios (migracion 00150). Escribe solo el servidor. */
export type FormRow = {
  id: string;
  workspace_id: string;
  name: string;
  type: "custom" | "survey" | "contract" | "eod";
  status: "draft" | "published" | "paused" | "archived";
  slug: string;
  draft_definition: Json;
  current_version_id: string | null;
  design: Json;
  success: Json;
  /** 00540: caminos con «Destino roto» que ya avisaron: `{ <id del camino | "page" | "fallback">: <id del evento> }`. */
  success_alerts?: Json;
  contact_config: Json;
  survey_config: Json | null;
  contract_config: Json | null;
  /** Solo un reporte de fin de día (00178): `lib/eod/config.ts`. */
  eod_config: Json | null;
  tags_on_submit: string[];
  /** Categorias libres, como etiquetas (00406): `lib/categories.ts`. */
  categories: string[];
  notify_enabled: boolean;
  notify_user_ids: string[];
  /** 00541: cuánto sin actividad cuenta como «sin terminar» (`lib/forms/partial.ts`). */
  partial_settings?: Json;
  published_at: string | null;
  archived_at: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};
// @plantilla-hasta(formularios)

// @plantilla-desde(formularios)
/**
 * Reporte de fin de dia (00180). Escribe solo el servidor. `pending_edit` NO se puede leer
 * con el cliente de un usuario (privilegio por columna): nunca `select("*")` sobre esta tabla.
 */
export type EodReportRow = {
  id: string;
  workspace_id: string;
  form_id: string;
  form_version_id: string | null;
  user_id: string;
  report_date: string;
  status: "draft" | "submitted";
  answers: Json;
  channels: Json;
  metrics: Json;
  pending_edit: Json | null;
  rev: number;
  saved_at: string | null;
  submitted_at: string | null;
  edited_at: string | null;
  edit_count: number;
  created_at: string;
  updated_at: string;
};
// @plantilla-hasta(formularios)

// @plantilla-desde(webhooks)
/**
 * Endpoint de webhooks entrantes (00186). Escribe solo el servidor. `token` y `secret_vault_name`
 * NO se pueden leer con el cliente de un usuario (privilegio por columna): nunca `select("*")`.
 */
export type WebhookEndpointRow = {
  id: string;
  workspace_id: string;
  name: string;
  description: string | null;
  token: string;
  status: "active" | "paused";
  auth_mode: "token";
  secret_vault_name: string | null;
  event_id_path: string | null;
  listen_until: string | null;
  sample_payload: Json | null;
  handler_key: string | null;
  last_received_at: string | null;
  last_error_alert_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};
// @plantilla-hasta(webhooks)

// @plantilla-desde(webhooks)
/** Un envio recibido por un endpoint (00186). Escribe solo el servidor. */
export type InboundWebhookRow = {
  id: string;
  workspace_id: string;
  endpoint_id: string;
  received_at: string;
  status: "received" | "processing" | "processed" | "error" | "ignored" | "captured" | "paused";
  payload: Json | null;
  query: Json | null;
  content_type: string | null;
  size_bytes: number | null;
  ip_prefix: string | null;
  user_agent: string | null;
  external_event_id: string | null;
  body_hash: string | null;
  contact_id: string | null;
  result: Json;
  error_message: string | null;
  reprocess_count: number;
  processing_started_at: string | null;
  processed_at: string | null;
  /** 00515: las cabeceras del envío, saneadas (sin secreto, credenciales ni IP). */
  headers: Json | null;
};
// @plantilla-hasta(webhooks)

// @plantilla-desde(formularios)
/** Version publicada de un formulario: inmutable (migracion 00150). */
export type FormVersionRow = {
  id: string;
  workspace_id: string;
  form_id: string;
  version_number: number;
  definition: Json;
  contract_text: string | null;
  contract_text_sha256: string | null;
  published_by: string | null;
  published_at: string;
  /** 00540: el «Después de enviar» congelado al publicar. NULL en versiones anteriores (usan `forms.success`). */
  success: Json | null;
  created_at: string;
  updated_at: string;
};
// @plantilla-hasta(formularios)

export type FormSubmissionStatus = "received" | "no_contact" | "spam"; // @plantilla-quitar(formularios)

// @plantilla-desde(formularios)
/** Respuesta de un formulario (migracion 00150). Nunca se borra. */
export type FormSubmissionRow = {
  id: string;
  workspace_id: string;
  form_id: string;
  form_version_id: string;
  idempotency_key: string;
  status: FormSubmissionStatus;
  answers: Json;
  contact_id: string | null;
  contact_created: boolean;
  dedupe: Json;
  score: number | null;
  nps_category: "promoter" | "passive" | "detractor" | null;
  once_key: string | null;
  attribution: Json;
  meta: Json;
  upload_prefix: string | null;
  linked_by: string | null;
  linked_at: string | null;
  marked_spam_by: string | null;
  marked_spam_at: string | null;
  /** Para Ventas y CX: sin FK todavia. */
  sale_id: string | null;
  service_id: string | null;
  /** 00540: número de respuesta, correlativo por negocio (lo asigna un trigger; va en el link a la agenda como `rid`). */
  number: number;
  /** 00540: qué camino tomó y el link final (`EndOutcome`, lib/forms/success-paths.ts). */
  outcome: Json | null;
  created_at: string;
  updated_at: string;
};
// @plantilla-hasta(formularios)

// @plantilla-desde(formularios)
/** Respuesta sin enviar (00541): una fila por visita. Escribe solo el servidor; se lee con `can_see_form_partial`. */
export type FormPartialResponseRow = {
  id: string;
  workspace_id: string;
  form_id: string;
  form_version_id: string | null;
  session_id: string;
  answers: Json;
  last_field_key: string | null;
  seen_fields: string[];
  answered_fields: string[];
  step_index: number | null;
  answered_count: number;
  attribution: Json;
  meta: Json;
  status: "in_progress" | "abandoned" | "completed";
  contact_id: string | null;
  contact_created: boolean;
  abandon_event_id: string | null;
  submission_id: string | null;
  abandoned_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};
// @plantilla-hasta(formularios)

export type ContractPdfStatus = "pending" | "generated" | "failed"; // @plantilla-quitar(formularios)
export type ContractEmailStatus = "pending" | "sent" | "retrying" | "not_sent"; // @plantilla-quitar(formularios)

// @plantilla-desde(formularios)
/** Firma de un contrato (migracion 00157). La evidencia no se puede cambiar. */
export type ContractSignatureRow = {
  id: string;
  workspace_id: string;
  submission_id: string;
  form_id: string;
  form_version_id: string;
  text_sha256: string;
  signer_name: string;
  signer_email: string;
  contact_id: string | null;
  signature_path: string | null;
  signed_at: string;
  /** Metadata legal (la IP va en claro solo aca). */
  legal: Json;
  pdf_path: string | null;
  pdf_status: ContractPdfStatus;
  pdf_attempts: number;
  email_status: ContractEmailStatus;
  email_attempts: number;
  email_next_retry_at: string | null;
  email_sent_at: string | null;
  email_last_error: string | null;
  sale_id: string | null;
  service_id: string | null;
  /** Modo Contrato (00242): el texto exacto que se firmó, su huella y la firma del negocio estampada. */
  rendered_text: string | null;
  rendered_sha256: string | null;
  business_signer: Json | null;
  created_at: string;
  updated_at: string;
};
// @plantilla-hasta(formularios)

// @plantilla-desde(llamadas)
export type CallRow = {
  id: string;
  workspace_id: string;
  source: CallSource;
  external_id: string | null;
  connection_id: string | null;
  title: string;
  fathom_url: string | null;
  share_url: string | null;
  recorded_at: string;
  scheduled_start_at: string | null;
  scheduled_end_at: string | null;
  duration_seconds: number | null;
  recorded_by_email: string | null;
  recorded_by_user_id: string | null;
  /** El area de la grabacion. null = Sin clasificar (00300). */
  area_id: string | null;
  /** El tipo de reunion o, si solo se sabe el area, el area (00300). */
  category_id: string | null;
  /** Area y tipo con sus nombres: la misma forma que bookings.category_snapshot. */
  category_snapshot: Json | null;
  classification_source: "human" | "booking" | "rule" | "connection" | "ai" | null;
  /** Nadie se presento: es una marca, no un tipo. */
  no_show: boolean;
  /** Con que clasificacion se hizo el ultimo analisis. */
  analyzed_category_id: string | null;
  analysis_profile_id: string | null;
  /** Entro por una importacion del historial (00297): no dispara automatizaciones y no se analiza sola. */
  imported_from_history: boolean;
  attendees: CallAttendee[];
  transcript: CallTranscriptLine[];
  transcript_language: string | null;
  participants_count: number | null;
  speakers_count: number | null;
  people_count: number | null;
  contact_id: string | null;
  booking_id: string | null;
  link_method: CallLinkMethod;
  linked_by: string | null;
  linked_at: string | null;
  classification_rule: string | null;
  classification_confidence: number | null;
  analysis_status: CallAnalysisStatus;
  analysis_status_reason: string | null;
  analysis_error: string | null;
  /** Lo que dijo la IA. Inmutable salvo corrida nueva. */
  analysis_ai: Json | null;
  /** Lo vigente (corregible). */
  analysis: Json | null;
  analysis_edited: boolean;
  closer_score: number | null;
  lead_score: number | null;
  lead_qualification: CallLeadQualification | null;
  outcome: string | null;
  main_objection: string | null;
  followup_at: string | null;
  has_open_alerts: boolean;
  quotes_total: number | null;
  quotes_verified: number | null;
  analysis_prompt_version: number | null;
  rubric_snapshot: Json | null;
  rubric_version: number | null;
  analysis_model: string | null;
  analysis_run_id: string | null;
  analyzed_at: string | null;
  summary: Json | null;
  summary_status: "none" | "pending" | "done" | "error";
  memory_status: "none" | "applied" | "conflict" | "skipped";
  memory_applied_at: string | null;
  ideas_created_at: string | null;
  knowledge_document_id: string | null;
  /** Servicios A4 (00366): el servicio de la reunión (sin clave foránea), cómo quedó vinculada y las propuestas del analizador. */
  service_id?: string | null;
  service_link?: "auto" | "booking" | "manual" | "review" | null;
  proposals?: Json;
  objections: Json;
  raw_payload: Json | null;
  created_by: string | null;
  archived_at: string | null;
  archived_by: string | null;
  created_at: string;
  updated_at: string;
};
// @plantilla-hasta(llamadas)

/** En que estado esta una conexion OAuth (00082). */
export type OAuthConnectionStatus = "active" | "attention" | "revoked" | "error";

// ── Agenda (Etapa 4) ────────────────────────────────────────────────────────
export type TimeFormat = "12h" | "24h";
export type CalendarAccessRole = "owner" | "writer" | "reader" | "freeBusyReader";
export type OutOfOfficeReason = "vacation" | "travel" | "sick" | "other";
export type LocationType = "google_meet" | "manual";
export type EventTypeStatus = "active" | "hidden" | "inactive";
export type SchedulingType = "individual" | "round_robin" | "collective";
export type PeriodType = "rolling_calendar" | "rolling_business" | "range" | "unlimited";
export type ContactAssignmentMode = "none" | "setter_if_empty" | "vendedor_if_empty";
export type BookingStatusKey =
  | "scheduled" | "confirmed" | "rescheduled"
  | "no_show"
  | "followup_warm" | "followup_cold" | "sale" | "not_qualified"
  | "cancelled_not_qualified" | "cancelled_no_response" | "cancelled_other";
export type BookingStatusGroup = "active" | "no_show" | "outcome" | "cancelled";
export type BookingOrigin = "public_page" | "embed" | "manual" | "agent" | "api";
export type CancelledByType = "invitee" | "host" | "system";
export type GoogleSyncStatus = "pending" | "synced" | "failed" | "not_applicable";
/** Estados de una idea de contenido (00083). */
export type ContentIdeaStatus = "nueva" | "aprobada" | "descartada";

/** Etapa del embudo de una idea o pieza (migracion 00116). Lista fija en codigo. */
export type FunnelStage = "tofu" | "mofu" | "bofu";
/** Estados de una pieza de contenido (00083). Desde `scheduled` se derivan. */
export type ContentPostStatus =
  | "draft"
  | "in_production"
  | "in_review"
  | "approved"
  | "scheduled"
  | "publishing"
  | "published"
  | "partially_published"
  | "failed";
/** Quien escribio el copy (00083). */
export type CopySource = "manual" | "ai" | "mixed";
/** Estado de una publicacion en una red (00083). Null en las externas. */
/**
 * `uploading`: la media se esta subiendo al proveedor y todavia no hay nada
 * agendado alla (D5). No es `publishing`: nadie esta publicando, y el
 * barrido de publicaciones trabadas no tiene que tocarla.
 */
export type SocialPostStatus =
  | "uploading"
  | "scheduled"
  | "publishing"
  | "published"
  | "failed"
  | "cancelled";
/** Tipo de media de una publicacion (00083). */
export type SocialPostMediaType =
  | "image" | "carousel" | "reel" | "story" | "video" | "short" | "text" | "document";
/** Por que se guardo una version del post (00083). */
export type VersionReason =
  | "status_change" | "manual_save" | "resume_after_idle" | "ai_generation" | "restore"
  /** Contenido v4, C6: el autoguardado de verdad, y aprobar por separado de un cambio de estado cualquiera. */
  | "edit" | "approve";

/** De donde salio un comentario guardado (00086). */
export type CommentSource = "webhook" | "sync";
/** Nivel de un insight de Meta Ads (00086). */
export type AdsLevel = "account" | "campaign" | "adset" | "ad";

/** Redes sociales en las que el sistema publica o lee metricas (00082). */
export type SocialPlatform = "instagram" | "tiktok" | "youtube" | "linkedin" | "threads";

/** Estado de procesamiento de un documento de la base de conocimiento (00049). */
export type KnowledgeStatus = "processing" | "pending" | "ready" | "error";
/** Por que se vinculo un remitente a un contacto ya existente (migracion 00025). */
export type ContactLinkReason = "channel" | "phone" | "email" | "username";
/** Entidades que registra el audit log (migracion 00023). */
export type AuditEntityType =
  /** Una automatizacion: reintentar un paso desde Ejecuciones (00317). */
  | "flow"
  | "contact"
  | "contact_note"
  | "conversation"
  | "channel"
  | "workspace"
  | "workspace_member"
  | "csv_import"
  | "sequence"
  | "sequence_enrollment"
  /** Configuracion de un agente de IA (Fase 3). */
  | "agent"
  /** Instrucciones de una tarea de IA, no un agente (migracion 00137). */
  | "ai_task"
  /** Una propuesta de un agente o del asistente del equipo, aprobada o rechazada (00441). */
  | "ai_proposal"
  /** Una etiqueta del workspace: su efecto sobre el agente (Bloque 2d-A). */
  | "tag"
  /** Patrones de mensajes (Bloque 4): categorías y textos. */
  | "message_category"
  | "message_text"
  /** Agenda (Etapa 4). */
  | "scheduling_profile"
  | "oauth_connection"
  | "calendar"
  | "availability_schedule"
  | "out_of_office"
  | "booking_category"
  | "event_type"
  | "booking"
  /** La banca de recursos: textos y audios en una sola tabla (migracion 00105/00106). */
  | "response_asset"
  /** Cambiar el publicador por defecto de una cuenta social (Bloque G, G7). */
  | "social_account"
  /** Una llamada de venta (Llamadas, 00145). La configuracion de sus tareas se audita sobre "workspace".  @plantilla-quitar(llamadas) */
  | "call" // @plantilla-quitar(llamadas)
  /** Formularios (00150): el formulario, una respuesta y la firma de un contrato.  @plantilla-quitar(formularios) */
  | "form" // @plantilla-quitar(formularios)
  | "form_submission" // @plantilla-quitar(formularios)
  | "contract_signature" // @plantilla-quitar(formularios)
  /** El catalogo, las reglas de asignacion, la venta y el pago (00159 a 00168). */
  | "product"
  | "product_variant"
  | "assignment_rule"
  | "sale" // @plantilla-quitar(ventas)
  | "payment" // @plantilla-quitar(ventas)
  /** Reporte de fin de dia (00180). Una correccion la escribe `submit_eod_report` (00181).  @plantilla-quitar(formularios) */
  | "eod_report" // @plantilla-quitar(formularios)
  /** Webhooks entrantes (00186): el endpoint (Extra L).  @plantilla-quitar(webhooks) */
  | "webhook_endpoint" // @plantilla-quitar(webhooks)
  /** Un anuncio del catalogo de Meta (00191): el vinculo manual con una pieza de Contenido (Extra L, Tiron 2, A2). */
  | "meta_ad"
  // @plantilla-desde(disenador)
  /** Diseñador IA (00320): un diseño o una generación, y una plantilla (publicar, despublicar, generar, anular, archivar). */
  | "design"
  | "design_template"
  // @plantilla-hasta(disenador)
  /** Tareas (00196). Las RPC de 00197 escriben `task.completed`, `task.date_shifted`, `task.blockers_changed` y `task.deleted`.  @plantilla-quitar(tareas) */
  /** Finanzas (Extra I, 00225): gastos, plantillas recurrentes y proveedores. Las categorias y la configuracion se auditan sobre "workspace".  @plantilla-quitar(finanzas) */
  | "expense" // @plantilla-quitar(finanzas)
  | "recurring_expense" // @plantilla-quitar(finanzas)
  | "vendor" // @plantilla-quitar(finanzas)
  /** Comisiones (Extra I, 00231): una comision y una regla de comision. Los roles de comision se auditan sobre "workspace".  @plantilla-quitar(comisiones) */
  | "commission" // @plantilla-quitar(comisiones)
  | "commission_rule" // @plantilla-quitar(comisiones)
  /** Una publicacion de una red (Extra I, F43): su responsable cuando no tiene pieza. */
  | "social_post"
  | "task"; // @plantilla-quitar(tareas)
/** Acciones que registra el audit log (migracion 00023). */
export type AuditAction =
  | "create"
  | "update"
  /** La Papelera (00410): se eliminó un registro con su foto, o se restauró. */
  | "trash.deleted"
  | "trash.restored"
  /** Cola de WhatsApp (00420): pausar, reanudar, vaciar, lo masivo, el calentamiento y los ajustes de la cola. */
  | "send_queue.paused"
  | "send_queue.resumed"
  | "send_queue.bulk_paused"
  | "send_queue.bulk_resumed"
  | "send_queue.emptied"
  | "send_queue.warmup"
  | "send_queue.settings"
  | "send_queue.schedule_applied"
  /** La guardia de entrega (00287): el freno automatico pauso el marketing; una persona lo reanudo; cambio el tope. */
  | "email_marketing.paused"
  | "email_marketing.resumed"
  | "email_marketing.settings"
  /** Suscripcion a emails (00271): cambio del estado de email (lo escribe set_email_status). */
  | "email_status"
  /** Suscripcion a emails (00271): no se pudo heredar el estado al poner una direccion (nunca en silencio). */
  | "email_status_inherit_failed"
  /** Pipeline (00245): el agente de IA cambió el estado de setter (se puede revertir). */
  | "setter_status"
  /** Pipeline (00245): cambiaron las listas de estados del negocio. */
  | "contact_statuses.updated"
  /** Calificacion (00329): el agente de IA cambio el nivel de calificacion (se puede revertir). */
  | "qualification"
  /** Calificacion (00329): cambiaron los nombres o la rubrica de los niveles. */
  | "qualification_settings.updated"
  | "delete"
  | "restore"
  | "assign"
  | "link"
  | "import"
  | "do_not_contact"
  /** Se marco o se quito un conocido (00256). Lo escribe el trigger contacts_known_effects. */
  | "known"
  /** Se marco o se quito un cliente (00268). Lo escribe el trigger contacts_customer_effects. */
  | "customer"
  /** Un evento del CRM disparo un flow (Fase 2, F3/F4). */
  | "automation_triggered"
  /** Se inscribio un contacto en una secuencia (Fase 2, F13/F15). */
  | "enroll"
  /** Al inscribir habia otra secuencia viva en el mismo canal (F13). */
  | "collision_detected"
  /** Un admin decidio que hacer con una colision (F13). */
  | "collision_resolved"
  /** Se frenaron secuencias del contacto (F11: respondio
  /** Se frenaron secuencias del contacto (F11: respondio; o decision de un admin). */
  | "sequence_paused"
  /** Se reanudo una inscripcion pausada. */
  | "sequence_resumed"
  /** La conversacion paso a una persona (agente o nodo Human Takeover). */
  | "human_takeover"
  /** Se encendio o apago el agente en una conversacion. */
  | "agent_toggled"
  /** Un flow pauso o reanudo el agente en una conversacion. */
  | "agent_paused"
  | "agent_resumed"
  /** Se guardo o se restauro una version del system prompt. */
  | "prompt_version"
  /** Propuestas de la IA y reglas aprendidas (00441, 00442). */
  | "ai_proposal.approved"
  | "ai_proposal.rejected"
  | "ai_rule.proposed"
  | "ai_rule.accepted"
  | "ai_rule.discarded"
  | "ai_rule.retired"
  /** Se eligio (o se saco) el modelo de una tarea de IA (00138). changes.model {old,new}. */
  | "model_changed"
  /** Se cambio el tope mensual de gasto de una tarea de IA (00440). changes.monthly_cap_usd {old,new}. */
  | "cap_changed"
  /** El agente etiqueto un contacto (Fase 3, Bloque 2b). changes.tags {old,new}. */
  | "tag"
  /** El agente cambio la temperatura del lead. */
  | "temperature"
  /** El agente programo el proximo seguimiento. */
  | "followup"
  /** El agente guardo el resumen acumulativo del contacto. */
  | "summary"
  /** Una persona revirtio una accion del agente. metadata.reverted_audit_id. */
  | "revert"
  /**
   * El agente paso un lead calificado al WhatsApp de Ana: el mensaje salio con
   * el link. entity contact, performed_by_agent_id, metadata.reason = texto
   * preescrito. No se revierte (un mensaje enviado no se deshace).
   */
  | "whatsapp_handoff"
  /**
   * Una etiqueta con efecto apago el agente y/o asigno el contacto, o se
   * libero al sacarla (Bloque 2d-A, 00073). Lo escriben los triggers.
   */
  | "tag_effect"
  // Mejoras de Chat: el agente no pudo interpretar un mensaje y escalo (F10),
  // y alguien lo resolvio (F11).
  | "needs_human"
  | "needs_human_resolved"
  /** Agenda (Etapa 4). */
  | "scheduling_profile.created"
  | "scheduling_profile.updated"
  | "google_calendar.connected"
  | "google_calendar.disconnected"
  | "schedule.created"
  | "schedule.updated"
  | "schedule.deleted"
  | "out_of_office.created"
  | "out_of_office.updated"
  | "out_of_office.deleted"
  | "category.created"
  | "category.updated"
  | "category.archived"
  | "event_type.created"
  | "event_type.updated"
  | "event_type.host_changed"
  // Eventos rotatorios (00557): reglas y participantes del reparto, y el usuario de agenda del negocio.
  | "event_type.round_robin_rules"
  | "event_type.round_robin_add"
  | "event_type.round_robin_update"
  | "event_type.round_robin_pause"
  | "event_type.round_robin_resume"
  | "event_type.round_robin_remove"
  | "event_type.round_robin_move"
  | "workspace.scheduling_username"
  | "event_type.deleted"
  | "booking.created"
  | "booking.rescheduled"
  | "booking.cancelled"
  /** Una persona del equipo reabrió una reunión cancelada (`lib/scheduling/booking/reopen.ts`). */
  | "booking.reopened"
  | "booking.updated"
  | "booking.status_changed"
  | "booking.sync_ok"
  | "booking.sync_failed"
  /** 00430: una reunión movida en Google Calendar a una hora que acá estaba ocupada. */
  | "booking.google_move_rejected"
  /** Agenda v2 (00130): su horario dejó/volvió a contar como ocupado. */
  | "booking.slot_released"
  | "booking.slot_occupied"
  /** Agenda v2: cambió de anfitrión. */
  | "booking.host_changed"
  /** El agente mando un recurso de audio de la banca. performed_by_agent_id, entity response_asset. */
  | "agent_asset_sent"
  /** Llamadas (modulo Fathom + analizador). entity call, salvo que se aclare.  @plantilla-quitar(llamadas) */
  | "call.ingested" // @plantilla-quitar(llamadas)
  | "call.imported" // @plantilla-quitar(llamadas)
  | "call.linked" // @plantilla-quitar(llamadas)
  | "call.unlinked" // @plantilla-quitar(llamadas)
  | "call.type_changed" // @plantilla-quitar(llamadas)
  | "call.analyzed" // @plantilla-quitar(llamadas)
  | "call.section_edited" // @plantilla-quitar(llamadas)
  | "call.regenerated" // @plantilla-quitar(llamadas)
  | "call.objection" // @plantilla-quitar(llamadas)
  /** Tareas (Extra A): crear, editar, reabrir; las RPC de 00197 escriben las demas.  @plantilla-quitar(tareas) */
  | "task.created" // @plantilla-quitar(tareas)
  | "task.updated" // @plantilla-quitar(tareas)
  | "task.reopened" // @plantilla-quitar(tareas)
  | "task.completed" // @plantilla-quitar(tareas)
  | "task.date_shifted" // @plantilla-quitar(tareas)
  | "task.blockers_changed" // @plantilla-quitar(tareas)
  | "task.deleted" // @plantilla-quitar(tareas)
  | "call.objection_resolved" // @plantilla-quitar(llamadas)
  | "call.archived" // @plantilla-quitar(llamadas)
  /** Servicios A4: el vínculo de una reunión con su servicio (F135), sus propuestas (F143) y la carga a mano (F141). */
  | "call.service_linked" // @plantilla-quitar(servicios)
  | "call.proposal_approved" // @plantilla-quitar(servicios)
  | "call.proposal_edited" // @plantilla-quitar(servicios)
  | "call.proposal_discarded" // @plantilla-quitar(servicios)
  | "call.proposal_failed" // @plantilla-quitar(servicios)
  | "call.manual_summary" // @plantilla-quitar(servicios)
  /** La causa de baja corregida o quitada a mano desde la reunión. */
  | "call.churn_cause_set" // @plantilla-quitar(llamadas)
  /** Servicios A4: el aviso de reunión sin grabación (F139), la evidencia de un paso (F147) y los topes de cartera (F151). */
  | "svc.call_missing_recording" // @plantilla-quitar(servicios)
  | "svc.evidence_added" // @plantilla-quitar(servicios)
  | "svc.evidence_removed" // @plantilla-quitar(servicios)
  | "svc.capacity_changed" // @plantilla-quitar(servicios)
  | "svc.task_closed_by_service" // @plantilla-quitar(servicios)
  | "svc.upgrade_interest" // @plantilla-quitar(servicios)
  /** Extra I, MP: los metodos de pago del negocio (entity workspace) y la correccion de la comision de un pago.  @plantilla-quitar(ventas) */
  | "payment_methods.updated" // @plantilla-quitar(ventas)
  | "payment.fee_corrected" // @plantilla-quitar(ventas)
  /** Finanzas (Extra I). Entity expense, salvo que se aclare.  @plantilla-quitar(finanzas) */
  | "expense.created" // @plantilla-quitar(finanzas)
  | "expense.updated" // @plantilla-quitar(finanzas)
  | "expense.paid" // @plantilla-quitar(finanzas)
  | "expense.payment_reverted" // @plantilla-quitar(finanzas)
  | "expense.voided" // @plantilla-quitar(finanzas)
  | "expense.receipt_uploaded" // @plantilla-quitar(finanzas)
  | "expense.receipt_removed" // @plantilla-quitar(finanzas)
  | "expense.overdue" // @plantilla-quitar(finanzas)
  | "expense.auto_created" // @plantilla-quitar(finanzas)
  | "expense.auto_updated" // @plantilla-quitar(finanzas)
  | "expense.auto_voided_zero" // @plantilla-quitar(finanzas)
  | "expense.auto_reactivated" // @plantilla-quitar(finanzas)
  | "expense.auto_closed" // @plantilla-quitar(finanzas)
  | "expense.drift_detected" // @plantilla-quitar(finanzas)
  | "expense.drift_ignored" // @plantilla-quitar(finanzas)
  | "expense.adjustment_created" // @plantilla-quitar(finanzas)
  /** Entity recurring_expense. */
  | "recurring.created" // @plantilla-quitar(finanzas)
  | "recurring.updated" // @plantilla-quitar(finanzas)
  | "recurring.paused" // @plantilla-quitar(finanzas)
  | "recurring.reactivated" // @plantilla-quitar(finanzas)
  | "recurring.expense_generated" // @plantilla-quitar(finanzas)
  | "recurring.backfilled" // @plantilla-quitar(finanzas)
  /** Entity vendor. */
  | "vendor.created" // @plantilla-quitar(finanzas)
  | "vendor.updated" // @plantilla-quitar(finanzas)
  | "vendor.archived" // @plantilla-quitar(finanzas)
  | "vendor.restored" // @plantilla-quitar(finanzas)
  /** Entity workspace: las categorias y la configuracion de Finanzas.  @plantilla-quitar(finanzas) */
  | "finance.categories_updated" // @plantilla-quitar(finanzas)
  | "finance.settings_updated" // @plantilla-quitar(finanzas)
  /** Entity workspace: la configuración de atribución (Extra I, F31). */
  | "attribution.settings_updated"
  /** Entity social_post: se cambió el responsable de una publicación sin pieza (Extra I, F43). changes.assigned_to {old,new}. */
  | "social_post.assignee_changed"
  /** Formularios (entity form, salvo que se aclare). `form.published` lo escribe la funcion SQL.  @plantilla-quitar(formularios) */
  | "form.created" // @plantilla-quitar(formularios)
  | "form.updated" // @plantilla-quitar(formularios)
  | "form.published" // @plantilla-quitar(formularios)
  | "form.paused" // @plantilla-quitar(formularios)
  | "form.resumed" // @plantilla-quitar(formularios)
  | "form.archived" // @plantilla-quitar(formularios)
  | "form.restored" // @plantilla-quitar(formularios)
  | "form.duplicated" // @plantilla-quitar(formularios)
  | "form.slug_changed" // @plantilla-quitar(formularios)
  | "form.contact_config_changed" // @plantilla-quitar(formularios)
  | "form.flow_created" // @plantilla-quitar(formularios)
  | "form.flow_toggled" // @plantilla-quitar(formularios)
  | "form.flow_updated" // @plantilla-quitar(formularios)
  /** Entity form_submission. */
  | "submission.linked" // @plantilla-quitar(formularios)
  | "submission.spam" // @plantilla-quitar(formularios)
  | "submission.unspam" // @plantilla-quitar(formularios)
  /** Entity contact: lo escribe la funcion SQL del envio (actor sistema, "Formulario: <nombre>"). */
  | "contact.created"
  | "contact.linked"
  /** Entity contact: un webhook entrante actualizo un contacto que ya existia (Extra L).  @plantilla-quitar(webhooks) */
  | "contact.updated"
  /** Entity contact: una persona vinculo, ignoro o quito el vinculo de un toque con un anuncio de Meta (Extra L, AT3). */
  | "attribution.meta_linked"
  | "attribution.meta_ignored"
  | "attribution.meta_unlinked"
  | "attribution.meta_rule_saved"
  | "attribution.meta_rule_deleted"
  /** Entity meta_ad: una persona vinculo un anuncio con una pieza de Contenido, o lo desvinculo (Tiron 2, A2). */
  | "content_link.linked"
  | "content_link.unlinked"
  /** Entity meta_ad: una persona escribio, cambio o borro la transcripcion del video del anuncio (00323). */
  | "transcript.updated"
  | "transcript.cleared"
  /** Entity eod_report: una correccion de un reporte enviado (con lo que cambio). */
  | "eod.edited" // @plantilla-quitar(formularios)
  /** Entity contract_signature. */
  | "contract.email_resent" // @plantilla-quitar(formularios)
  | "contract.pdf_regenerated" // @plantilla-quitar(formularios)
  /** Catalogo (entity product o product_variant). Los escribe el trigger `catalog_audit` (00170). */
  | "product.created"
  | "product.updated"
  | "product.status_changed"
  | "product.deleted"
  | "variant.created"
  | "variant.updated"
  | "variant.price_changed"
  | "variant.archived"
  | "variant.restored"
  | "variant.deleted"
  /** Solo filas viejas: antes de la 00169 las duplicaciones y las versiones de precio se registraban asi. */
  | "variant.duplicated"
  | "version.draft_created"
  | "version.draft_updated"
  | "version.draft_deleted"
  | "version.published"
  /** Asignacion (entity assignment_rule; la automatica es entity contact, actor sistema). */
  | "assignment_rule.updated"
  | "assignment.automatic"
  /** Reglas de asignacion de conversaciones (00255): alta y archivo (entity assignment_rule). */
  | "assignment_rule.created"
  | "assignment_rule.archived"
  /** Ventas (entity sale).  @plantilla-quitar(ventas) */
  | "sale.created" // @plantilla-quitar(ventas)
  | "sale.updated" // @plantilla-quitar(ventas)
  | "sale.attribution_changed" // @plantilla-quitar(ventas)
  | "sale.repriced" // @plantilla-quitar(ventas)
  | "sale.cancelled" // @plantilla-quitar(ventas)
  | "sale.subscription_cancelled" // @plantilla-quitar(ventas)
  | "sale.refunded" // @plantilla-quitar(ventas)
  | "sale.contract_sent" // @plantilla-quitar(ventas)
  /** Pagos (entity payment).  @plantilla-quitar(ventas) */
  | "payment.created" // @plantilla-quitar(ventas)
  | "payment.paid" // @plantilla-quitar(ventas)
  | "payment.reverted" // @plantilla-quitar(ventas)
  | "payment.rescheduled" // @plantilla-quitar(ventas)
  | "payment.uncollectible" // @plantilla-quitar(ventas)
  | "payment.restored" // @plantilla-quitar(ventas)
  | "payment.cancelled" // @plantilla-quitar(ventas)
  | "payment.overdue" // @plantilla-quitar(ventas)
  | "payment.refund" // @plantilla-quitar(ventas)
  | "payment.receipt_uploaded" // @plantilla-quitar(ventas)
  /** Webhooks entrantes (entity webhook_endpoint). Nunca llevan el token ni el secreto.  @plantilla-quitar(webhooks) */
  | "webhook_endpoint.created" // @plantilla-quitar(webhooks)
  | "webhook_endpoint.updated" // @plantilla-quitar(webhooks)
  | "webhook_endpoint.paused" // @plantilla-quitar(webhooks)
  | "webhook_endpoint.resumed" // @plantilla-quitar(webhooks)
  | "webhook_endpoint.token_regenerated" // @plantilla-quitar(webhooks)
  | "webhook_endpoint.secret_changed" // @plantilla-quitar(webhooks)
  | "webhook_endpoint.sample_saved" // @plantilla-quitar(webhooks)
  | "webhook_endpoint.deleted" // @plantilla-quitar(webhooks)
  | "webhook_endpoint.reprocessed" // @plantilla-quitar(webhooks)
  /** Comisiones (Extra I, entity commission). `generated`, `voided` (automatica) y `payout_released` los escribe la base (00231).  @plantilla-quitar(comisiones) */
  | "commission.generated" // @plantilla-quitar(comisiones)
  | "commission.voided" // @plantilla-quitar(comisiones)
  | "commission.payout_released" // @plantilla-quitar(comisiones)
  | "commission.payout_assigned" // @plantilla-quitar(comisiones)
  | "commission.person_assigned" // @plantilla-quitar(comisiones)
  | "commission.adjustment_created" // @plantilla-quitar(comisiones)
  /** Entity workspace: los roles de comision.  @plantilla-quitar(comisiones) */
  | "commission.roles_updated" // @plantilla-quitar(comisiones)
  /** Entity commission_rule. */
  | "commission_rule.created" // @plantilla-quitar(comisiones)
  | "commission_rule.updated" // @plantilla-quitar(comisiones)
  | "commission_rule.paused" // @plantilla-quitar(comisiones)
  | "commission_rule.resumed" // @plantilla-quitar(comisiones)
  | "commission_rule.archived" // @plantilla-quitar(comisiones)
  | "commission_rule.reordered" // @plantilla-quitar(comisiones)
  // @plantilla-desde(disenador)
  /** Diseñador IA (entity design / design_template). Lo que cambia el estado público queda en el historial. */
  | "design.created"
  | "design.renamed"
  | "design.duplicated"
  | "design.archived"
  | "design.restored"
  | "design.deleted"
  | "design.version_restored"
  | "design.published"
  | "design.unpublished"
  | "design.public_options_changed"
  | "design.voided"
  | "design.generated"
  | "design.regenerated"
  | "design.email_sent"
  | "design.content_linked"
  | "design.content_unlinked"
  | "design_template.created"
  | "design_template.settings_changed"
  | "design_template.archived"
  | "design_template.automation_created";
  // @plantilla-hasta(disenador)
  // @plantilla-sin(disenador): ;
/** Quien hizo la accion (migracion 00144). */
export type AuditActorType = "user" | "agent" | "system" | "webhook";
/** Los 6 tipos de campo personalizado (CHECK de la migracion 00001). */
export type CustomFieldType = "text" | "number" | "boolean" | "date" | "url" | "email";
/** Temperatura del lead (migracion 00022). */
export type LeadTemperature = "cold" | "warm" | "hot";
/** De donde sale `contacts.avatar_url` (migracion 00104, F16). */
export type AvatarSource = "external" | "storage" | "manual";
/** Como termino un envio de email (migracion 00021). */
export type EmailLogStatus =
  | "sent"
  | "failed"
  | "skipped_not_configured"
  // Suscripcion a emails (00272): la puerta `canSendEmailTo` lo salteo.
  | "skipped_unsubscribed"
  | "skipped_bounced"
  | "skipped_complained"
  | "skipped_do_not_contact"
  | "skipped_unverifiable"
  // 00278: marketing a quien nunca acepto (la casilla de un formulario sin marcar).
  | "skipped_not_subscribed"
  // 00287: la guardia aparto el lugar antes de mandar (el envio la cierra en sent/failed).
  | "reserved"
  // 00287: el contacto no tiene email.
  | "skipped_no_email";
/** La categoria de un email (00287): lo que cuenta el tope diario de marketing. */
export type EmailLogCategory = "marketing" | "transactional";
export type BroadcastStatus =
  | "draft"
  | "scheduled"
  | "sending"
  // 00285: pausado a mano (la cola no toma sus destinatarios hasta reanudar).
  | "paused"
  | "completed"
  | "cancelled";

/** Estado de un destinatario de broadcast, el item de la cola de envios (00285). */
export type BroadcastRecipientStatus = "pending" | "sending" | "sent" | "failed" | "skipped" | "cancelled";
/**
 * `cancelled`: un aviso relativo que ya no corresponde se
 * anula en vez de borrarse, y el runner solo toma `pending`.
 */
export type JobStatus = "pending" | "processing" | "completed" | "failed" | "cancelled";

/** Que origino una llamada a IA (migracion 00059). */
export type AgentRunSource =
  | "agent"
  | "flow_ai_node"
  | "sequence_ai_step"
  | "kb_indexing"
  | "conversation_summary"
  /** Corridas del clasificador de patrones y su evaluacion (00076, Bloques 4-5). */
  | "message_classification"
  | "message_classification_eval"
  /** Etapa 2 (00085): generar guion y caption, y analizar anuncios con IA. */
  | "content_copy"
  | "ads_analysis"
  /** «Vincular anuncios» (00318): propone a qué anuncio corresponde un grupo sin vincular. */
  | "ads_matching"
  // Mejoras de Chat (00103). Los dos van SIN agent_id: no los pide un agente,
  // los pide el sistema al recibir un mensaje.
  | "audio_transcription"
  | "media_description"
  // @plantilla-desde(disenador)
  /** Diseñador IA (00321): crear y cambiar diseños con IA, revisión automática y estilos propios. */
  | "designer"
  // @plantilla-hasta(disenador)
  // Llamadas (00148): clasificar, analizar, corregir con IA, probar el borrador y resumir.  @plantilla-quitar(llamadas)
  | "call_classification" // @plantilla-quitar(llamadas)
  | "call_analysis" // @plantilla-quitar(llamadas)
  | "call_correction" // @plantilla-quitar(llamadas)
  | "call_summary" // @plantilla-quitar(llamadas)
  | "call_prompt_test" // @plantilla-quitar(llamadas)
  /** El tutor del programa en el portal (Servicios A1, 00352). Lo escribe el portal (Parte 2). */ // @plantilla-quitar(servicios)
  | "portal_tutor" // @plantilla-quitar(servicios)
  /** El asistente del equipo (00444): cada respuesta, con sus consultas y propuestas. */
  | "assistant"
  | "portal_project_review"; // @plantilla-quitar(proyectos)
export type AgentRunTrigger =
  | "inbound_message"
  | "cron_close"
  | "manual"
  | "flow_node"
  | "sequence_step"
  | "job";
/**
 * Resultado de un run. `running` = abierto (el run se crea antes de llamar al
 * proveedor); `completed` = fuentes que no "responden" (indexacion).
 */
export type AgentRunStatus =
  | "running"
  | "responded"
  | "escalated"
  | "skipped_automation"
  /** No actuo por una palanca: apagado, canal, conversacion, pausa (migracion 00065). */
  | "skipped"
  | "blocked_guardrail"
  | "completed"
  | "error"
  /** El turno dejo un borrador en vez de enviar (modo borrador, migracion 00070). */
  | "drafted"
  /** El turno se retiro porque ya hubo una respuesta (verificacion, 00076/00077). */
  | "already_answered";
/** Estado de un borrador del agente (migracion 00070). */
export type AgentDraftStatus =
  | "pending"
  | "sending"
  | "sent"
  | "failed"
  | "discarded"
  | "superseded"
  | "regenerated"
  /** La ventana de mensajeria cerro sin enviarse (migracion 00260). Ya no se puede enviar. */
  | "expired";
/** Modo de entrega del agente en un canal (agents.channel_modes, migracion 00070). */
/** Modo de entrega del agente en un canal: envía directo, deja borrador, o decide por reglas (F9). */
export type AgentChannelMode = "send" | "draft" | "rules";
/** Acción por defecto de las reglas de respuesta (agents.response_rules_default, 00077). */
export type ResponseRuleAction = "send" | "draft" | "skip";
export type AgentRunStepKind = "model_call" | "kb_search" | "tool_call" | "guardrail";
export type KnowledgeFallback = "escalate" | "general";
export type CostLimitAction = "notify" | "disable";
export type TriggerType =
  | "keyword"
  | "postback"
  | "quick_reply"
  | "welcome"
  | "default"
  | "comment_keyword"
  // Contacto nuevo, eventos del CRM e inactividad.
  | "new_contact"
  | "crm_event"
  | "inactivity"
  // Etapa 2: el email como canal (CHECK de la migracion 00087).
  | "email_received"
  // Etapa 4: agenda (CHECK de la migracion 00100). Los tres ultimos se
  // calculan contra la hora de la reunion y los agenda un job.
  | "booking_created"
  | "booking_rescheduled"
  | "booking_cancelled"
  | "booking_updated"
  | "booking_ended"
  | "booking_status_changed"
  | "booking_before_start"
  | "booking_after_end"
  | "booking_after_created"
  // Llamadas (CHECK de la migracion 00149): una llamada con contacto queda  @plantilla-quitar(llamadas)
  // analizada, o se vincula un contacto a una llamada.  @plantilla-quitar(llamadas)
  | "call_analyzed" // @plantilla-quitar(llamadas)
  | "call_linked" // @plantilla-quitar(llamadas)
  // Formularios (CHECK de la migracion 00155): un envio por tipo de formulario.  @plantilla-quitar(formularios)
  | "form_submitted" // @plantilla-quitar(formularios)
  | "survey_answered" // @plantilla-quitar(formularios)
  | "contract_signed" // @plantilla-quitar(formularios)
  | "form_abandoned" // @plantilla-quitar(formularios)
  // Ventas (CHECK de la migracion 00166): un cambio de estado = un evento; los dos ultimos son relativos al vencimiento.  @plantilla-quitar(ventas)
  | "sale_created" // @plantilla-quitar(ventas)
  | "sale_status_changed" // @plantilla-quitar(ventas)
  | "payment_created" // @plantilla-quitar(ventas)
  | "payment_status_changed" // @plantilla-quitar(ventas)
  | "payment_before_due" // @plantilla-quitar(ventas)
  | "payment_after_due" // @plantilla-quitar(ventas)
  /** Reporte de fin de dia (00183): el primer disparador sin contacto.  @plantilla-quitar(formularios) */
  | "eod_submitted" // @plantilla-quitar(formularios)
  /** Un envio llego a un endpoint de webhooks entrantes (00187). Corre directo, sin la cola `automation_events`.  @plantilla-quitar(webhooks) */
  | "webhook_received" // @plantilla-quitar(webhooks)
  /** Tareas (00199): se completo una tarea / quedo vencida. Atienden tambien eventos sin contacto.  @plantilla-quitar(tareas) */
  | "task_completed" // @plantilla-quitar(tareas)
  | "task_overdue" // @plantilla-quitar(tareas)
  // Grupos de WhatsApp (CHECK de la migracion 00282): alguien se unio, reacciono o voto en un grupo activado.
  | "whatsapp_group_joined"
  | "whatsapp_group_reaction"
  | "whatsapp_group_poll_vote"
  // Servicios (CHECK de la migracion 00336): los 26 disparadores del modulo.  @plantilla-quitar(servicios)
  | "service_created" // @plantilla-quitar(servicios)
  | "service_started" // @plantilla-quitar(servicios)
  | "service_ending_soon" // @plantilla-quitar(servicios)
  | "service_status_changed" // @plantilla-quitar(servicios)
  | "service_extended" // @plantilla-quitar(servicios)
  | "service_paused" // @plantilla-quitar(servicios)
  | "service_resumed" // @plantilla-quitar(servicios)
  | "service_phase_started" // @plantilla-quitar(servicios)
  | "service_phase_completed" // @plantilla-quitar(servicios)
  | "service_item_completed" // @plantilla-quitar(servicios)
  | "service_item_overdue" // @plantilla-quitar(servicios)
  | "service_light_changed" // @plantilla-quitar(servicios)
  | "program_lesson_completed" // @plantilla-quitar(servicios)
  | "program_module_completed" // @plantilla-quitar(servicios)
  | "quiz_passed" // @plantilla-quitar(servicios)
  | "quiz_failed" // @plantilla-quitar(servicios)
  | "task_submission_received" // @plantilla-quitar(servicios)
  | "task_submission_reviewed" // @plantilla-quitar(servicios)
  | "live_session_missed" // @plantilla-quitar(servicios)
  | "challenge_started" // @plantilla-quitar(servicios)
  | "challenge_occurrence_due_soon" // @plantilla-quitar(servicios)
  | "challenge_occurrence_overdue" // @plantilla-quitar(servicios)
  | "challenge_completed" // @plantilla-quitar(servicios)
  | "points_level_up" // @plantilla-quitar(servicios)
  | "service_upgrade_interest" // @plantilla-quitar(servicios)
  | "certificate_issued" // @plantilla-quitar(servicios)
  | "portal_access_expiring" // @plantilla-quitar(servicios)
  | "portal_access_expired" // @plantilla-quitar(servicios)
  | "service_relative" // @plantilla-quitar(servicios)
  | "service_phase_periodic" // @plantilla-quitar(servicios)
  | "service_metric_reached" // @plantilla-quitar(servicios)
  | "affiliate_lead_created" // @plantilla-quitar(ventas)
  | "affiliate_sale_created" // @plantilla-quitar(ventas)
  | "affiliate_assignment_expired" // @plantilla-quitar(ventas)
  // «En una fecha y hora» (sin contacto): lo corre un trabajo de la cola agendado al publicar.
  | "scheduled_time"
  | "daily_agenda";
export type FlowSessionStatus =
  | "active"
  | "completed"
  | "expired"
  | "cancelled";
export type NodeType =
  | "trigger"
  | "sendMessage"
  | "condition"
  | "delay"
  | "addTag"
  | "removeTag"
  | "setCustomField"
  | "httpRequest"
  | "goToFlow"
  | "subscribe"
  | "unsubscribe"
  | "humanTakeover"
  | "commentReply"
  | "privateReply"
  | "abSplit"
  | "smartDelay"
  | "aiResponse"
  | "enrollSequence"
  /** Mandar un recurso de la banca (texto, audio, video, imagen, archivo o enlace). */
  | "sendAsset"
  /** Pausar / reanudar el agente de IA en la conversacion (Fase 3). */
  | "pauseAgent"
  | "resumeAgent"
  /** "Condiciones": caminos en orden, el primero que se cumple, y "Si no". */
  | "branch";

export type SequenceStatus = "draft" | "active" | "paused";
/**
 * Estado de una inscripcion a una secuencia.
 *
 * "paused" es una frenada reversible; el motivo esta en paused_reason y decide
 * si se puede reanudar. La unica pausa que NO se reanuda sola ni a mano es la
 * de opt-out: volver a escribirle a alguien que pidio que no lo contacten es
 * una decision explicita de una persona, y se hace re-inscribiendolo.
 */
export type SequenceEnrollmentStatus = "active" | "paused" | "completed" | "cancelled";

/**
 * Por que quedo pausada una inscripcion (migracion 00042).
 *
 * Se guarda como texto libre en la base para que sumar un motivo no pida DDL,
 * pero estos son los que el sistema escribe hoy.
 */
export type SequencePauseReason =
  /** El lead respondio por ese canal (F11). */
  | "contact_replied"
  /** Pidio no ser contactado, o esta marcado como tal. */
  | "opt_out"
  /** Se pauso la secuencia entera. */
  | "sequence_paused"
  /** No hay conversacion abierta por donde escribirle. */
  | "no_conversation"
  /** Un admin la freno al resolver una colision (F13). */
  | "collision";

/** Como se resolvio una colision de secuencias (F13). */
export type SequenceCollisionResolution =
  | "kept_both"
  | "paused_other"
  | "removed_other"
  | "removed_this";

export interface SequenceStep {
  type: "message" | "delay" | "aiMessage" | "asset";
  /**
   * "Tipo de email" (suscripcion a emails, E2): solo cuenta cuando la inscripcion va por un canal de email. Sin
   * guardar = marketing (no le llega a quien se dio de baja, y su baja pausa la inscripcion).
   */
  emailCategory?: "marketing" | "transactional";
  /** Texto del paso de mensaje. Admite {{variables}} del contacto. */
  content?: string;
  /** Espera del paso de delay, en minutos. */
  delayMinutes?: number;
  /**
   * Consigna para el modelo, en los pasos de IA (F10).
   *
   * A diferencia del nodo AI Response de un flow, aca no hay un mensaje
   * entrante al que contestar: hay una instruccion ("escribile recordandole
   * que la promo vence manana"). Admite {{variables}}.
   */
  prompt?: string;
  /** Proveedor de IA. Si falta, se usa el que este conectado. */
  provider?: string;
  /** Modelo. Si falta, el que tenga por defecto el proveedor. */
  model?: string;
  temperature?: number;
  maxTokens?: number;
  /** Cuantos mensajes del hilo se le pasan al modelo como contexto. */
  contextMessages?: number;
  /**
   * Paso "Recurso": un recurso de la banca (texto, audio, video, imagen,
   * archivo o enlace), por el mismo camino que usan los flows
   * (lib/response-assets/deliver.ts). `assetId` es lo que manda; `assetName`
   * es solo para mostrarlo sin leer la banca.
   */
  assetId?: string;
  assetName?: string;
  /** Un texto propio que acompaña al recurso: reemplaza al del recurso. */
  caption?: string;
}

export interface Database {
  public: {
    Tables: {
      message_categories: {
        Row: {
          id: string;
          workspace_id: string;
          direction: "inbound" | "outbound";
          name: string;
          description: string | null;
          examples: string[];
          is_fallback: boolean;
          created_by: "model" | "user" | "system";
          created_by_user_id: string | null;
          merged_into_id: string | null;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          direction: "inbound" | "outbound";
          name: string;
          description?: string | null;
          examples?: string[];
          is_fallback?: boolean;
          created_by: "model" | "user" | "system";
          created_by_user_id?: string | null;
          merged_into_id?: string | null;
          archived_at?: string | null;
        };
        Update: {
          name?: string;
          description?: string | null;
          examples?: string[];
          merged_into_id?: string | null;
          archived_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      message_texts: {
        Row: {
          id: string;
          workspace_id: string;
          direction: "inbound" | "outbound";
          normalized_text: string;
          sample_text: string;
          category_id: string | null;
          confidence: number | null;
          source: "rule" | "model" | "human" | null;
          prompt_version: number | null;
          run_id: string | null;
          is_button: boolean;
          classified_at: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          review_result: "ok" | "corrected" | null;
          first_seen_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          direction: "inbound" | "outbound";
          normalized_text: string;
          sample_text: string;
          category_id?: string | null;
          confidence?: number | null;
          source?: "rule" | "model" | "human" | null;
          prompt_version?: number | null;
          run_id?: string | null;
          is_button?: boolean;
          classified_at?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          review_result?: "ok" | "corrected" | null;
          first_seen_at?: string;
        };
        Update: {
          category_id?: string | null;
          confidence?: number | null;
          source?: "rule" | "model" | "human" | null;
          prompt_version?: number | null;
          run_id?: string | null;
          is_button?: boolean;
          classified_at?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          review_result?: "ok" | "corrected" | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      workspaces: {
        Row: {
          /** Roles de comision (00231): { roles: [...] }. */ // @plantilla-quitar(comisiones)
          commission_settings: Json; // @plantilla-quitar(comisiones)
          /** Atribución orgánica (00230): comentarios que crean contactos, días de herencia y valores por defecto de los links. */
          attribution_settings: Json;
          /** Crear los 7 flujos sugeridos al crear un evento (Etapa 4, F49). */
          scheduling_auto_create_flows?: boolean;
          scheduling_public_base_url?: string | null;
          /** El usuario del link de los eventos rotatorios del negocio (00557). */
          scheduling_username?: string | null;
          id: string;
          name: string;
          slug: string;
          /** Tope de WhatsApp automáticos por contacto y día (00420). null = apagado. */
          send_contact_caps?: Json | null;
          /** Alerta de un número que deja de entregar (00420). null = 30 minutos. */
          send_lane_alert?: Json | null;
          ai_api_key: string | null;
          ai_provider: string;
          global_keywords: Json | null;
          /** Frases que marcan "no contactar" al recibir un mensaje (migracion 00027). */
          opt_out_phrases: string[];
          lead_scope_enabled: boolean; // @plantilla-quitar(proyecto)
          unassigned_leads_visible_to_members: boolean; // @plantilla-quitar(proyecto)
          // @plantilla-desde(proyecto)
          /**
           * Si se guardan localmente los entrantes de los canales de Zernio
           * (Instagram). Apagado, el receptor no inserta (migracion 00053).
           */
          persist_zernio_inbound: boolean;
          // @plantilla-hasta(proyecto)
          /**
           * Si se copia a nuestro Storage la media que llega por el chat
           * (00102). Apagado, el mensaje queda solo con la URL del proveedor,
           * que vence.
           */
          persist_chat_media: boolean;
          /** Dias que se conserva el archivo de un adjunto del chat. 0 = nunca (00102). */
          chat_media_retention_days: number;
          /**
           * Si el agente escala a una persona cuando no puede interpretar un
           * mensaje de la rafaga (00103). Prendido es el comportamiento
           * correcto; se puede apagar si genera demasiado escalado.
           */
          agent_escalate_on_unreadable: boolean;
          /** Dias que se conserva la media publicada. 0 = nunca se borra (00083). */
          content_media_retention_days: number;
          /** Voz de marca para generar copy (00085). */
          content_copy_settings: Json;
          /** Zona horaria IANA del negocio (migracion 00075). */
          timezone: string;
          /** Metodos de pago que ofrece el selector de Ventas (00159). */ // @plantilla-quitar(ventas)
          enabled_payment_methods: string[]; // @plantilla-quitar(ventas) // @plantilla-quitar(ventas)
          payment_methods: Json;
          finance_settings: Json; // @plantilla-quitar(finanzas)
          /** Pipeline de contactos (00245): las listas de estados de setter y de vendedor. */
          contact_status_settings: Json;
          /** Calificacion (00329): nombre y descripcion de los 5 niveles. */
          qualification_settings: Json;
          /** A quien van los chats de un conocido, por cuenta (00256). */
          known_contacts_settings: Json;
          team_alerts_settings: Json;
          // @plantilla-desde(disenador)
          /** Diseñador IA (00319): estilos propios, fuentes y paleta extra. */
          design_settings: Json;
          // @plantilla-hasta(disenador)
          website_settings: Json; // @plantilla-quitar(formularios)
          customer_contacts_settings: Json;
          /** Tope de descuento de una venta, en %. NULL = sin tope (00161). */ // @plantilla-quitar(ventas)
          max_discount_percent: number | null; // @plantilla-quitar(ventas)
          overdue_grace_days: number; // @plantilla-quitar(ventas)
          sales_auto_create_flows: boolean; // @plantilla-quitar(ventas)
          ai_background_settings: Json;
          /** Marca y tono de ESTE negocio (00266). NULL = los de la instalacion (lib/brand.ts, lib/ai/language-style.ts). */
          brand_name: string | null;
          brand_logo_path: string | null;
          brand_color: string | null;
          ai_language_style: string | null;
          /** Direccion postal opcional del pie de los emails de marketing (00270). */
          email_footer_address: string | null;
          /** Topes globales de gasto de IA del workspace. NULL = sin tope (migracion 00058). */
          ai_daily_cost_limit_usd: number | null;
          ai_monthly_cost_limit_usd: number | null;
          ai_daily_limit_action: CostLimitAction;
          ai_monthly_limit_action: CostLimitAction;
          ai_spend_alert_pct: number | null;
          /** Version activa de las instrucciones de cada tarea de IA (migracion 00137). {} = todas en el texto del sistema. */
          ai_task_prompt_active: Json;
          /** 00138: el modelo elegido por tarea de IA. */
          ai_task_models: Json;
          ai_task_limits: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          /** Roles de comision (00231): { roles: [...] }. */ // @plantilla-quitar(comisiones)
          commission_settings?: Json; // @plantilla-quitar(comisiones)
          /** Atribución orgánica (00230): comentarios que crean contactos, días de herencia y valores por defecto de los links. */
          attribution_settings?: Json;
          id?: string;
          name: string;
          slug: string;
          ai_api_key?: string | null;
          ai_provider?: string;
          global_keywords?: Json | null;
          opt_out_phrases?: string[];
          lead_scope_enabled?: boolean; // @plantilla-quitar(proyecto)
          unassigned_leads_visible_to_members?: boolean; // @plantilla-quitar(proyecto)
          persist_zernio_inbound?: boolean; // @plantilla-quitar(proyecto)
          persist_chat_media?: boolean;
          chat_media_retention_days?: number;
          agent_escalate_on_unreadable?: boolean;
          content_media_retention_days?: number;
          content_copy_settings?: Json;
          scheduling_auto_create_flows?: boolean;
          scheduling_public_base_url?: string | null;
          /** El usuario del link de los eventos rotatorios del negocio (00557). */
          scheduling_username?: string | null;
          timezone?: string;
          enabled_payment_methods?: string[]; // @plantilla-quitar(ventas) // @plantilla-quitar(ventas)
          payment_methods?: Json;
          finance_settings?: Json; // @plantilla-quitar(finanzas)
          contact_status_settings?: Json;
          qualification_settings?: Json;
          /** A quien van los chats de un conocido, por cuenta (00256). */
          known_contacts_settings?: Json;
          team_alerts_settings?: Json;
          design_settings?: Json; // @plantilla-quitar(disenador)
          website_settings?: Json; // @plantilla-quitar(formularios)
          customer_contacts_settings?: Json;
          max_discount_percent?: number | null; // @plantilla-quitar(ventas)
          overdue_grace_days?: number; // @plantilla-quitar(ventas)
          sales_auto_create_flows?: boolean; // @plantilla-quitar(ventas)
          ai_background_settings?: Json;
          brand_name?: string | null;
          brand_logo_path?: string | null;
          brand_color?: string | null;
          ai_language_style?: string | null;
          email_footer_address?: string | null;
          ai_daily_cost_limit_usd?: number | null;
          ai_monthly_cost_limit_usd?: number | null;
          ai_daily_limit_action?: CostLimitAction;
          ai_monthly_limit_action?: CostLimitAction;
          ai_spend_alert_pct?: number | null;
          ai_task_prompt_active?: Json;
          ai_task_models?: Json;
          ai_task_limits?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          send_contact_caps?: Json | null;
          send_lane_alert?: Json | null;
          /** Roles de comision (00231): { roles: [...] }. */ // @plantilla-quitar(comisiones)
          commission_settings?: Json; // @plantilla-quitar(comisiones)
          /** Atribución orgánica (00230): comentarios que crean contactos, días de herencia y valores por defecto de los links. */
          attribution_settings?: Json;
          id?: string;
          name?: string;
          slug?: string;
          ai_api_key?: string | null;
          ai_provider?: string;
          global_keywords?: Json | null;
          opt_out_phrases?: string[];
          lead_scope_enabled?: boolean; // @plantilla-quitar(proyecto)
          unassigned_leads_visible_to_members?: boolean; // @plantilla-quitar(proyecto)
          persist_zernio_inbound?: boolean; // @plantilla-quitar(proyecto)
          persist_chat_media?: boolean;
          chat_media_retention_days?: number;
          agent_escalate_on_unreadable?: boolean;
          content_media_retention_days?: number;
          content_copy_settings?: Json;
          scheduling_auto_create_flows?: boolean;
          scheduling_public_base_url?: string | null;
          /** El usuario del link de los eventos rotatorios del negocio (00557). */
          scheduling_username?: string | null;
          timezone?: string;
          enabled_payment_methods?: string[]; // @plantilla-quitar(ventas) // @plantilla-quitar(ventas)
          payment_methods?: Json;
          finance_settings?: Json; // @plantilla-quitar(finanzas)
          contact_status_settings?: Json;
          qualification_settings?: Json;
          /** A quien van los chats de un conocido, por cuenta (00256). */
          known_contacts_settings?: Json;
          team_alerts_settings?: Json;
          design_settings?: Json; // @plantilla-quitar(disenador)
          website_settings?: Json; // @plantilla-quitar(formularios)
          customer_contacts_settings?: Json;
          max_discount_percent?: number | null; // @plantilla-quitar(ventas)
          overdue_grace_days?: number; // @plantilla-quitar(ventas)
          sales_auto_create_flows?: boolean; // @plantilla-quitar(ventas)
          ai_background_settings?: Json;
          brand_name?: string | null;
          brand_logo_path?: string | null;
          brand_color?: string | null;
          ai_language_style?: string | null;
          email_footer_address?: string | null;
          ai_daily_cost_limit_usd?: number | null;
          ai_monthly_cost_limit_usd?: number | null;
          ai_daily_limit_action?: CostLimitAction;
          ai_monthly_limit_action?: CostLimitAction;
          ai_spend_alert_pct?: number | null;
          ai_task_prompt_active?: Json;
          ai_task_models?: Json;
          ai_task_limits?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      // @plantilla-desde(formularios)
      forms: {
        Row: FormRow;
        Insert: Partial<FormRow> & { workspace_id: string; name: string; type: FormRow["type"]; slug: string };
        Update: Partial<Omit<FormRow, "id" | "workspace_id">>;
        Relationships: [];
      };
      // @plantilla-hasta(formularios)
      // @plantilla-desde(formularios)
      eod_reports: {
        Row: EodReportRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      // @plantilla-hasta(formularios)
      // @plantilla-desde(webhooks)
      webhook_endpoints: {
        Row: WebhookEndpointRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      inbound_webhooks: {
        Row: InboundWebhookRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      // @plantilla-hasta(webhooks)
      // @plantilla-desde(formularios)
      form_versions: {
        Row: FormVersionRow;
        Insert: Partial<FormVersionRow> & { workspace_id: string; form_id: string; version_number: number; definition: Json };
        Update: never;
        Relationships: [];
      };
      form_submissions: {
        Row: FormSubmissionRow;
        Insert: Partial<FormSubmissionRow> & {
          workspace_id: string;
          form_id: string;
          form_version_id: string;
          idempotency_key: string;
          status: FormSubmissionStatus;
          answers: Json;
        };
        Update: Partial<Omit<FormSubmissionRow, "id" | "workspace_id">>;
        Relationships: [];
      };
      form_partial_responses: {
        Row: FormPartialResponseRow;
        Insert: Partial<FormPartialResponseRow> & { workspace_id: string; form_id: string; session_id: string };
        Update: Partial<Omit<FormPartialResponseRow, "id" | "workspace_id" | "form_id" | "session_id">>;
        Relationships: [];
      };
      contract_signatures: {
        Row: ContractSignatureRow;
        Insert: Partial<ContractSignatureRow> & {
          workspace_id: string;
          submission_id: string;
          form_id: string;
          form_version_id: string;
          text_sha256: string;
          signer_email: string;
          legal: Json;
        };
        Update: Partial<Omit<ContractSignatureRow, "id" | "workspace_id">>;
        Relationships: [];
      };
      // @plantilla-hasta(formularios)
      // @plantilla-desde(llamadas)
      calls: {
        Row: CallRow;
        Insert: Partial<Omit<CallRow, "id" | "workspace_id" | "source" | "title" | "recorded_at">> & {
          id?: string;
          workspace_id: string;
          source: CallSource;
          title: string;
          recorded_at: string;
        };
        Update: Partial<Omit<CallRow, "id" | "workspace_id">>;
        Relationships: [];
      };
      // @plantilla-hasta(llamadas)
      workspace_roles: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          description: string | null;
          /** owner/admin/member si es de sistema; null si es personalizado. */
          system_role: "owner" | "admin" | "member" | null;
          /** { keys: [...], scopes: { leads, conversations } }. */
          permissions: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          description?: string | null;
          system_role?: "owner" | "admin" | "member" | null;
          permissions?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          description?: string | null;
          permissions?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };

      workspace_members: {
        Row: {
          workspace_id: string;
          user_id: string;
          role: string;
          /**
           * El rol con los permisos finos (00088). `role` sigue siendo
           * owner/admin/member: un rol personalizado es siempre un `member`
           * con permisos de mas, asi ninguna policy vieja cambia.
           */
          role_id: string | null;
          created_at: string;
          /** Graba llamadas de venta (00145). */ // @plantilla-quitar(llamadas)
          /** Correos alternos con los que graba en Fathom o Zoom (00145). */ // @plantilla-quitar(llamadas)
          closer_emails: string[]; // @plantilla-quitar(llamadas)
        };
        Insert: {
          workspace_id: string;
          user_id: string;
          role?: string;
          role_id?: string | null;
          created_at?: string;
          closer_emails?: string[]; // @plantilla-quitar(llamadas)
        };
        Update: {
          role?: string;
          role_id?: string | null;
          closer_emails?: string[]; // @plantilla-quitar(llamadas)
        };
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      channels: {
        Row: {
          id: string;
          workspace_id: string;
          platform: Platform;
          late_account_id: string;
          username: string | null;
          display_name: string | null;
          profile_picture: string | null;
          webhook_id: string | null;
          is_active: boolean;
          last_comment_cursor: string | null;
          comment_rules: Json | null;
          provider: ChannelProvider;
          evolution_instance: string | null;
          connection_status: ChannelConnectionStatus;
          last_connected_at: string | null;
          last_error: string | null;
          disconnected_notified_at: string | null;
          /** Ventana de mensajeria en horas; NULL = default por plataforma (00070). */
          messaging_window_hours: number | null;
          /** El techo de ritmo de los envios masivos por este canal (00285). null = el de siempre. */
          send_policy: Json | null;
          /** La direccion que recibe y desde la que se responde (00087). */
          email_address: string | null;
          /** Avance de la importacion de conversaciones desde Zernio (00267, lib/inbox-import/state.ts). */
          inbox_import: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          platform: Platform;
          late_account_id: string;
          username?: string | null;
          display_name?: string | null;
          profile_picture?: string | null;
          webhook_id?: string | null;
          is_active?: boolean;
          last_comment_cursor?: string | null;
          comment_rules?: Json | null;
          provider?: ChannelProvider;
          evolution_instance?: string | null;
          connection_status?: ChannelConnectionStatus;
          last_connected_at?: string | null;
          last_error?: string | null;
          disconnected_notified_at?: string | null;
          messaging_window_hours?: number | null;
          send_policy?: Json | null;
          inbox_import?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          platform?: Platform;
          late_account_id?: string;
          username?: string | null;
          display_name?: string | null;
          profile_picture?: string | null;
          webhook_id?: string | null;
          is_active?: boolean;
          last_comment_cursor?: string | null;
          comment_rules?: Json | null;
          provider?: ChannelProvider;
          evolution_instance?: string | null;
          connection_status?: ChannelConnectionStatus;
          last_connected_at?: string | null;
          last_error?: string | null;
          disconnected_notified_at?: string | null;
          messaging_window_hours?: number | null;
          send_policy?: Json | null;
          inbox_import?: Json | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "channels_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      contacts: {
        Row: {
          id: string;
          workspace_id: string;
          display_name: string | null;
          /** manual = una persona edito el nombre (00358); NULL = lo puso un camino automatico. */
          display_name_source: "manual" | null;
          email: string | null;
          avatar_url: string | null;
          /** De donde sale avatar_url (migracion 00104, F16). Default 'external'. */
          avatar_source: AvatarSource;
          /** Quien refirio a este contacto (00161). */
          referred_by_user_id: string | null;
          referred_by_contact_id: string | null;
          /** Se escribe al asignar a mano setter o vendedor: la asignacion automatica no lo toca mas. */
          assignment_locked_at: string | null;
          /** Salud de pago (F31): la recalcula el servidor. */ // @plantilla-quitar(ventas)
          payment_health: Json; // @plantilla-quitar(ventas)
          /** Cuando se actualizo avatar_url por ultima vez (migracion 00104, F16). */
          avatar_updated_at: string | null;
          is_subscribed: boolean;
          /**
           * Suscripcion a emails (00270). Solo lectura: se cambia con set_email_status
           * (00271) via lib/email/subscription.ts. Por eso no esta en Insert ni Update.
           */
          email_status: "subscribed" | "not_subscribed" | "unsubscribed" | "bounced" | "complained";
          email_status_at: string | null;
          email_status_source: string | null;
          email_subscribed_at: string | null;
          email_unsubscribe_token: string;
          last_interaction_at: string | null;
          metadata: Json | null;
          // Datos de CRM (migracion 00022)
          phone: string | null;
          secondary_email: string | null;
          country: string | null;
          instagram_username: string | null;
          tiktok_username: string | null;
          youtube_channel_id: string | null;
          linkedin_profile_url: string | null;
          whatsapp_phone: string | null;
          twitter_username: string | null;
          facebook_id: string | null;
          setter_id: string | null;
          vendedor_id: string | null;
          next_followup_date: string | null;
          do_not_contact: boolean;
          do_not_contact_reason: string | null;
          do_not_contact_at: string | null;
          /** Conocido (00256). */
          is_known: boolean;
          known_marked_by: string | null;
          known_marked_at: string | null;
          is_customer: boolean;
          customer_marked_by: string | null;
          customer_marked_at: string | null;
          customer_source: string | null;
          /** Zona IANA del contacto (Etapa 4, 00095). La aprende la agenda y la confirma el agente. */
          timezone: string | null;
          ai_conversation_summary: string | null;
          /** Cuando se actualizo la memoria del agente (00070). */
          ai_summary_updated_at: string | null;
          lead_temperature: LeadTemperature | null;
          attribution: Json;
          /**
           * Pipeline (00245). Solo lectura: se escriben con `set_contact_status`
           * (un trigger rechaza cualquier otro cambio), por eso no estan en Insert ni en Update.
           */
          setter_status: string | null;
          setter_status_at: string | null;
          setter_status_by_agent: boolean;
          closer_status: string | null;
          closer_status_at: string | null;
          last_status_role: "setter" | "closer" | null;
          last_status: string | null;
          last_status_at: string | null;
          /**
           * Nivel de calificacion 1-5 (00329). Solo lectura: se escribe con
           * `set_contact_qualification` (un trigger rechaza cualquier otro cambio).
           */
          qualification_level: number | null;
          qualification_at: string | null;
          qualification_by_agent: boolean;
          /** Producto de interes y su variante opcional (00246). */
          interest_product_id: string | null;
          interest_variant_id: string | null;
          /** Notas internas del contacto, en un solo texto (migracion 00033). */
          notes: string | null;
          /**
           * La calcula la base (migracion 00032): true cuando no hay con que
           * reconocer a la persona. Solo lectura — PostgREST rechaza escribir
           * en una columna generada, por eso no esta en Insert ni en Update.
           */
          is_anonymous: boolean;
          /** Cuando escribio la persona por primera vez (00298). Lo mantienen triggers. */
          first_inbound_at: string | null;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          display_name?: string | null;
          /** manual = una persona edito el nombre (00358); NULL = lo puso un camino automatico. */
          display_name_source?: "manual" | null;
          email?: string | null;
          avatar_url?: string | null;
          avatar_source?: AvatarSource;
          referred_by_user_id?: string | null;
          referred_by_contact_id?: string | null;
          assignment_locked_at?: string | null;
          payment_health?: Json; // @plantilla-quitar(ventas)
          avatar_updated_at?: string | null;
          is_subscribed?: boolean;
          last_interaction_at?: string | null;
          metadata?: Json | null;
          phone?: string | null;
          secondary_email?: string | null;
          country?: string | null;
          instagram_username?: string | null;
          tiktok_username?: string | null;
          youtube_channel_id?: string | null;
          linkedin_profile_url?: string | null;
          whatsapp_phone?: string | null;
          twitter_username?: string | null;
          facebook_id?: string | null;
          setter_id?: string | null;
          vendedor_id?: string | null;
          next_followup_date?: string | null;
          do_not_contact?: boolean;
          do_not_contact_reason?: string | null;
          do_not_contact_at?: string | null;
          /** Conocido (00256). */
          is_known?: boolean;
          known_marked_by?: string | null;
          known_marked_at?: string | null;
          is_customer?: boolean;
          customer_marked_by?: string | null;
          customer_marked_at?: string | null;
          customer_source?: string | null;
          timezone?: string | null;
          ai_conversation_summary?: string | null;
          ai_summary_updated_at?: string | null;
          lead_temperature?: LeadTemperature | null;
          attribution?: Json;
          interest_product_id?: string | null;
          interest_variant_id?: string | null;
          notes?: string | null;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          display_name?: string | null;
          /** manual = una persona edito el nombre (00358); NULL = lo puso un camino automatico. */
          display_name_source?: "manual" | null;
          email?: string | null;
          avatar_url?: string | null;
          avatar_source?: AvatarSource;
          referred_by_user_id?: string | null;
          referred_by_contact_id?: string | null;
          assignment_locked_at?: string | null;
          payment_health?: Json; // @plantilla-quitar(ventas)
          avatar_updated_at?: string | null;
          is_subscribed?: boolean;
          last_interaction_at?: string | null;
          metadata?: Json | null;
          phone?: string | null;
          secondary_email?: string | null;
          country?: string | null;
          instagram_username?: string | null;
          tiktok_username?: string | null;
          youtube_channel_id?: string | null;
          linkedin_profile_url?: string | null;
          whatsapp_phone?: string | null;
          twitter_username?: string | null;
          facebook_id?: string | null;
          setter_id?: string | null;
          vendedor_id?: string | null;
          next_followup_date?: string | null;
          do_not_contact?: boolean;
          do_not_contact_reason?: string | null;
          do_not_contact_at?: string | null;
          /** Conocido (00256). */
          is_known?: boolean;
          known_marked_by?: string | null;
          known_marked_at?: string | null;
          is_customer?: boolean;
          customer_marked_by?: string | null;
          customer_marked_at?: string | null;
          customer_source?: string | null;
          timezone?: string | null;
          ai_conversation_summary?: string | null;
          ai_summary_updated_at?: string | null;
          lead_temperature?: LeadTemperature | null;
          attribution?: Json;
          interest_product_id?: string | null;
          interest_variant_id?: string | null;
          notes?: string | null;
          deleted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contacts_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      contact_channels: {
        Row: {
          id: string;
          contact_id: string;
          channel_id: string;
          platform_sender_id: string;
          platform_username: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          contact_id: string;
          channel_id: string;
          platform_sender_id: string;
          platform_username?: string | null;
          created_at?: string;
        };
        Update: {
          /** Se reasigna al unir un contacto duplicado con el principal. */
          contact_id?: string;
          platform_username?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "contact_channels_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contact_channels_channel_id_fkey";
            columns: ["channel_id"];
            isOneToOne: false;
            referencedRelation: "channels";
            referencedColumns: ["id"];
          },
        ];
      };
      tags: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          color: string | null;
          /** Etiqueta con efecto (00073): apaga el agente en las conversaciones del contacto. */
          disables_agent: boolean;
          /** Etiqueta con efecto (00073): al ponerla, setter y vendedor pasan a esta persona. */
          assigns_to: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          color?: string | null;
          disables_agent?: boolean;
          assigns_to?: string | null;
          created_at?: string;
        };
        Update: {
          name?: string;
          color?: string | null;
          /** Solo Owner/Admin (policies de tags, 00073). */
          disables_agent?: boolean;
          assigns_to?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tags_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      contact_tags: {
        Row: {
          contact_id: string;
          tag_id: string;
          created_at: string;
        };
        Insert: {
          contact_id: string;
          tag_id: string;
          created_at?: string;
        };
        Update: {
          /** Se reasigna al unir un contacto duplicado con el principal. */
          contact_id?: string;
          tag_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contact_tags_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contact_tags_tag_id_fkey";
            columns: ["tag_id"];
            isOneToOne: false;
            referencedRelation: "tags";
            referencedColumns: ["id"];
          },
        ];
      };
      custom_field_definitions: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          slug: string;
          type: CustomFieldType;
          created_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          slug: string;
          type: CustomFieldType;
          created_at?: string;
        };
        Update: {
          // El slug no esta: se genera al crear y no cambia al renombrar,
          // porque los flows buscan los campos por slug.
          name?: string;
          type?: CustomFieldType;
          deleted_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "custom_field_definitions_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      contact_custom_fields: {
        Row: {
          contact_id: string;
          field_id: string;
          value: string;
          updated_at: string;
          /** 00244: el valor como número / fecha (lo llena un trigger; null si no se puede convertir). */
          value_number: number | null;
          value_date: string | null;
        };
        Insert: {
          contact_id: string;
          field_id: string;
          value: string;
          updated_at?: string;
        };
        Update: {
          value?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contact_custom_fields_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contact_custom_fields_field_id_fkey";
            columns: ["field_id"];
            isOneToOne: false;
            referencedRelation: "custom_field_definitions";
            referencedColumns: ["id"];
          },
        ];
      };
      flow_versions: {
        Row: {
          id: string;
          flow_id: string;
          version: number;
          nodes: Json;
          edges: Json;
          viewport: Json | null;
          name: string;
          published_by: string | null;
          note: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          flow_id: string;
          version: number;
          nodes: Json;
          edges: Json;
          viewport?: Json | null;
          name: string;
          published_by?: string | null;
          note?: string | null;
          created_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "flow_versions_flow_id_fkey";
            columns: ["flow_id"];
            isOneToOne: false;
            referencedRelation: "flows";
            referencedColumns: ["id"];
          },
        ];
      };
      flows: {
        Row: {
          /** El evento de agenda al que pertenece este flujo (Etapa 4). */
          event_type_id?: string | null;
          template_key?: string | null;
          /** El formulario desde cuya pestaña Automatizaciones se creó (Formularios, 00155). */ // @plantilla-quitar(formularios)
          form_id?: string | null; // @plantilla-quitar(formularios)
          id: string;
          workspace_id: string;
          name: string;
          description: string | null;
          /** Categorias libres de la automatizacion (00254). */
          categories?: string[];
          /** Cambios sin publicar de una automatizacion publicada (00254). Null = no hay. */
          draft_nodes?: Json | null;
          draft_edges?: Json | null;
          draft_updated_at?: string | null;
          draft_updated_by?: string | null;
          draft_rev?: number;
          status: FlowStatus;
          nodes: Json;
          edges: Json;
          viewport: Json | null;
          version: number;
          published_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          form_id?: string | null; // @plantilla-quitar(formularios)
          event_type_id?: string | null;
          template_key?: string | null;
          id?: string;
          workspace_id: string;
          name: string;
          description?: string | null;
          categories?: string[];
          status?: FlowStatus;
          nodes?: Json;
          edges?: Json;
          viewport?: Json | null;
          version?: number;
          published_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          description?: string | null;
          categories?: string[];
          draft_nodes?: Json | null;
          draft_edges?: Json | null;
          draft_updated_at?: string | null;
          draft_updated_by?: string | null;
          draft_rev?: number;
          status?: FlowStatus;
          nodes?: Json;
          edges?: Json;
          viewport?: Json | null;
          version?: number;
          published_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "flows_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      triggers: {
        Row: {
          id: string;
          flow_id: string;
          channel_id: string | null;
          type: TriggerType;
          config: Json;
          priority: number;
          is_active: boolean;
          created_at: string;
          /** Desnormalizado desde flows (migracion 00038). Lo llena un trigger de la base. */
          workspace_id: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          flow_id: string;
          channel_id?: string | null;
          type: TriggerType;
          config?: Json;
          priority?: number;
          is_active?: boolean;
          created_at?: string;
          workspace_id?: string;
          updated_at?: string;
        };
        Update: {
          channel_id?: string | null;
          type?: TriggerType;
          config?: Json;
          priority?: number;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "triggers_flow_id_fkey";
            columns: ["flow_id"];
            isOneToOne: false;
            referencedRelation: "flows";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "triggers_channel_id_fkey";
            columns: ["channel_id"];
            isOneToOne: false;
            referencedRelation: "channels";
            referencedColumns: ["id"];
          },
        ];
      };
      // @plantilla-desde(disenador)
      // Diseñador IA (00320). Escribe SOLO el servidor (cliente de servicio, después del permiso).
      design_templates: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          format: string;
          doc: Json;
          rev: number;
          custom_vars: Json;
          date_format: "long" | "short" | "en";
          verify: boolean;
          doc_type: "certificado" | "constancia" | "diploma" | "otro" | null;
          doc_type_label: string | null;
          allow_download: boolean;
          origin: "ai" | "image" | "html" | "blank";
          style: string | null;
          archived_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          format: string;
          doc: Json;
          rev?: number;
          custom_vars?: Json;
          date_format?: "long" | "short" | "en";
          verify?: boolean;
          doc_type?: "certificado" | "constancia" | "diploma" | "otro" | null;
          doc_type_label?: string | null;
          allow_download?: boolean;
          origin: "ai" | "image" | "html" | "blank";
          style?: string | null;
          archived_at?: string | null;
          created_by?: string | null;
        };
        Update: Partial<Omit<Database["public"]["Tables"]["design_templates"]["Insert"], "workspace_id">>;
        Relationships: [];
      };
      designs: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          format: string;
          doc: Json;
          rev: number;
          origin: "ai" | "image" | "html" | "blank" | "template";
          style: string | null;
          code: string;
          published: boolean;
          allow_download: boolean;
          allow_indexing: boolean;
          published_at: string | null;
          template_id: string | null;
          subject_contact_id: string | null;
          subject_ref: Json | null;
          values: Json;
          status: "draft" | "queued" | "rendering" | "ready" | "failed" | "void";
          error: string | null;
          attempts: number;
          next_attempt_at: string | null;
          source: "manual" | "bulk" | "automation" | "module" | null;
          source_ref: Json | null;
          email_status: "sent" | "failed" | "skipped" | null;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
          renders: Json;
          content_post_id: string | null;
          content_network: string | null;
          last_qa: Json | null;
          archived_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          format: string;
          doc: Json;
          rev?: number;
          origin: "ai" | "image" | "html" | "blank" | "template";
          style?: string | null;
          code?: string;
          published?: boolean;
          allow_download?: boolean;
          allow_indexing?: boolean;
          published_at?: string | null;
          template_id?: string | null;
          subject_contact_id?: string | null;
          subject_ref?: Json | null;
          values?: Json;
          status?: "draft" | "queued" | "rendering" | "ready" | "failed" | "void";
          error?: string | null;
          attempts?: number;
          next_attempt_at?: string | null;
          source?: "manual" | "bulk" | "automation" | "module" | null;
          source_ref?: Json | null;
          email_status?: "sent" | "failed" | "skipped" | null;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
          renders?: Json;
          content_post_id?: string | null;
          content_network?: string | null;
          last_qa?: Json | null;
          archived_at?: string | null;
          created_by?: string | null;
        };
        Update: Partial<Omit<Database["public"]["Tables"]["designs"]["Insert"], "workspace_id" | "code">>;
        Relationships: [];
      };
      design_versions: {
        Row: {
          id: string;
          workspace_id: string;
          template_id: string | null;
          design_id: string | null;
          doc: Json;
          reason: "ai" | "manual" | "publish" | "restore" | "generate" | "import";
          author_kind: "user" | "ai";
          author_id: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          template_id?: string | null;
          design_id?: string | null;
          doc: Json;
          reason: "ai" | "manual" | "publish" | "restore" | "generate" | "import";
          author_kind: "user" | "ai";
          author_id?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      // @plantilla-hasta(disenador)
      // @plantilla-desde(disenador)
      // Conversaciones con IA fuera de la bandeja (00320, genéricas de BAIOS). Escribe SOLO el servidor.
      ai_threads: {
        Row: {
          id: string;
          workspace_id: string;
          channel: "designer" | "portal" | "assistant";
          agent_id: string | null;
          user_id: string | null;
          contact_id: string | null;
          subject_type: "design" | "design_template" | "product" | null;
          subject_id: string | null;
          title: string | null;
          last_message_at: string | null;
          archived_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          channel: "designer" | "portal" | "assistant";
          agent_id?: string | null;
          user_id?: string | null;
          contact_id?: string | null;
          subject_type?: "design" | "design_template" | "product" | null;
          subject_id?: string | null;
          title?: string | null;
          last_message_at?: string | null;
          archived_at?: string | null;
          created_by?: string | null;
        };
        Update: Partial<Omit<Database["public"]["Tables"]["ai_threads"]["Insert"], "workspace_id" | "channel">>;
        Relationships: [];
      };
      ai_messages: {
        Row: {
          id: string;
          workspace_id: string;
          thread_id: string;
          role: "user" | "assistant";
          content: string;
          attachments: Json;
          context: Json;
          result: Json | null;
          citations: Json;
          agent_run_id: string | null;
          feedback: "up" | "down" | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          thread_id: string;
          role: "user" | "assistant";
          content: string;
          attachments?: Json;
          context?: Json;
          result?: Json | null;
          citations?: Json;
          agent_run_id?: string | null;
          feedback?: "up" | "down" | null;
          created_at?: string;
        };
        Update: { feedback?: "up" | "down" | null; result?: Json | null };
        Relationships: [];
      };
      // @plantilla-hasta(disenador)
      flow_link_clicks: {
        Row: {
          id: string;
          workspace_id: string;
          flow_id: string;
          node_id: string;
          button_key: string | null;
          session_id: string | null;
          clicked_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          flow_id: string;
          node_id: string;
          button_key?: string | null;
          session_id?: string | null;
          clicked_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      /** API de Conversiones de Meta (00328): cada evento que se manda o se saltea. Escribe solo el servidor. */
      meta_capi_events: {
        Row: {
          id: string;
          workspace_id: string;
          event_name: string;
          event_id: string;
          source_type: "form" | "booking" | "payment" | "contact";
          source_id: string;
          flow_id: string | null;
          flow_session_id: string | null;
          event_time: string;
          params: Json;
          status: "pending" | "sent" | "failed" | "skipped";
          skip_reason: string | null;
          attempts: number;
          test: boolean;
          action_source: "website" | "system_generated" | null;
          fbtrace_id: string | null;
          error: string | null;
          sent_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          event_name: string;
          event_id: string;
          source_type: "form" | "booking" | "payment" | "contact";
          source_id: string;
          flow_id?: string | null;
          flow_session_id?: string | null;
          event_time: string;
          params?: Json;
          status?: "pending" | "sent" | "failed" | "skipped";
          skip_reason?: string | null;
          attempts?: number;
          test?: boolean;
          action_source?: "website" | "system_generated" | null;
          fbtrace_id?: string | null;
          error?: string | null;
          sent_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: "pending" | "sent" | "failed" | "skipped";
          skip_reason?: string | null;
          attempts?: number;
          test?: boolean;
          action_source?: "website" | "system_generated" | null;
          fbtrace_id?: string | null;
          error?: string | null;
          sent_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      /** API de Conversiones de Meta (00328): IP y navegador de quien respondió o agendó. Solo service_role; 8 días. */
      meta_capi_request_context: {
        Row: {
          id: string;
          workspace_id: string;
          source_type: "form" | "booking";
          source_id: string;
          client_ip: string | null;
          user_agent: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          source_type: "form" | "booking";
          source_id: string;
          client_ip?: string | null;
          user_agent?: string | null;
          created_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      flow_session_steps: {
        Row: {
          id: string;
          seq: number;
          session_id: string;
          flow_id: string;
          node_id: string;
          node_type: string;
          node_label: string;
          status: "ok" | "failed" | "skipped" | "waiting" | "deferred";
          exit_label: string | null;
          reason: string | null;
          resumes_at: string | null;
          started_at: string;
          finished_at: string;
          /** 00317: la clave del motivo de un fallo (`already_replied`...). */
          error_kind: string | null;
          /** 00317: el handle crudo por el que siguio el paso (`true`, `else`, `reply`...). */
          exit_handle: string | null;
          /** 00515: con qué datos corrió el paso. Datos personales: la sesión no lo puede leer. */
          input: Json | null;
          /** 00515: qué dejó el paso. Datos personales: la sesión no lo puede leer. */
          output: Json | null;
        };
        Insert: {
          id?: string;
          session_id: string;
          flow_id: string;
          node_id: string;
          node_type: string;
          node_label: string;
          status: "ok" | "failed" | "skipped" | "waiting" | "deferred";
          exit_label?: string | null;
          error_kind?: string | null;
          exit_handle?: string | null;
          reason?: string | null;
          resumes_at?: string | null;
          started_at: string;
          finished_at?: string;
          input?: Json | null;
          output?: Json | null;
        };
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "flow_session_steps_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "flow_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      flow_sessions: {
        Row: {
          id: string;
          /** Null en un flujo sin contacto (00182): entonces `member_user_id` no es null. */
          contact_id: string | null;
          member_user_id: string | null;
          /** El envio de webhook que arranco el flujo (00187): permite una sesion sin contacto ni persona. */ // @plantilla-quitar(webhooks)
          inbound_webhook_id: string | null; // @plantilla-quitar(webhooks)
          /** Que disparo la sesion (00218): contact | member | webhook | task | form | booking | sale | call | system. */
          source_type: string | null;
          /** La entidad que la disparo (el envio, el evento, la persona...). */
          source_id: string | null;
          flow_id: string;
          channel_id: string | null;
          status: FlowSessionStatus;
          current_node_id: string | null;
          variables: Json;
          flow_stack: Json;
          waiting_until: string | null;
          waiting_for_input: boolean;
          human_takeover_at: string | null;
          /** Cuando dejo de estar activa (trigger, 00292). Null en lo que termino antes de esa migracion. */
          finished_at: string | null;
          /** Por que termino, como codigo (SessionEndReason, lib/flow-engine/run-log.ts). */
          end_reason: string | null;
          /** El error que la corto, saneado. */
          error_message: string | null;
          /** Algun paso fallo sin cortar la ejecucion. */
          has_failed_step: boolean;
          /** La version publicada del flujo con la que arranco. */
          flow_version: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          contact_id: string | null;
          member_user_id?: string | null;
          inbound_webhook_id?: string | null; // @plantilla-quitar(webhooks)
          source_type?: string | null;
          source_id?: string | null;
          flow_id: string;
          channel_id: string | null;
          status?: FlowSessionStatus;
          current_node_id?: string | null;
          variables?: Json;
          flow_stack?: Json;
          waiting_until?: string | null;
          waiting_for_input?: boolean;
          human_takeover_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          /** Solo lo escribe el paso "Crear o actualizar contacto" de un flujo de webhook (la sesion arranca sin contacto). */
          contact_id?: string | null;
          status?: FlowSessionStatus;
          current_node_id?: string | null;
          variables?: Json;
          flow_stack?: Json;
          waiting_until?: string | null;
          waiting_for_input?: boolean;
          human_takeover_at?: string | null;
          end_reason?: string | null;
          error_message?: string | null;
          has_failed_step?: boolean;
          flow_version?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "flow_sessions_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flow_sessions_flow_id_fkey";
            columns: ["flow_id"];
            isOneToOne: false;
            referencedRelation: "flows";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flow_sessions_channel_id_fkey";
            columns: ["channel_id"];
            isOneToOne: false;
            referencedRelation: "channels";
            referencedColumns: ["id"];
          },
        ];
      };
      conversations: {
        Row: {
          id: string;
          workspace_id: string;
          channel_id: string;
          contact_id: string;
          late_conversation_id: string | null;
          platform: Platform;
          status: ConversationStatus;
          assigned_to: string | null;
          last_message_at: string | null;
          last_message_preview: string | null;
          /** Si el ultimo mensaje fue del contacto o nuestro (00262, lo mantiene un trigger). */
          last_message_direction: "inbound" | "outbound" | null;
          /** Las tildes del ultimo mensaje si es nuestro (00558). Las mantiene la base. */
          last_message_receipt: "delivered" | "read" | null;
          unread_count: number;
          is_automation_paused: boolean;
          /**
           * Agente de IA en esta conversacion, tres estados (migracion 00066).
           * null = hereda del canal; true = forzado prendido; false = forzado apagado.
           */
          agent_enabled: boolean | null;
          /** Pausa temporal puesta por un flow. NULL = sin pausa; "infinity" = hasta reanudar. */
          agent_paused_until: string | null;
          /** El agente fallo aca y el lead puede estar sin respuesta (migracion 00059). */
          last_agent_error_at: string | null;
          last_agent_error_run_id: string | null;
          /** Cierre y resumen (migracion 00067). */
          closed_at: string | null;
          summarized_at: string | null;
          /**
           * La etiqueta que apago el agente aca (00073). La escriben y la limpian
           * solo los triggers: nunca se actualiza desde la app.
           */
          agent_disabled_by_tag_id: string | null;
          /**
           * El agente no pudo interpretar lo que llego y escalo (00103). Se
           * limpia cuando una persona responde o marca "Ya lo vi".
           */
          needs_human: boolean;
          needs_human_reason: string | null;
          needs_human_at: string | null;
          /**
           * Cuando escribio la persona por primera vez (00296). Null = nunca
           * escribio. Lo mantiene el trigger de messages.
           */
          contact_wrote_at: string | null;
          /**
           * "Esperando respuesta" (00259): los mantiene el trigger de messages.
           * awaiting_* en null = el ultimo mensaje que importa es nuestro.
           */
          awaiting_reply_since: string | null;
          awaiting_last_inbound_at: string | null;
          /** Hasta cuando se puede responder desde el sistema. null = sin ventana o no espera. */
          reply_window_until: string | null;
          /** La tanda sin responder no pide respuesta: 'rule', 'agent' o 'manual' (00259). */
          no_reply_needed_at: string | null;
          no_reply_needed_reason: "rule" | "agent" | "manual" | null;
          no_reply_needed_by: string | null;
          /** El agente lo apago la marca de conocido (00256). */
          agent_disabled_by_known: boolean;
          agent_disabled_by_customer: boolean;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          channel_id: string;
          contact_id: string;
          late_conversation_id?: string | null;
          platform: Platform;
          status?: ConversationStatus;
          assigned_to?: string | null;
          last_message_at?: string | null;
          last_message_preview?: string | null;
          last_message_direction?: "inbound" | "outbound" | null;
          last_message_receipt?: "delivered" | "read" | null;
          unread_count?: number;
          is_automation_paused?: boolean;
          agent_enabled?: boolean | null;
          agent_paused_until?: string | null;
          last_agent_error_at?: string | null;
          last_agent_error_run_id?: string | null;
          closed_at?: string | null;
          summarized_at?: string | null;
          needs_human?: boolean;
          needs_human_reason?: string | null;
          needs_human_at?: string | null;
          contact_wrote_at?: string | null;
          awaiting_reply_since?: string | null;
          awaiting_last_inbound_at?: string | null;
          reply_window_until?: string | null;
          no_reply_needed_at?: string | null;
          no_reply_needed_reason?: "rule" | "agent" | "manual" | null;
          no_reply_needed_by?: string | null;
          /** El agente lo apago la marca de conocido (00256). */
          agent_disabled_by_known?: boolean;
          agent_disabled_by_customer?: boolean;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          /** Se reasigna al unir un contacto duplicado con el principal. */
          contact_id?: string;
          needs_human?: boolean;
          needs_human_reason?: string | null;
          needs_human_at?: string | null;
          contact_wrote_at?: string | null;
          awaiting_reply_since?: string | null;
          awaiting_last_inbound_at?: string | null;
          reply_window_until?: string | null;
          no_reply_needed_at?: string | null;
          no_reply_needed_reason?: "rule" | "agent" | "manual" | null;
          no_reply_needed_by?: string | null;
          /** El agente lo apago la marca de conocido (00256). */
          agent_disabled_by_known?: boolean;
          agent_disabled_by_customer?: boolean;
          late_conversation_id?: string | null;
          status?: ConversationStatus;
          assigned_to?: string | null;
          last_message_at?: string | null;
          last_message_preview?: string | null;
          last_message_direction?: "inbound" | "outbound" | null;
          last_message_receipt?: "delivered" | "read" | null;
          unread_count?: number;
          is_automation_paused?: boolean;
          agent_enabled?: boolean | null;
          agent_paused_until?: string | null;
          last_agent_error_at?: string | null;
          last_agent_error_run_id?: string | null;
          closed_at?: string | null;
          summarized_at?: string | null;
          deleted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversations_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversations_channel_id_fkey";
            columns: ["channel_id"];
            isOneToOne: false;
            referencedRelation: "channels";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversations_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          id: string;
          conversation_id: string;
          direction: MessageDirection;
          text: string | null;
          attachments: Json | null;
          quick_reply_payload: string | null;
          postback_payload: string | null;
          callback_data: string | null;
          /** Id de Zernio (o de Evolution). Es el que deduplica: ver migracion 00019. */
          platform_message_id: string | null;
          /** Id nativo de la plataforma (Meta). Solo lo trae el webhook en vivo (migracion 00056). */
          platform_native_message_id: string | null;
          sent_by_flow_id: string | null;
          sent_by_node_id: string | null;
          sent_by_user_id: string | null;
          /** Que agente de IA lo mando. FK a agents desde la migracion 00058. */
          sent_by_agent_id: string | null;
          /** Run del agente que genero este mensaje (migracion 00059). */
          agent_run_id: string | null;
          /** De donde salio el saliente (migracion 00074). null en entrantes. */
          origin: MessageOrigin | null;
          /** De donde vino un mensaje entrante: historia, mencion, anuncio (00189, lista blanca). */
          origin_context: Json | null;
          status: MessageStatus;
          created_at: string;
          /** Denormalizado desde conversations (migracion 00053). */
          workspace_id: string;
          // ── Canal de email (00087). Null en los otros canales. ──────────
          email_subject: string | null;
          /** El Message-ID del correo: con eso arma el hilo el otro cliente. */
          email_message_id: string | null;
          email_in_reply_to: string | null;
          email_references: string | null;
          email_from: string | null;
          email_to: Json | null;
          email_quoted_text: string | null;
          email_cc: Json | null;
          // ── Media del chat (00102 y 00103) ──────────────────────────────
          /** Descripcion de la imagen hecha por el modelo de vision (F8). */
          media_description: string | null;
          /** Si el agente pudo entender el mensaje (00102). */
          interpretability: MessageInterpretability;
          /** La transcripcion del audio (F7). Nunca se borra por retencion. */
          transcript: string | null;
          transcript_status: TranscriptStatus;
          /** Por que no se pudo transcribir, en castellano. */
          transcript_error: string | null;
          /** Segundos de audio que cobro el proveedor. */
          transcript_seconds: number | null;
          /** Cuando arranco: es lo que usa el reaper de los pending colgados. */
          transcript_started_at: string | null;
          /** Por que no salio un envio fallido (00262). El texto queda con lo que se quiso mandar. */
          send_error: string | null;
          /** Borrado "para todos" en WhatsApp (00356). La fila y el texto se conservan. Lo escribe solo el servidor. */
          deleted_for_everyone_at: string | null;
          /** Quien lo borro: contact, business o app. */
          deleted_for_everyone_source: string | null;
          /** La persona que lo borro desde la bandeja (source = app). */
          deleted_for_everyone_by: string | null;
          /** Cuando le llego a la persona (WhatsApp). Solo lo escribe record_message_receipts (00558). */
          delivered_at: string | null;
          /** Cuando lo leyo (o escucho la nota de voz). WhatsApp e Instagram (00558). */
          read_at: string | null;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          direction: MessageDirection;
          text?: string | null;
          attachments?: Json | null;
          quick_reply_payload?: string | null;
          postback_payload?: string | null;
          callback_data?: string | null;
          platform_message_id?: string | null;
          platform_native_message_id?: string | null;
          sent_by_flow_id?: string | null;
          sent_by_node_id?: string | null;
          sent_by_user_id?: string | null;
          sent_by_agent_id?: string | null;
          agent_run_id?: string | null;
          /** Requerido en salientes despues del backfill; null en entrantes. El trigger lo deriva si falta. */
          origin?: MessageOrigin | null;
          status?: MessageStatus;
          created_at?: string;
          /**
           * Opcional a proposito: si no viene, lo completa el trigger
           * messages_fill_workspace_id desde la conversacion (migracion 00053).
           * Por eso los inserts que ya existian siguen compilando sin tocarlos.
           */
          workspace_id?: string;
          email_subject?: string | null;
          email_message_id?: string | null;
          email_in_reply_to?: string | null;
          email_references?: string | null;
          email_from?: string | null;
          email_to?: Json | null;
          email_quoted_text?: string | null;
          email_cc?: Json | null;
          media_description?: string | null;
          interpretability?: MessageInterpretability;
          transcript?: string | null;
          transcript_status?: TranscriptStatus;
          transcript_error?: string | null;
          transcript_seconds?: number | null;
          transcript_started_at?: string | null;
          send_error?: string | null;
          origin_context?: Json | null;
        };
        /**
         * Update era casi vacio a proposito: un mensaje no se edita. La media
         * del chat obliga a abrirlo, porque el adjunto se guarda `pending` y
         * pasa a `ready` cuando el archivo termina de bajar, y la transcripcion
         * llega despues. Lo que sigue afuera es el texto: lo que dijo el lead
         * no se reescribe.
         */
        Update: {
          status?: MessageStatus;
          platform_message_id?: string | null;
          email_message_id?: string | null;
          attachments?: Json | null;
          media_description?: string | null;
          interpretability?: MessageInterpretability;
          transcript?: string | null;
          transcript_status?: TranscriptStatus;
          transcript_error?: string | null;
          transcript_seconds?: number | null;
          transcript_started_at?: string | null;
          send_error?: string | null;
          origin_context?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      /** Reacciones (emoji) a mensajes (migracion 00237). Solo las escribe el servidor; no son mensajes. */
      contact_qualification_changes: {
        /** Calificacion (00329): el historial del nivel. Escribe solo `set_contact_qualification`. */
        Row: {
          id: string;
          workspace_id: string;
          contact_id: string;
          old_level: number | null;
          new_level: number | null;
          source: "person" | "agent" | "automation" | "import" | "merge" | "seed";
          changed_by: string | null;
          changed_by_agent_id: string | null;
          flow_id: string | null;
          reason: string | null;
          created_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "contact_qualification_changes_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
        ];
      };
      contact_status_changes: {
        /** Pipeline (00245): el historial de los estados. Escribe solo `set_contact_status`. */
        Row: {
          id: string;
          workspace_id: string;
          contact_id: string;
          role: "setter" | "closer";
          old_status: string | null;
          new_status: string | null;
          changed_by: string | null;
          changed_by_agent_id: string | null;
          reason: string | null;
          created_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "contact_status_changes_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
        ];
      };
      message_reactions: {
        Row: {
          id: string;
          workspace_id: string;
          conversation_id: string;
          /** null si el mensaje no esta guardado en `messages` (el hilo de Instagram se lee en vivo de Zernio). */
          message_id: string | null;
          platform_message_id: string;
          emoji: string;
          direction: "in" | "out";
          actor_key: "business" | "contact";
          reacted_by_user_id: string | null;
          created_at: string;
          updated_at: string;
          removed_at: string | null;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "message_reactions_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      broadcasts: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          status: BroadcastStatus;
          /** Legado (00001): ya no se escribe. El mensaje vive en `message_variants`. */
          message_content: Json;
          /** Legado (00001): ya no se escribe. La audiencia vive en `audience_params`. */
          segment_filter: Json | null;
          scheduled_for: string | null;
          total_recipients: number;
          sent: number;
          delivered: number;
          failed: number;
          created_at: string;
          updated_at: string;
          // 00285
          channel_id: string | null;
          /** Los mismos parametros de URL que la lista de Contactos. */
          audience_params: Json;
          include_phone_only: boolean;
          /** Hasta 5 textos; a cada destinatario le toca uno. En email, el cuerpo es el primero. */
          message_variants: Json;
          email_subject: string | null;
          /** 00294: la linea que la bandeja de entrada muestra al lado del asunto. */
          email_preheader: string | null;
          skip_missing_variables: boolean;
          /** Ritmo propio (solo puede ir mas lento que el numero). */
          pace: Json;
          skipped: number;
          created_by: string | null;
          started_at: string | null;
          paused_at: string | null;
          cancelled_at: string | null;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          status?: BroadcastStatus;
          message_content?: Json;
          segment_filter?: Json | null;
          scheduled_for?: string | null;
          total_recipients?: number;
          sent?: number;
          delivered?: number;
          failed?: number;
          created_at?: string;
          updated_at?: string;
          channel_id?: string | null;
          audience_params?: Json;
          include_phone_only?: boolean;
          message_variants?: Json;
          email_subject?: string | null;
          email_preheader?: string | null;
          skip_missing_variables?: boolean;
          pace?: Json;
          skipped?: number;
          created_by?: string | null;
          started_at?: string | null;
          paused_at?: string | null;
          cancelled_at?: string | null;
          completed_at?: string | null;
        };
        Update: {
          name?: string;
          status?: BroadcastStatus;
          message_content?: Json;
          segment_filter?: Json | null;
          scheduled_for?: string | null;
          total_recipients?: number;
          sent?: number;
          delivered?: number;
          failed?: number;
          updated_at?: string;
          channel_id?: string | null;
          audience_params?: Json;
          include_phone_only?: boolean;
          message_variants?: Json;
          email_subject?: string | null;
          email_preheader?: string | null;
          skip_missing_variables?: boolean;
          pace?: Json;
          skipped?: number;
          started_at?: string | null;
          paused_at?: string | null;
          cancelled_at?: string | null;
          completed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "broadcasts_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "broadcasts_channel_id_fkey";
            columns: ["channel_id"];
            isOneToOne: false;
            referencedRelation: "channels";
            referencedColumns: ["id"];
          },
        ];
      };
      broadcast_recipients: {
        Row: {
          id: string;
          broadcast_id: string;
          contact_id: string;
          channel_id: string;
          status: BroadcastRecipientStatus;
          sent_at: string | null;
          error_message: string | null;
          // 00285
          workspace_id: string | null;
          /** A donde sale: el id en el canal de WhatsApp (telefono o @lid) o el email. */
          target: string | null;
          variant_index: number;
          skip_reason: string | null;
          /** 00288: la actividad mas reciente del contacto al ponerlo en cola. */
          sort_key: string | null;
          conversation_id: string | null;
          attempts: number;
          next_attempt_at: string | null;
          claimed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          broadcast_id: string;
          contact_id: string;
          channel_id: string;
          status?: BroadcastRecipientStatus;
          sent_at?: string | null;
          error_message?: string | null;
          workspace_id?: string | null;
          target?: string | null;
          variant_index?: number;
          skip_reason?: string | null;
          sort_key?: string | null;
          conversation_id?: string | null;
          attempts?: number;
          next_attempt_at?: string | null;
          claimed_at?: string | null;
          created_at?: string;
        };
        Update: {
          status?: BroadcastRecipientStatus;
          sent_at?: string | null;
          error_message?: string | null;
          target?: string | null;
          skip_reason?: string | null;
          sort_key?: string | null;
          conversation_id?: string | null;
          attempts?: number;
          next_attempt_at?: string | null;
          claimed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "broadcast_recipients_broadcast_id_fkey";
            columns: ["broadcast_id"];
            isOneToOne: false;
            referencedRelation: "broadcasts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "broadcast_recipients_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "broadcast_recipients_channel_id_fkey";
            columns: ["channel_id"];
            isOneToOne: false;
            referencedRelation: "channels";
            referencedColumns: ["id"];
          },
        ];
      };
      /** El carril de envios masivos de cada canal (00285). Escribe solo el servidor. */
      channel_send_lanes: {
        Row: {
          channel_id: string;
          workspace_id: string;
          next_send_at: string;
          consecutive_failures: number;
          paused_at: string | null;
          paused_reason: string | null;
          /** Lo masivo de la cola de WhatsApp pausado (00420). */
          bulk_paused_at: string | null;
          /** Desde cuándo podía mandar, tenía pendientes y no entregó ninguno (00420). */
          undelivered_since: string | null;
          updated_at: string;
        };
        Insert: {
          channel_id: string;
          workspace_id: string;
          next_send_at?: string;
          consecutive_failures?: number;
          paused_at?: string | null;
          paused_reason?: string | null;
          bulk_paused_at?: string | null;
          undelivered_since?: string | null;
          updated_at?: string;
        };
        Update: {
          next_send_at?: string;
          consecutive_failures?: number;
          paused_at?: string | null;
          paused_reason?: string | null;
          bulk_paused_at?: string | null;
          undelivered_since?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      /** Cola de WhatsApp de las automatizaciones (00420). Lee quien tiene `channels.manage`; escribe solo el servidor. */
      send_queue_items: {
        Row: {
          id: string;
          workspace_id: string;
          channel_id: string;
          flow_id: string | null;
          flow_session_id: string | null;
          node_id: string | null;
          target_kind: SendQueueTargetKind;
          conversation_id: string | null;
          whatsapp_group_id: string | null;
          to_number: string | null;
          payload: Json;
          preview: string | null;
          client_label: string | null;
          priority: SendQueuePriority;
          status: SendQueueStatus;
          reason_code: string | null;
          reason: string | null;
          anchor_at: string | null;
          schedule: Json | null;
          scheduled_for: string;
          expires_at: string | null;
          attempts: number;
          next_attempt_at: string | null;
          claimed_at: string | null;
          error_kind: "transport" | "rejected" | null;
          sent_at: string | null;
          platform_message_id: string | null;
          dedupe_key: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          channel_id: string;
          flow_id?: string | null;
          flow_session_id?: string | null;
          node_id?: string | null;
          target_kind: SendQueueTargetKind;
          conversation_id?: string | null;
          whatsapp_group_id?: string | null;
          to_number?: string | null;
          payload?: Json;
          preview?: string | null;
          client_label?: string | null;
          priority?: SendQueuePriority;
          status?: SendQueueStatus;
          reason_code?: string | null;
          reason?: string | null;
          anchor_at?: string | null;
          schedule?: Json | null;
          scheduled_for?: string;
          expires_at?: string | null;
          attempts?: number;
          next_attempt_at?: string | null;
          claimed_at?: string | null;
          error_kind?: "transport" | "rejected" | null;
          sent_at?: string | null;
          platform_message_id?: string | null;
          dedupe_key: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: SendQueueStatus;
          priority?: SendQueuePriority;
          reason_code?: string | null;
          reason?: string | null;
          schedule?: Json | null;
          scheduled_for?: string;
          expires_at?: string | null;
          attempts?: number;
          next_attempt_at?: string | null;
          claimed_at?: string | null;
          error_kind?: "transport" | "rejected" | null;
          sent_at?: string | null;
          platform_message_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      scheduled_jobs: {
        Row: {
          id: string;
          type: string;
          payload: Json;
          run_at: string;
          status: JobStatus;
          attempts: number;
          last_error: string | null;
          claimed_at: string | null;
          /** Clave de un job reprogramable; unica entre los pending (migracion 00061). */
          dedupe_key: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          type: string;
          payload: Json;
          run_at: string;
          status?: JobStatus;
          attempts?: number;
          last_error?: string | null;
          claimed_at?: string | null;
          dedupe_key?: string | null;
          created_at?: string;
        };
        Update: {
          status?: JobStatus;
          attempts?: number;
          last_error?: string | null;
          claimed_at?: string | null;
          run_at?: string;
          payload?: Json;
          dedupe_key?: string | null;
        };
        Relationships: [];
      };
      analytics_events: {
        Row: {
          id: string;
          workspace_id: string;
          flow_id: string | null;
          contact_id: string | null;
          event_type: string;
          metadata: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          flow_id?: string | null;
          contact_id?: string | null;
          event_type: string;
          metadata?: Json | null;
          created_at?: string;
        };
        Update: {
          workspace_id?: string;
          flow_id?: string | null;
          contact_id?: string | null;
          event_type?: string;
          metadata?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "analytics_events_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      workspace_invites: {
        Row: {
          id: string;
          workspace_id: string;
          email: string;
          role: string;
          invited_by: string;
          status: string;
          created_at: string;
          expires_at: string;
          /** 00209: el rol con el que entra (null = el rol base `role`). */
          role_id: string | null;
          /** 'email' (se mando un correo) o 'link' (solo se genero el link). */
          delivery: string;
          /** sent | failed | not_configured. */
          email_status: string | null;
          email_error: string | null;
          last_sent_at: string | null;
          send_count: number;
          accepted_at: string | null;
          accepted_by: string | null;
          revoked_at: string | null;
          revoked_by: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          email: string;
          role?: string;
          invited_by: string;
          status?: string;
          created_at?: string;
          expires_at?: string;
          role_id?: string | null;
          delivery?: string;
          email_status?: string | null;
          email_error?: string | null;
          last_sent_at?: string | null;
          send_count?: number;
          accepted_at?: string | null;
          accepted_by?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
        };
        Update: {
          email?: string;
          role?: string;
          status?: string;
          expires_at?: string;
          role_id?: string | null;
          delivery?: string;
          email_status?: string | null;
          email_error?: string | null;
          last_sent_at?: string | null;
          send_count?: number;
          accepted_at?: string | null;
          accepted_by?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "workspace_invites_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      user_preferences: {
        Row: {
          user_id: string;
          timezone: string;
          timezone_source: string;
          /** 00274: { evento: { bell, email, whatsapp } }; lo que falta usa el default del catalogo. */
          notification_prefs: Json;
          /** 00357: { grupo: href } con la pantalla favorita de cada seccion del menu. */
          nav_favorites: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          timezone: string;
          timezone_source?: string;
          notification_prefs?: Json;
          nav_favorites?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          timezone?: string;
          timezone_source?: string;
          notification_prefs?: Json;
          nav_favorites?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      /** 00273: datos personales de cada persona del equipo (solo su propia fila). */
      /** 00364 (Servicios A4, F132): comentarios con @menciones de tareas y reuniones. Se escribe solo con las funciones. */
      comments: {
        Row: {
          id: string;
          workspace_id: string;
          entity_type: string;
          entity_id: string;
          kind: string;
          author_id: string | null;
          body: string;
          mentions: string[];
          visibility: string;
          edited_at: string | null;
          deleted_at: string | null;
          created_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      table_views: {
        Row: {
          id: string;
          workspace_id: string;
          table_key: string;
          name: string;
          config: Json;
          owner_id: string;
          visibility: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      table_view_members: {
        Row: { view_id: string; user_id: string; created_at: string };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      table_view_defaults: {
        Row: { workspace_id: string; user_id: string; table_key: string; view_id: string; assigned_by: string | null; updated_at: string };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      user_profiles: {
        Row: {
          user_id: string;
          avatar_path: string | null;
          phone: string | null;
          whatsapp_phone: string | null;
          whatsapp_same_as_phone: boolean;
          slack_user_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          avatar_path?: string | null;
          phone?: string | null;
          whatsapp_phone?: string | null;
          whatsapp_same_as_phone?: boolean;
          slack_user_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          avatar_path?: string | null;
          phone?: string | null;
          whatsapp_phone?: string | null;
          whatsapp_same_as_phone?: boolean;
          slack_user_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      comment_logs: {
        Row: {
          id: string;
          channel_id: string;
          workspace_id: string;
          post_id: string | null;
          platform_comment_id: string;
          author_id: string | null;
          author_name: string | null;
          author_username: string | null;
          comment_text: string;
          matched_trigger_id: string | null;
          dm_sent: boolean;
          reply_sent: boolean;
          error: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          channel_id: string;
          workspace_id: string;
          post_id?: string | null;
          platform_comment_id: string;
          author_id?: string | null;
          author_name?: string | null;
          author_username?: string | null;
          comment_text: string;
          matched_trigger_id?: string | null;
          dm_sent?: boolean;
          reply_sent?: boolean;
          error?: string | null;
          created_at?: string;
        };
        Update: {
          matched_trigger_id?: string | null;
          dm_sent?: boolean;
          reply_sent?: boolean;
          error?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "comment_logs_channel_id_fkey";
            columns: ["channel_id"];
            isOneToOne: false;
            referencedRelation: "channels";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "comment_logs_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "comment_logs_matched_trigger_id_fkey";
            columns: ["matched_trigger_id"];
            isOneToOne: false;
            referencedRelation: "triggers";
            referencedColumns: ["id"];
          },
        ];
      };
      /** Cola de cambios del CRM que pueden disparar un flow (migracion 00039). */
      automation_events: {
        Row: {
          id: string;
          workspace_id: string;
          event_type: string;
          /** Null solo en los eventos de una persona del equipo (`eod_submitted`, 00182). */
          contact_id: string | null;
          member_user_id: string | null;
          /** Que origino el evento (00218). Un evento sin contacto exige uno: la base lo completa para contacto y persona. */
          source_type: string | null;
          source_id: string | null;
          payload: Json;
          created_at: string;
          processed_at: string | null;
          error: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          event_type: string;
          contact_id: string | null;
          member_user_id?: string | null;
          source_type?: string | null;
          source_id?: string | null;
          payload?: Json;
          created_at?: string;
          processed_at?: string | null;
          error?: string | null;
        };
        Update: {
          payload?: Json;
          processed_at?: string | null;
          error?: string | null;
        };
        Relationships: [];
      };
      /** Un disparo ya ocurrido, para no repetirlo (migracion 00038). */
      trigger_fires: {
        Row: {
          id: string;
          trigger_id: string;
          workspace_id: string;
          dedupe_key: string;
          contact_id: string | null;
          fired_at: string;
        };
        Insert: {
          id?: string;
          trigger_id: string;
          workspace_id: string;
          dedupe_key: string;
          contact_id?: string | null;
          fired_at?: string;
        };
        Update: {
          dedupe_key?: string;
        };
        Relationships: [];
      };
      /** Contador de envios automatizados por canal y por hora (migracion 00037). */
      channel_send_windows: {
        Row: {
          channel_id: string;
          window_start: string;
          sent_count: number;
          updated_at: string;
        };
        Insert: {
          channel_id: string;
          window_start: string;
          sent_count?: number;
          updated_at?: string;
        };
        Update: {
          sent_count?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      webhook_events: {
        Row: {
          event_id: string;
          received_at: string;
        };
        Insert: {
          event_id: string;
          received_at?: string;
        };
        Update: {
          received_at?: string;
        };
        Relationships: [];
      };
      sequences: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          description: string | null;
          status: SequenceStatus;
          steps: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          description?: string | null;
          status?: SequenceStatus;
          steps?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          description?: string | null;
          status?: SequenceStatus;
          steps?: Json;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sequences_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      sequence_enrollments: {
        Row: {
          id: string;
          sequence_id: string;
          contact_id: string;
          channel_id: string;
          current_step_index: number;
          status: SequenceEnrollmentStatus;
          enrolled_at: string;
          next_step_at: string | null;
          completed_at: string | null;
          /** Migracion 00042: estado de corrida. */
          paused_reason: string | null;
          paused_at: string | null;
          attempt_count: number;
          last_error: string | null;
          last_error_at: string | null;
          locked_at: string | null;
          /** Migracion 00043: colision (F13). */
          collision_detected_at: string | null;
          collision_with: Json | null;
          collision_reviewed_at: string | null;
          collision_reviewed_by: string | null;
          collision_resolution: SequenceCollisionResolution | null;
        };
        Insert: {
          id?: string;
          sequence_id: string;
          contact_id: string;
          channel_id: string;
          current_step_index?: number;
          status?: SequenceEnrollmentStatus;
          enrolled_at?: string;
          next_step_at?: string | null;
          completed_at?: string | null;
          paused_reason?: string | null;
          paused_at?: string | null;
          attempt_count?: number;
          last_error?: string | null;
          last_error_at?: string | null;
          locked_at?: string | null;
          collision_detected_at?: string | null;
          collision_with?: Json | null;
          collision_reviewed_at?: string | null;
          collision_reviewed_by?: string | null;
          collision_resolution?: SequenceCollisionResolution | null;
        };
        Update: {
          current_step_index?: number;
          status?: SequenceEnrollmentStatus;
          next_step_at?: string | null;
          completed_at?: string | null;
          paused_reason?: string | null;
          paused_at?: string | null;
          attempt_count?: number;
          last_error?: string | null;
          last_error_at?: string | null;
          locked_at?: string | null;
          collision_detected_at?: string | null;
          collision_with?: Json | null;
          collision_reviewed_at?: string | null;
          collision_reviewed_by?: string | null;
          collision_resolution?: SequenceCollisionResolution | null;
        };
        Relationships: [
          {
            foreignKeyName: "sequence_enrollments_sequence_id_fkey";
            columns: ["sequence_id"];
            isOneToOne: false;
            referencedRelation: "sequences";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sequence_enrollments_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sequence_enrollments_channel_id_fkey";
            columns: ["channel_id"];
            isOneToOne: false;
            referencedRelation: "channels";
            referencedColumns: ["id"];
          },
        ];
      };
      integration_configs: {
        Row: {
          id: string;
          workspace_id: string;
          type: IntegrationType;
          provider: string;
          display_name: string | null;
          vault_secret_name: string | null;
          oauth_data: Json | null;
          config: Json;
          is_active: boolean;
          connected_at: string | null;
          last_error: string | null;
          /** 00279: ultimo aviso valido del proveedor (Resend). */
          last_event_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          type: IntegrationType;
          provider: string;
          display_name?: string | null;
          vault_secret_name?: string | null;
          oauth_data?: Json | null;
          config?: Json;
          is_active?: boolean;
          connected_at?: string | null;
          last_error?: string | null;
          last_event_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          display_name?: string | null;
          vault_secret_name?: string | null;
          oauth_data?: Json | null;
          config?: Json;
          is_active?: boolean;
          connected_at?: string | null;
          last_error?: string | null;
          last_event_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "integration_configs_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      email_log: {
        Row: {
          id: string;
          workspace_id: string;
          to_email: string;
          subject: string;
          kind: string;
          status: EmailLogStatus;
          provider_message_id: string | null;
          attempts: number;
          last_error: string | null;
          related_entity_type: string | null;
          related_entity_id: string | null;
          /** El contacto al que se refiere el email (00135). NULL en los del sistema y en los anteriores. */
          contact_id: string | null;
          created_by: string | null;
          created_at: string;
          /** 00287: marketing | transactional (null: al equipo, o anterior). */
          category: EmailLogCategory | null;
          /** 00287: eventos de entrega del webhook de Resend. */
          delivered_at: string | null;
          opened_at: string | null;
          open_count: number;
          clicked_at: string | null;
          click_count: number;
          last_clicked_url: string | null;
          bounced_at: string | null;
          complained_at: string | null;
          /** 00287: la baja vino del link de este email. */
          unsubscribed_at: string | null;
          flow_node_id: string | null;
          automation_run_id: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          to_email: string;
          subject: string;
          kind: string;
          status: EmailLogStatus;
          provider_message_id?: string | null;
          attempts?: number;
          last_error?: string | null;
          related_entity_type?: string | null;
          related_entity_id?: string | null;
          contact_id?: string | null;
          created_by?: string | null;
          created_at?: string;
          category?: EmailLogCategory | null;
          flow_node_id?: string | null;
          automation_run_id?: string | null;
        };
        Update: {
          status?: EmailLogStatus;
          provider_message_id?: string | null;
          attempts?: number;
          last_error?: string | null;
          category?: EmailLogCategory | null;
          unsubscribed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "email_log_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      contact_notes: {
        Row: {
          id: string;
          contact_id: string;
          workspace_id: string;
          content: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
          service_id: string | null; // @plantilla-quitar(servicios)
        };
        Insert: {
          id?: string;
          contact_id: string;
          workspace_id: string;
          content: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
          service_id?: string | null; // @plantilla-quitar(servicios)
        };
        Update: {
          /** Se reasigna al unir un contacto duplicado con el principal. */
          contact_id?: string;
          content?: string;
          updated_at?: string;
          deleted_at?: string | null;
          service_id?: string | null; // @plantilla-quitar(servicios)
        };
        Relationships: [
          {
            foreignKeyName: "contact_notes_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contact_notes_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_log: {
        Row: {
          id: string;
          workspace_id: string;
          entity_type: AuditEntityType;
          entity_id: string;
          action: AuditAction;
          changes: Json | null;
          metadata: Json | null;
          performed_by: string | null;
          /** Agente que ejecuto la accion (migracion 00058). */
          performed_by_agent_id: string | null;
          performed_at: string;
          /** Marca de reversion desde la pestana Acciones (migracion 00068). */
          reverted_at: string | null;
          reverted_by_audit_id: string | null;
          /** Quien hizo la accion (00144). Las filas viejas dicen "user": leer con effectiveActorType(). */
          actor_type: AuditActorType;
          /** Nombre legible de un actor que no es una persona (00144). */
          actor_label: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          entity_type: AuditEntityType;
          entity_id: string;
          action: AuditAction;
          changes?: Json | null;
          metadata?: Json | null;
          performed_by?: string | null;
          performed_by_agent_id?: string | null;
          performed_at?: string;
          reverted_at?: string | null;
          reverted_by_audit_id?: string | null;
          actor_type?: AuditActorType;
          actor_label?: string | null;
        };
        // Inmutable para los usuarios (sin UPDATE ni DELETE en la RLS). Solo el
        // service role marca la reversion.
        Update: {
          reverted_at?: string | null;
          reverted_by_audit_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_log_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      csv_imports: {
        Row: {
          id: string;
          workspace_id: string;
          file_name: string;
          total_rows: number;
          imported: number;
          updated: number;
          errors: number;
          error_details: Json;
          imported_by: string | null;
          created_at: string;
          finished_at: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          file_name: string;
          total_rows?: number;
          imported?: number;
          updated?: number;
          errors?: number;
          error_details?: Json;
          imported_by?: string | null;
          created_at?: string;
          finished_at?: string | null;
        };
        Update: {
          total_rows?: number;
          imported?: number;
          updated?: number;
          errors?: number;
          error_details?: Json;
          finished_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "csv_imports_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      /** La banca de recursos: textos, audios, videos, imagenes, archivos y enlaces en una sola tabla (migraciones 00105/00106/00131). Distinguidos por `kind`; el atajo es unico entre todos los tipos. */
      response_assets: {
        Row: {
          id: string;
          workspace_id: string;
          kind: "text" | "audio" | "video" | "image" | "file" | "link";
          name: string;
          shortcut: string | null;
          description: string | null;
          tags: string[];
          content: string | null;
          storage_path: string | null;
          mime_type: string | null;
          duration_seconds: number | null;
          size_bytes: number | null;
          transcript: string | null;
          transcript_status: "none" | "pending" | "ready" | "failed";
          transcript_error: string | null;
          transcript_source: "auto" | "manual";
          transcript_started_at: string | null;
          source: "recorded" | "uploaded" | "synthesized" | null;
          url: string | null;
          link_kind: "video" | "imagen" | "testimonio" | "articulo" | "landing" | "formulario" | "agenda" | "pago" | "otro" | "drive" | null;
          preview_path: string | null;
          caption: string | null;
          usage_count: number;
          last_used_at: string | null;
          agent_enabled: boolean;
          is_active: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          kind: "text" | "audio" | "video" | "image" | "file" | "link";
          name: string;
          shortcut?: string | null;
          description?: string | null;
          tags?: string[];
          content?: string | null;
          storage_path?: string | null;
          mime_type?: string | null;
          duration_seconds?: number | null;
          size_bytes?: number | null;
          transcript?: string | null;
          transcript_status?: "none" | "pending" | "ready" | "failed";
          transcript_error?: string | null;
          transcript_source?: "auto" | "manual";
          transcript_started_at?: string | null;
          source?: "recorded" | "uploaded" | "synthesized" | null;
          url?: string | null;
          link_kind?: "video" | "imagen" | "testimonio" | "articulo" | "landing" | "formulario" | "agenda" | "pago" | "otro" | "drive" | null;
          preview_path?: string | null;
          caption?: string | null;
          usage_count?: number;
          last_used_at?: string | null;
          agent_enabled?: boolean;
          is_active?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          name?: string;
          shortcut?: string | null;
          description?: string | null;
          tags?: string[];
          content?: string | null;
          storage_path?: string | null;
          mime_type?: string | null;
          duration_seconds?: number | null;
          size_bytes?: number | null;
          transcript?: string | null;
          transcript_status?: "none" | "pending" | "ready" | "failed";
          transcript_error?: string | null;
          transcript_source?: "auto" | "manual";
          transcript_started_at?: string | null;
          source?: "recorded" | "uploaded" | "synthesized" | null;
          url?: string | null;
          link_kind?: "video" | "imagen" | "testimonio" | "articulo" | "landing" | "formulario" | "agenda" | "pago" | "otro" | "drive" | null;
          preview_path?: string | null;
          caption?: string | null;
          usage_count?: number;
          last_used_at?: string | null;
          agent_enabled?: boolean;
          is_active?: boolean;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "response_assets_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      /** Centro de notificaciones in-app (migracion 00051). */
      notifications: {
        Row: {
          id: string;
          workspace_id: string;
          type: string;
          title: string;
          body: string | null;
          entity_type: string | null;
          entity_id: string | null;
          metadata: Json;
          recipient_id: string | null;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          type: string;
          title: string;
          body?: string | null;
          entity_type?: string | null;
          entity_id?: string | null;
          metadata?: Json;
          recipient_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          read_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      /** Documentos de la base de conocimiento (migracion 00049). */
      knowledge_base: {
        Row: {
          id: string;
          workspace_id: string;
          title: string;
          tags: string[];
          source_file_path: string | null;
          source_mime: string | null;
          source_size_bytes: number | null;
          source_filename: string | null;
          content_md: string | null;
          status: KnowledgeStatus;
          error_detail: string | null;
          chunk_count: number;
          embedding_model: string | null;
          indexed_at: string | null;
          /** Uso interno: nunca llega al prompt de un agente (migracion 00058). */
          internal_only: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
          /** 00443: carpeta, tipo de fuente y dirección del enlace. */
          folder_id: string | null;
          source_kind: "file" | "link" | "text";
          source_url: string | null;
        };
        Insert: {
          folder_id?: string | null;
          source_kind?: "file" | "link" | "text";
          source_url?: string | null;
          id?: string;
          workspace_id: string;
          title: string;
          tags?: string[];
          source_file_path?: string | null;
          source_mime?: string | null;
          source_size_bytes?: number | null;
          source_filename?: string | null;
          content_md?: string | null;
          status?: KnowledgeStatus;
          error_detail?: string | null;
          chunk_count?: number;
          embedding_model?: string | null;
          indexed_at?: string | null;
          internal_only?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          folder_id?: string | null;
          source_kind?: "file" | "link" | "text";
          source_url?: string | null;
          title?: string;
          tags?: string[];
          source_file_path?: string | null;
          source_mime?: string | null;
          source_size_bytes?: number | null;
          source_filename?: string | null;
          content_md?: string | null;
          status?: KnowledgeStatus;
          error_detail?: string | null;
          chunk_count?: number;
          embedding_model?: string | null;
          indexed_at?: string | null;
          internal_only?: boolean;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "knowledge_base_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      /**
       * Fragmentos indexados (migracion 00049).
       *
       * `embedding` se escribe como el literal que espera pgvector
       * ("[0.1,0.2,...]", ver toPgVector) y se lee como string: el tipo vector
       * no tiene representacion propia en JS.
       */
      knowledge_chunks: {
        Row: {
          id: string;
          workspace_id: string;
          document_id: string;
          chunk_index: number;
          content: string;
          token_estimate: number | null;
          embedding: string;
          created_at: string;
          /** 00443: página del PDF donde empieza el trozo; null sin páginas. */
          page: number | null;
        };
        Insert: {
          page?: number | null;
          id?: string;
          workspace_id: string;
          document_id: string;
          chunk_index: number;
          content: string;
          token_estimate?: number | null;
          embedding: string;
          created_at?: string;
        };
        Update: {
          content?: string;
          token_estimate?: number | null;
          embedding?: string;
        };
        Relationships: [
          {
            foreignKeyName: "knowledge_chunks_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "knowledge_base";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "knowledge_chunks_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };

      /**
       * Agentes de IA (migracion 00058). Las columnas de topes de gasto no las
       * puede leer el cliente de un usuario (privilegio de columna, 00060): se
       * leen con service role detras de requireWorkspaceAdmin().
       */
      agents: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          type: string;
          is_enabled: boolean;
          system_prompt: string | null;
          active_prompt_version: number | null;
          provider: string | null;
          model: string | null;
          fallback_provider: string | null;
          fallback_model: string | null;
          temperature: number | null;
          max_output_tokens: number | null;
          model_timeout_seconds: number;
          bundle_window_seconds: number;
          response_delay_seconds: number;
          max_wait_seconds: number | null;
          /** NULL = sin tope (default desde la 00070). */
          max_replies_per_conversation: number | null;
          /** La rafaga ignora entrantes mas viejos que esto, en horas (migracion 00066). */
          burst_max_age_hours: number;
          /** Cierre por inactividad, resumen y clasificacion al cierre (migracion 00067). */
          close_after_inactive_hours: number;
          summary_on_close: boolean;
          classify_on_close: boolean;
          output_format: Json;
          allowed_tools: string[];
          tools_config: Json;
          guardrails: Json;
          knowledge_enabled: boolean;
          knowledge_tags: string[];
          knowledge_fallback: KnowledgeFallback;
          daily_cost_limit_usd: number | null;
          daily_cost_limit_action: CostLimitAction;
          monthly_cost_limit_usd: number | null;
          monthly_cost_limit_action: CostLimitAction;
          enabled_channel_ids: string[];
          /** { channel_id: "send" | "draft" | "rules" }; sin entrada = send (00070/00077). */
          channel_modes: Json;
          /** Reglas de respuesta condición→acción (00077). */
          response_rules: Json;
          response_rules_default: ResponseRuleAction;
          /** 00441: en borrador, las acciones esperan aprobación. */
          actions_need_approval: boolean;
          /** 00441: ejemplos automáticos y umbral de reglas aprendidas. */
          learning: Json;
          /** 00443: cerrar con «Fuente: documento, pág. N» al usar Conocimiento. */
          cite_sources: boolean;
          /** 00443: documentos y carpetas de Conocimiento a los que llega. */
          knowledge_document_ids: string[];
          knowledge_folder_ids: string[];
          /** Espera tras un saliente externo, en minutos (00077, F7). */
          external_reply_cooldown_minutes: number;
          config: Json;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          type?: string;
          is_enabled?: boolean;
          system_prompt?: string | null;
          active_prompt_version?: number | null;
          provider?: string | null;
          model?: string | null;
          fallback_provider?: string | null;
          fallback_model?: string | null;
          temperature?: number | null;
          max_output_tokens?: number | null;
          model_timeout_seconds?: number;
          bundle_window_seconds?: number;
          response_delay_seconds?: number;
          max_wait_seconds?: number | null;
          max_replies_per_conversation?: number | null;
          burst_max_age_hours?: number;
          close_after_inactive_hours?: number;
          summary_on_close?: boolean;
          classify_on_close?: boolean;
          output_format?: Json;
          allowed_tools?: string[];
          tools_config?: Json;
          guardrails?: Json;
          knowledge_enabled?: boolean;
          knowledge_tags?: string[];
          knowledge_fallback?: KnowledgeFallback;
          daily_cost_limit_usd?: number | null;
          daily_cost_limit_action?: CostLimitAction;
          monthly_cost_limit_usd?: number | null;
          monthly_cost_limit_action?: CostLimitAction;
          enabled_channel_ids?: string[];
          channel_modes?: Json;
          response_rules?: Json;
          response_rules_default?: ResponseRuleAction;
          actions_need_approval?: boolean;
          learning?: Json;
          cite_sources?: boolean;
          knowledge_document_ids?: string[];
          knowledge_folder_ids?: string[];
          external_reply_cooldown_minutes?: number;
          config?: Json;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          name?: string;
          type?: string;
          is_enabled?: boolean;
          system_prompt?: string | null;
          active_prompt_version?: number | null;
          provider?: string | null;
          model?: string | null;
          fallback_provider?: string | null;
          fallback_model?: string | null;
          temperature?: number | null;
          max_output_tokens?: number | null;
          model_timeout_seconds?: number;
          bundle_window_seconds?: number;
          response_delay_seconds?: number;
          max_wait_seconds?: number | null;
          max_replies_per_conversation?: number | null;
          burst_max_age_hours?: number;
          close_after_inactive_hours?: number;
          summary_on_close?: boolean;
          classify_on_close?: boolean;
          output_format?: Json;
          allowed_tools?: string[];
          tools_config?: Json;
          guardrails?: Json;
          knowledge_enabled?: boolean;
          knowledge_tags?: string[];
          knowledge_fallback?: KnowledgeFallback;
          daily_cost_limit_usd?: number | null;
          daily_cost_limit_action?: CostLimitAction;
          monthly_cost_limit_usd?: number | null;
          monthly_cost_limit_action?: CostLimitAction;
          enabled_channel_ids?: string[];
          channel_modes?: Json;
          response_rules?: Json;
          response_rules_default?: ResponseRuleAction;
          actions_need_approval?: boolean;
          learning?: Json;
          cite_sources?: boolean;
          knowledge_document_ids?: string[];
          knowledge_folder_ids?: string[];
          external_reply_cooldown_minutes?: number;
          config?: Json;
          created_by?: string | null;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      /** Historial inmutable del system prompt (migracion 00058). */
      agent_learned_rules: {
        Row: {
          id: string;
          workspace_id: string;
          agent_id: string;
          reason_key: string;
          text: string;
          evidence: Json;
          source_ids: string[];
          rejections: number;
          status: "proposed" | "active" | "discarded" | "retired";
          proposed_at: string;
          decided_by: string | null;
          decided_at: string | null;
          version: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          agent_id: string;
          reason_key: string;
          text: string;
          evidence?: Json;
          source_ids?: string[];
          rejections?: number;
          status?: "proposed" | "active" | "discarded" | "retired";
          decided_by?: string | null;
          decided_at?: string | null;
          version?: number | null;
        };
        Update: {
          text?: string;
          status?: "proposed" | "active" | "discarded" | "retired";
          decided_by?: string | null;
          decided_at?: string | null;
          version?: number | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      ai_proposals: {
        Row: {
          id: string;
          workspace_id: string;
          agent_id: string | null;
          run_id: string | null;
          requested_by: string | null;
          channel_id: string | null;
          conversation_id: string | null;
          subject_type: string | null;
          subject_id: string | null;
          kind: "action" | "message";
          tool_key: string;
          label: string;
          summary: string | null;
          params_proposed: Json;
          params_final: Json | null;
          tool_config: Json;
          status: "pending" | "approving" | "approved" | "approved_edited" | "rejected" | "failed" | "expired";
          reject_reason: string | null;
          reject_note: string | null;
          result: Json | null;
          error: string | null;
          audit_log_id: string | null;
          decided_by: string | null;
          decided_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          agent_id?: string | null;
          run_id?: string | null;
          requested_by?: string | null;
          channel_id?: string | null;
          conversation_id?: string | null;
          subject_type?: string | null;
          subject_id?: string | null;
          kind?: "action" | "message";
          tool_key: string;
          label: string;
          summary?: string | null;
          params_proposed?: Json;
          params_final?: Json | null;
          tool_config?: Json;
          status?: "pending" | "approving" | "approved" | "approved_edited" | "rejected" | "failed" | "expired";
          reject_reason?: string | null;
          reject_note?: string | null;
          result?: Json | null;
          error?: string | null;
          audit_log_id?: string | null;
          decided_by?: string | null;
          decided_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          params_final?: Json | null;
          status?: "pending" | "approving" | "approved" | "approved_edited" | "rejected" | "failed" | "expired";
          reject_reason?: string | null;
          reject_note?: string | null;
          result?: Json | null;
          error?: string | null;
          audit_log_id?: string | null;
          decided_by?: string | null;
          decided_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      knowledge_folders: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          name?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      agent_prompt_versions: {
        Row: {
          id: string;
          workspace_id: string;
          agent_id: string;
          version: number;
          system_prompt: string;
          note: string | null;
          created_by: string | null;
          created_at: string;
          /** 00442: la foto de las reglas aprendidas activas en esta versión. */
          learned_rules: Json;
          change_kind: "prompt" | "learned_rules" | "restore";
        };
        Insert: {
          id?: string;
          workspace_id: string;
          agent_id: string;
          version: number;
          system_prompt: string;
          note?: string | null;
          variant?: string | null;
          created_by?: string | null;
          learned_rules?: Json;
          change_kind?: "prompt" | "learned_rules" | "restore";
          created_at?: string;
        };
        // Inmutable: sin UPDATE en la RLS.
        Update: Record<string, never>;
        Relationships: [];
      };
      // @plantilla-desde(llamadas)
      /** Un analizador por tipo de reunion o area (00303). Escribe solo el servidor. */
      call_analysis_profiles: {
        Row: {
          id: string;
          workspace_id: string;
          category_id: string;
          shape: "sales" | "general";
          mode: "manual" | "auto";
          rules: Json;
          rubric: Json | null;
          auto_summary: boolean;
          auto_memory: boolean;
          auto_knowledge: boolean;
          /** Servicios A4 (00366): {enabled, client_message}. Nace apagado. */
          proposals?: Json;
          active_prompt_version: number | null;
          archived_at: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          category_id: string;
          shape?: "sales" | "general";
          mode?: "manual" | "auto";
          rules?: Json;
          rubric?: Json | null;
          auto_summary?: boolean;
          auto_memory?: boolean;
          auto_knowledge?: boolean;
          proposals?: Json;
          active_prompt_version?: number | null;
          archived_at?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["call_analysis_profiles"]["Insert"]>;
        Relationships: [];
      };
      // @plantilla-hasta(llamadas)
      /**
       * Historial de instrucciones (la parte editable del prompt) de las
       * tareas de IA, mismo patron que agent_prompt_versions (migracion
       * 00137). Solo Owner/Admin; nadie actualiza ni borra una version.
       */
      ai_task_prompt_versions: {
        Row: {
          id: string;
          workspace_id: string;
          task: "message_classification" | "conversation_summary" | "close_classification" | "media_description" | "ads_analysis" | "ads_matching" | "call_classification" | "call_analysis" | "call_summary";
          version: number;
          instructions: string;
          note: string | null;
          variant: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          task: "message_classification" | "conversation_summary" | "close_classification" | "media_description" | "ads_analysis" | "ads_matching" | "call_classification" | "call_analysis" | "call_summary";
          version: number;
          instructions: string;
          note?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        // Inmutable: sin UPDATE en la RLS.
        Update: Record<string, never>;
        Relationships: [];
      };
      /**
       * Una fila por llamada a IA del sistema (migracion 00059). Solo la escribe
       * el service role. Tokens y costo: solo legibles por service role (00060);
       * el cliente de usuario tiene que listar AGENT_RUN_PUBLIC_COLUMNS.
       */
      agent_runs: {
        Row: {
          id: string;
          workspace_id: string;
          source: AgentRunSource;
          agent_id: string | null;
          prompt_version: number | null;
          conversation_id: string | null;
          thread_id: string | null;
          contact_id: string | null;
          channel_id: string | null;
          trigger: AgentRunTrigger;
          status: AgentRunStatus;
          status_detail: string | null;
          /** Que decidio el turno (00077, F9/F12). */
          routing: Json | null;
          intent: Json | null;
          provider: string | null;
          model: string | null;
          input_tokens: number | null;
          output_tokens: number | null;
          cached_tokens: number | null;
          embedding_tokens: number | null;
          /** Segundos de audio transcriptos (00103). Se cobran por duracion, no por tokens. */
          audio_seconds: number | null;
          cost_usd: number | null;
          pricing_id: string | null;
          latency_ms: number | null;
          step_count: number;
          error: string | null;
          created_at: string;
          completed_at: string | null;
          /** Ultimo entrante de la rafaga que responde el turno (00070). */
          inbound_at: string | null;
          /** Cuando salio la respuesta de verdad (00070). */
          responded_at: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          source: AgentRunSource;
          agent_id?: string | null;
          prompt_version?: number | null;
          conversation_id?: string | null;
          thread_id?: string | null;
          contact_id?: string | null;
          channel_id?: string | null;
          trigger: AgentRunTrigger;
          status?: AgentRunStatus;
          routing?: Json | null;
          intent?: Json | null;
          status_detail?: string | null;
          provider?: string | null;
          model?: string | null;
          input_tokens?: number | null;
          output_tokens?: number | null;
          cached_tokens?: number | null;
          embedding_tokens?: number | null;
          audio_seconds?: number | null;
          cost_usd?: number | null;
          pricing_id?: string | null;
          latency_ms?: number | null;
          step_count?: number;
          error?: string | null;
          created_at?: string;
          completed_at?: string | null;
          inbound_at?: string | null;
          responded_at?: string | null;
        };
        Update: {
          prompt_version?: number | null;
          conversation_id?: string | null;
          thread_id?: string | null;
          contact_id?: string | null;
          channel_id?: string | null;
          status?: AgentRunStatus;
          routing?: Json | null;
          intent?: Json | null;
          status_detail?: string | null;
          provider?: string | null;
          model?: string | null;
          input_tokens?: number | null;
          output_tokens?: number | null;
          cached_tokens?: number | null;
          embedding_tokens?: number | null;
          audio_seconds?: number | null;
          cost_usd?: number | null;
          pricing_id?: string | null;
          latency_ms?: number | null;
          step_count?: number;
          error?: string | null;
          completed_at?: string | null;
          inbound_at?: string | null;
          responded_at?: string | null;
        };
        Relationships: [];
      };
      /**
       * Respuestas del agente que esperan aprobacion (modo borrador, 00070).
       * Solo el service role inserta. El usuario puede tomar (sending),
       * descartar o pedir otra version, siempre a su nombre (RLS).
       */
      agent_drafts: {
        Row: {
          id: string;
          workspace_id: string;
          agent_id: string | null;
          conversation_id: string;
          contact_id: string;
          channel_id: string;
          run_id: string | null;
          status: AgentDraftStatus;
          body: string | null;
          body_parts: Json | null;
          no_reply_reason: string | null;
          suggested_actions: Json;
          applied_actions: Json;
          burst_message_ids: string[];
          burst_started_at: string | null;
          burst_last_inbound_at: string | null;
          sendable_until: string | null;
          alerted_thresholds: number[];
          window_missed_at: string | null;
          missed_while_assigned_to: string | null;
          sent_body: string | null;
          send_error: string | null;
          sent_message_id: string | null;
          discard_reason: string | null;
          /** 00441: motivo de la lista cerrada (opcional) y su nota. */
          reject_reason: string | null;
          reject_note: string | null;
          regenerate_instruction: string | null;
          previous_draft_id: string | null;
          decided_at: string | null;
          decided_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          agent_id?: string | null;
          conversation_id: string;
          contact_id: string;
          channel_id: string;
          run_id?: string | null;
          status?: AgentDraftStatus;
          body?: string | null;
          body_parts?: Json | null;
          no_reply_reason?: string | null;
          suggested_actions?: Json;
          applied_actions?: Json;
          burst_message_ids?: string[];
          burst_started_at?: string | null;
          burst_last_inbound_at?: string | null;
          sendable_until?: string | null;
          alerted_thresholds?: number[];
          window_missed_at?: string | null;
          missed_while_assigned_to?: string | null;
          sent_body?: string | null;
          send_error?: string | null;
          sent_message_id?: string | null;
          discard_reason?: string | null;
          reject_reason?: string | null;
          reject_note?: string | null;
          regenerate_instruction?: string | null;
          previous_draft_id?: string | null;
          decided_at?: string | null;
          decided_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: AgentDraftStatus;
          sendable_until?: string | null;
          alerted_thresholds?: number[];
          window_missed_at?: string | null;
          missed_while_assigned_to?: string | null;
          sent_body?: string | null;
          send_error?: string | null;
          sent_message_id?: string | null;
          discard_reason?: string | null;
          reject_reason?: string | null;
          reject_note?: string | null;
          regenerate_instruction?: string | null;
          decided_at?: string | null;
          decided_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      agent_run_steps: {
        Row: {
          id: string;
          workspace_id: string;
          run_id: string;
          step_index: number;
          kind: AgentRunStepKind;
          name: string | null;
          input: Json | null;
          output: Json | null;
          kb_chunk_ids: string[] | null;
          audit_log_id: string | null;
          duration_ms: number | null;
          error: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          run_id: string;
          step_index: number;
          kind: AgentRunStepKind;
          name?: string | null;
          input?: Json | null;
          output?: Json | null;
          kb_chunk_ids?: string[] | null;
          audit_log_id?: string | null;
          duration_ms?: number | null;
          error?: string | null;
          created_at?: string;
        };
        Update: {
          input?: Json | null;
          output?: Json | null;
        };
        Relationships: [];
      };
      /** Precios por millon de tokens con vigencia (migracion 00059). */
      model_pricing: {
        Row: {
          id: string;
          workspace_id: string;
          provider: string;
          model: string;
          input_per_mtok: number;
          output_per_mtok: number;
          cached_input_per_mtok: number;
          /** USD por hora de audio (00103). Solo los modelos de transcripcion. */
          audio_per_hour: number | null;
          currency: string;
          valid_from: string;
          note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          provider: string;
          model: string;
          input_per_mtok: number;
          output_per_mtok: number;
          cached_input_per_mtok: number;
          audio_per_hour?: number | null;
          currency?: string;
          valid_from?: string;
          note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          provider?: string;
          model?: string;
          input_per_mtok?: number;
          output_per_mtok?: number;
          cached_input_per_mtok?: number;
          currency?: string;
          valid_from?: string;
          note?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };

      // ── Etapa 2, bloque 2 (migracion 00082) ────────────────────────────
      oauth_connections: {
        Row: {
          id: string;
          workspace_id: string;
          provider: OAuthProvider;
          /** null = la conexion es del workspace, no de una persona. */
          user_id: string | null;
          external_account_id: string | null;
          account_label: string | null;
          /** Los permisos otorgados de verdad, no los pedidos. */
          granted_scopes: string[];
          token_expires_at: string | null;
          refresh_expires_at: string | null;
          status: OAuthConnectionStatus;
          last_error: string | null;
          last_refreshed_at: string | null;
          /** Los tokens viven en Vault con este prefijo, nunca en esta tabla. */
          vault_secret_prefix: string;
          created_at: string;
          updated_at: string;
          // @plantilla-desde(llamadas)
          /** Sincronizacion con la fuente (Fathom, 00145). */
          last_synced_at: string | null;
          sync_watermark: string | null;
          sync_cursor: string | null;
          sync_last_error: string | null;
          /** Candado de renovacion del refresh token (claim_oauth_refresh). */
          refresh_locked_until: string | null;
          /** El avance de la importacion del historial (00297, lib/fathom/history-state.ts). */
          history_import: Json | null; // @plantilla-quitar(llamadas)
          /** Que importa esta conexion (00304, lib/fathom/settings.ts). */
          fathom_settings: Json; // @plantilla-quitar(llamadas)
          // @plantilla-hasta(llamadas)
        };
        Insert: {
          id?: string;
          workspace_id: string;
          provider: OAuthProvider;
          user_id?: string | null;
          external_account_id?: string | null;
          account_label?: string | null;
          granted_scopes?: string[];
          token_expires_at?: string | null;
          refresh_expires_at?: string | null;
          status?: OAuthConnectionStatus;
          last_error?: string | null;
          last_refreshed_at?: string | null;
          vault_secret_prefix: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          external_account_id?: string | null;
          account_label?: string | null;
          granted_scopes?: string[];
          token_expires_at?: string | null;
          refresh_expires_at?: string | null;
          status?: OAuthConnectionStatus;
          last_error?: string | null;
          last_refreshed_at?: string | null;
          vault_secret_prefix?: string;
          updated_at?: string;
          // @plantilla-desde(llamadas)
          last_synced_at?: string | null;
          sync_watermark?: string | null;
          sync_cursor?: string | null;
          sync_last_error?: string | null;
          refresh_locked_until?: string | null;
          history_import?: Json | null; // @plantilla-quitar(llamadas)
          fathom_settings?: Json; // @plantilla-quitar(llamadas)
          // @plantilla-hasta(llamadas)
        };
        Relationships: [];
      };

      // ── Etapa 2, bloque 3 (migracion 00083) ───────────────────────────
      content_ideas: {
        Row: {
          id: string;
          workspace_id: string;
          title: string;
          format: string | null;
          reference: string | null;
          /** El texto unico de la idea (00116). */
          content: string | null;
          /** Redes a las que apunta: es una intencion, al aprobar se hereda. */
          platforms: SocialPlatform[];
          offer_id: string | null;
          pillar_id: string | null;
          funnel_stage: FunnelStage | null;
          status: ContentIdeaStatus;
          source: "manual" | "agent" | "call";
          /** De que llamada salio la idea (00149), si source = 'call'. */ // @plantilla-quitar(llamadas)
          call_id: string | null; // @plantilla-quitar(llamadas)
          position: number;
          created_by: string | null;
          approved_by: string | null;
          approved_at: string | null;
          discarded_reason: string | null;
          /** Reservados para la etapa 3: hoy siempre vacios. */
          score: number | null;
          target_audience: string | null;
          awareness_level: string | null;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          title: string;
          format?: string | null;
          reference?: string | null;
          content?: string | null;
          platforms?: SocialPlatform[];
          offer_id?: string | null;
          pillar_id?: string | null;
          funnel_stage?: FunnelStage | null;
          status?: ContentIdeaStatus;
          source?: "manual" | "agent" | "call";
          call_id?: string | null; // @plantilla-quitar(llamadas)
          position?: number;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          title?: string;
          format?: string | null;
          reference?: string | null;
          content?: string | null;
          platforms?: SocialPlatform[];
          offer_id?: string | null;
          pillar_id?: string | null;
          funnel_stage?: FunnelStage | null;
          status?: ContentIdeaStatus;
          position?: number;
          approved_by?: string | null;
          approved_at?: string | null;
          discarded_reason?: string | null;
          deleted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };

      content_posts: {
        Row: {
          /** Código corto de la pieza para los links (00230; lo completa un trigger). */
          attribution_code: string;
          id: string;
          workspace_id: string;
          idea_id: string | null;
          title: string;
          format: string | null;
          /** El guion completo para grabar (00116). */
          script: string | null;
          /** Instrucciones de produccion (00116). */
          recording_notes: string | null;
          offer_id: string | null;
          pillar_id: string | null;
          funnel_stage: FunnelStage | null;
          reference: string | null;
          caption: string | null;
          /** Lo propio de cada red, incluida su fecha tentativa. */
          networks: Json;
          media: Json;
          copy_source: CopySource;
          /** Si el copywriter esta escribiendo esta pieza (E6). */
          copy_status: "idle" | "generating" | "failed";
          ai_unreviewed: boolean;
          status: ContentPostStatus;
          current_version: number;
          position: number;
          created_by: string | null;
          /** Responsable de la pieza (00223). Por defecto, quien la crea; se puede cambiar. */
          assigned_to: string | null;
          approved_by: string | null;
          approved_at: string | null;
          review_note: string | null;
          source: "manual" | "agent";
          archived_at: string | null;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          /** Código corto de la pieza para los links (00230; lo completa un trigger). */
          attribution_code?: string;
          id?: string;
          workspace_id: string;
          idea_id?: string | null;
          title: string;
          format?: string | null;
          script?: string | null;
          recording_notes?: string | null;
          offer_id?: string | null;
          pillar_id?: string | null;
          funnel_stage?: FunnelStage | null;
          reference?: string | null;
          caption?: string | null;
          networks?: Json;
          media?: Json;
          copy_source?: CopySource;
          copy_status?: "idle" | "generating" | "failed";
          ai_unreviewed?: boolean;
          status?: ContentPostStatus;
          position?: number;
          created_by?: string | null;
          assigned_to?: string | null;
          created_at?: string;
        };
        Update: {
          /** Código corto de la pieza para los links (00230; lo completa un trigger). */
          attribution_code?: string;
          idea_id?: string | null;
          title?: string;
          format?: string | null;
          script?: string | null;
          recording_notes?: string | null;
          offer_id?: string | null;
          pillar_id?: string | null;
          funnel_stage?: FunnelStage | null;
          reference?: string | null;
          caption?: string | null;
          networks?: Json;
          media?: Json;
          copy_source?: CopySource;
          copy_status?: "idle" | "generating" | "failed";
          ai_unreviewed?: boolean;
          status?: ContentPostStatus;
          current_version?: number;
          position?: number;
          approved_by?: string | null;
          assigned_to?: string | null;
          approved_at?: string | null;
          review_note?: string | null;
          archived_at?: string | null;
          deleted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };

      /** Pilares de contenido (00116). Se archivan, no se borran. */
      content_pillars: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          color: string | null;
          archived_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          color?: string | null;
          archived_at?: string | null;
          created_by?: string | null;
        };
        Update: {
          name?: string;
          color?: string | null;
          archived_at?: string | null;
        };
        Relationships: [];
      };

      /** Ofertas a las que apunta una idea o pieza (00116). Se archivan, no se borran. */
      // El catalogo de PRODUCTOS (antes "ofertas"; 00134 suma precio y estado).
      // @plantilla-desde(ventas)
      /** Ventas (Etapa 5, 00162). Solo las escribe el servidor; nada se borra. */
      sales: {
        Row: {
          id: string;
          workspace_id: string;
          contact_id: string;
          product_variant_id: string;
          product_snapshot: Json;
          base_amount: number;
          discount_amount: number;
          final_amount: number;
          discount_reason: string | null;
          currency: "USD";
          status: "pending_payment" | "reserved" | "paid" | "overdue" | "subscription_active" | "cancelled" | "refunded" | "disputed" | "subscription_cancelled";
          financing_type: "full" | "reservation_balance" | "installments" | "reservation_installments" | "subscription";
          subscription_interval: "monthly" | "quarterly" | "yearly" | null;
          sale_date: string;
          setter_id: string | null;
          vendedor_id: string | null;
          attribution: Json | null;
          attribution_touch_id: string | null;
          attribution_type: "last_touch" | "manual" | "none";
          booking_id: string | null;
          service_starts_at: string | null;
          notes: string | null;
          plan_unbalanced: boolean;
          cancelled_at: string | null;
          cancelled_by: string | null;
          cancellation_reason: string | null;
          subscription_cancelled_at: string | null;
          subscription_cancel_reason: string | null;
          refunded_at: string | null;
          opportunity_stage: string | null;
          stage_entered_at: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };

      /** Tareas del equipo (00196). El cliente solo escribe las columnas que le da el GRANT; el resto, el servidor o las RPC (00197). */
      // @plantilla-hasta(ventas)
      // @plantilla-desde(tareas)
      tasks: {
        Row: TaskRow;
        Insert: Partial<Omit<TaskRow, "id" | "workspace_id" | "title" | "blocked_by">> & {
          id?: string;
          workspace_id: string;
          title: string;
        };
        Update: Partial<Omit<TaskRow, "id" | "workspace_id" | "blocked_by">> & { blocked_by?: Json };
        Relationships: [];
      };

      /** Pagos de una venta (00162). Un reembolso es otra fila (type refund, monto negativo). */
      // @plantilla-hasta(tareas)
      // @plantilla-desde(ventas)
      payments: {
        Row: {
          id: string;
          workspace_id: string;
          sale_id: string;
          type: "full" | "reservation" | "installment" | "refund";
          amount: number;
          currency: "USD";
          status: "scheduled" | "paid" | "overdue" | "uncollectible" | "refunded" | "cancelled";
          due_date: string | null;
          original_due_date: string | null;
          reschedule_count: number;
          paid_at: string | null;
          paid_on: string | null;
          delay_days: number | null;
          payment_method: string | null;
          payment_option_snapshot: Json | null;
          provider_fee_amount: number | null;
          provider_fee_percent: number | null;
          provider_fee_fixed: number | null;
          receipt_path: string | null;
          notes: string | null;
          reschedule_reason: string | null;
          uncollectible_reason: string | null;
          refund_reason: string | null;
          revert_reason: string | null;
          refund_of_payment_id: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      // @plantilla-hasta(ventas)

      /** Reglas de asignacion automatica (00161): una fila por workspace y kind. */
      assignment_rules: {
        Row: {
          id: string;
          workspace_id: string;
          kind: "setter" | "vendedor" | "referral";
          entity_type: "contact";
          mode: "manual" | "round_robin" | "condition_based";
          enabled_member_ids: string[];
          last_assigned_member_id: string | null;
          condition_rules: Json;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          kind: "setter" | "vendedor" | "referral";
          entity_type?: "contact";
          mode?: "manual" | "round_robin" | "condition_based";
          enabled_member_ids?: string[];
          last_assigned_member_id?: string | null;
          condition_rules?: Json;
          updated_by?: string | null;
        };
        Update: {
          mode?: "manual" | "round_robin" | "condition_based";
          enabled_member_ids?: string[];
          last_assigned_member_id?: string | null;
          condition_rules?: Json;
          updated_by?: string | null;
        };
        Relationships: [];
      };

      /** Llamadas de WhatsApp recibidas (00258). Escribe solo el webhook. */
      whatsapp_calls: {
        Row: {
          id: string;
          workspace_id: string;
          channel_id: string;
          conversation_id: string;
          platform_call_id: string;
          is_video: boolean;
          status: "ringing" | "answered" | "missed" | "rejected";
          started_at: string;
          answered_at: string | null;
          ended_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };

      /** Grupos de WhatsApp activados en un numero (00280). Escribe solo el servidor. */
      whatsapp_groups: {
        Row: {
          id: string;
          workspace_id: string;
          channel_id: string;
          group_jid: string;
          subject: string;
          picture_url: string | null;
          size: number | null;
          announce: boolean;
          in_inbox: boolean;
          save_contacts: boolean;
          last_message_at: string | null;
          last_message_preview: string | null;
          unread_count: number;
          left_at: string | null;
          /** 00344: 'group' | 'announce' (el de Avisos de una comunidad). */
          kind: string;
          parent_group_jid: string | null;
          community_subject: string | null;
          description: string | null;
          restrict: boolean;
          number_is_admin: boolean | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          channel_id: string;
          group_jid: string;
          subject: string;
          picture_url?: string | null;
          size?: number | null;
          announce?: boolean;
          in_inbox?: boolean;
          save_contacts?: boolean;
          last_message_at?: string | null;
          last_message_preview?: string | null;
          unread_count?: number;
          left_at?: string | null;
          kind?: string;
          parent_group_jid?: string | null;
          community_subject?: string | null;
          description?: string | null;
          restrict?: boolean;
          number_is_admin?: boolean | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          channel_id?: string;
          group_jid?: string;
          subject?: string;
          picture_url?: string | null;
          size?: number | null;
          announce?: boolean;
          in_inbox?: boolean;
          save_contacts?: boolean;
          last_message_at?: string | null;
          last_message_preview?: string | null;
          unread_count?: number;
          left_at?: string | null;
          kind?: string;
          parent_group_jid?: string | null;
          community_subject?: string | null;
          description?: string | null;
          restrict?: boolean;
          number_is_admin?: boolean | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      /** Miembros de un grupo activado (00280). participant_id = telefono o @lid. */
      whatsapp_group_members: {
        Row: {
          id: string;
          workspace_id: string;
          group_id: string;
          participant_id: string;
          phone: string | null;
          lid: string | null;
          display_name: string | null;
          is_admin: boolean;
          source: "join" | "import" | "activity";
          joined_at: string;
          left_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          group_id: string;
          participant_id: string;
          phone?: string | null;
          lid?: string | null;
          display_name?: string | null;
          is_admin?: boolean;
          source?: "join" | "import" | "activity";
          joined_at?: string;
          left_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          group_id?: string;
          participant_id?: string;
          phone?: string | null;
          lid?: string | null;
          display_name?: string | null;
          is_admin?: boolean;
          source?: "join" | "import" | "activity";
          joined_at?: string;
          left_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      /** Mensajes de un grupo activado (00280). poll = {name, options[], selectableCount}. */
      whatsapp_group_messages: {
        Row: {
          id: string;
          workspace_id: string;
          group_id: string;
          platform_message_id: string | null;
          direction: "inbound" | "outbound";
          sender_participant_id: string | null;
          sender_name: string | null;
          text: string | null;
          attachments: Json | null;
          poll: Json | null;
          origin: "app" | "external" | "flow";
          status: "pending" | "sent" | "failed";
          send_error: string | null;
          sent_by_user_id: string | null;
          sent_by_flow_id: string | null;
          sent_by_node_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          group_id: string;
          platform_message_id?: string | null;
          direction: "inbound" | "outbound";
          sender_participant_id?: string | null;
          sender_name?: string | null;
          text?: string | null;
          attachments?: Json | null;
          poll?: Json | null;
          origin?: "app" | "external" | "flow";
          status?: "pending" | "sent" | "failed";
          send_error?: string | null;
          sent_by_user_id?: string | null;
          sent_by_flow_id?: string | null;
          sent_by_node_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          group_id?: string;
          platform_message_id?: string | null;
          direction?: "inbound" | "outbound";
          sender_participant_id?: string | null;
          sender_name?: string | null;
          text?: string | null;
          attachments?: Json | null;
          poll?: Json | null;
          origin?: "app" | "external" | "flow";
          status?: "pending" | "sent" | "failed";
          send_error?: string | null;
          sent_by_user_id?: string | null;
          sent_by_flow_id?: string | null;
          sent_by_node_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };

      /** Reacciones en un grupo (00280): una por persona y mensaje. */
      whatsapp_group_reactions: {
        Row: {
          id: string;
          workspace_id: string;
          group_id: string;
          message_id: string;
          participant_id: string;
          from_me: boolean;
          emoji: string;
          removed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          group_id: string;
          message_id: string;
          participant_id: string;
          from_me?: boolean;
          emoji: string;
          removed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          group_id?: string;
          message_id?: string;
          participant_id?: string;
          from_me?: boolean;
          emoji?: string;
          removed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      /** El voto vigente de cada persona en una encuesta de un grupo (00280). */
      whatsapp_poll_votes: {
        Row: {
          id: string;
          workspace_id: string;
          group_id: string;
          message_id: string;
          participant_id: string;
          selected_options: string[];
          voted_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          group_id: string;
          message_id: string;
          participant_id: string;
          selected_options?: string[];
          voted_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          group_id?: string;
          message_id?: string;
          participant_id?: string;
          selected_options?: string[];
          voted_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      /** Biblioteca de stickers de WhatsApp (00257). Escribe solo el servidor. */
      stickers: {
        Row: {
          id: string;
          workspace_id: string;
          storage_path: string;
          sha256: string;
          mime_type: string;
          is_animated: boolean;
          size_bytes: number | null;
          source: "uploaded" | "sent" | "saved";
          is_favorite: boolean;
          use_count: number;
          last_used_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          storage_path: string;
          sha256: string;
          mime_type?: string;
          is_animated?: boolean;
          size_bytes?: number | null;
          source: "uploaded" | "sent" | "saved";
          is_favorite?: boolean;
          use_count?: number;
          last_used_at?: string | null;
          created_by?: string | null;
          deleted_at?: string | null;
        };
        Update: {
          is_favorite?: boolean;
          use_count?: number;
          last_used_at?: string | null;
          deleted_at?: string | null;
          source?: "uploaded" | "sent" | "saved";
        };
        Relationships: [];
      };

      /** Reglas de asignacion de conversaciones por cuenta (00255). Escribe solo el servidor. */
      conversation_assignment_rules: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          position: number;
          enabled: boolean;
          channel_ids: string[];
          mode: "fixed" | "round_robin";
          member_ids: string[];
          last_assigned_member_id: string | null;
          setter_mode: "none" | "if_empty" | "overwrite";
          archived_at: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name?: string;
          position?: number;
          enabled?: boolean;
          channel_ids?: string[];
          mode?: "fixed" | "round_robin";
          member_ids?: string[];
          last_assigned_member_id?: string | null;
          setter_mode?: "none" | "if_empty" | "overwrite";
          archived_at?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
        };
        Update: {
          name?: string;
          position?: number;
          enabled?: boolean;
          channel_ids?: string[];
          mode?: "fixed" | "round_robin";
          member_ids?: string[];
          last_assigned_member_id?: string | null;
          setter_mode?: "none" | "if_empty" | "overwrite";
          archived_at?: string | null;
          updated_by?: string | null;
        };
        Relationships: [];
      };

      /** Catalogo de productos (00159). */
      products: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          description: string | null;
          product_type: "programa" | "mentoria" | "curso" | "evento" | "servicio" | "producto";
          display_order: number;
          status: "active" | "inactive" | "discontinued";
          archived_at: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          description?: string | null;
          product_type?: "programa" | "mentoria" | "curso" | "evento" | "servicio" | "producto";
          display_order?: number;
          status?: "active" | "inactive" | "discontinued";
          archived_at?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
        };
        Update: {
          name?: string;
          description?: string | null;
          product_type?: "programa" | "mentoria" | "curso" | "evento" | "servicio" | "producto";
          display_order?: number;
          status?: "active" | "inactive" | "discontinued";
          archived_at?: string | null;
          updated_by?: string | null;
        };
        Relationships: [];
      };

      /** Como se vende un producto: duracion, garantia, facturacion y PRECIO en USD (00159, 00169). */
      product_variants: {
        Row: {
          id: string;
          workspace_id: string;
          product_id: string;
          name: string;
          duration_type: "days" | "weeks" | "months" | "lifetime";
          duration_value: number | null;
          event_date: string | null;
          labels: string[];
          description: string | null;
          billing_type: "one_time" | "recurring";
          billing_interval: "monthly" | "quarterly" | "yearly" | null;
          display_order: number;
          price: number;
          archived_at: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          product_id: string;
          name: string;
          duration_type?: "days" | "weeks" | "months" | "lifetime";
          duration_value?: number | null;
          event_date?: string | null;
          labels?: string[];
          description?: string | null;
          billing_type?: "one_time" | "recurring";
          billing_interval?: "monthly" | "quarterly" | "yearly" | null;
          display_order?: number;
          price?: number;
          archived_at?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
        };
        Update: {
          name?: string;
          duration_type?: "days" | "weeks" | "months" | "lifetime";
          duration_value?: number | null;
          event_date?: string | null;
          labels?: string[];
          description?: string | null;
          billing_type?: "one_time" | "recurring";
          billing_interval?: "monthly" | "quarterly" | "yearly" | null;
          display_order?: number;
          price?: number;
          archived_at?: string | null;
          updated_by?: string | null;
        };
        Relationships: [];
      };

      content_post_versions: {
        Row: {
          id: string;
          workspace_id: string;
          post_id: string;
          version_no: number;
          snapshot: Json;
          author_kind: "human" | "ai" | "system";
          author_id: string | null;
          reason: VersionReason;
          created_at: string;
          /** Contenido v4, C6: cuando se toco por ultima vez esta fila (la sesion de edicion). */
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          post_id: string;
          version_no: number;
          snapshot: Json;
          author_kind?: "human" | "ai" | "system";
          author_id?: string | null;
          reason: VersionReason;
          created_at?: string;
          updated_at?: string;
        };
        Update: { snapshot?: Json; updated_at?: string };
        Relationships: [];
      };

      social_posts: {
        Row: {
          /** Responsable de una publicación sin pieza (00230). */
          assigned_to: string | null;
          id: string;
          workspace_id: string;
          content_post_id: string | null;
          social_account_id: string | null;
          platform: SocialPlatform;
          publisher: string | null;
          publisher_ref: string | null;
          publish_progress: Json | null;
          origin: "system" | "external" | "manual";
          status: SocialPostStatus | null;
          scheduled_at: string | null;
          attempts: number;
          last_error: string | null;
          last_error_kind: "temporary" | "permanent" | null;
          requested_visibility: string | null;
          actual_visibility: string | null;
          warning: string | null;
          external_post_id: string | null;
          url: string | null;
          published_at: string | null;
          caption: string | null;
          media_type: SocialPostMediaType | null;
          thumbnail_url: string | null;
          /** Lo descriptivo del proveedor sin columna propia (00551). Nunca métricas. */
          provider_details: Json | null;
          last_synced_at: string | null;
          sync_error: string | null;
          engagement_d7: number | null;
          interactions_d7: number | null;
          reach_d7: number | null;
          views_d7: number | null;
          d7_computed_at: string | null;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          /** Responsable de una publicación sin pieza (00230). */
          assigned_to?: string | null;
          id?: string;
          workspace_id: string;
          content_post_id?: string | null;
          social_account_id?: string | null;
          platform: SocialPlatform;
          publisher?: string | null;
          publisher_ref?: string | null;
          publish_progress?: Json | null;
          origin?: "system" | "external" | "manual";
          status?: SocialPostStatus | null;
          scheduled_at?: string | null;
          attempts?: number;
          external_post_id?: string | null;
          url?: string | null;
          published_at?: string | null;
          caption?: string | null;
          media_type?: SocialPostMediaType | null;
          thumbnail_url?: string | null;
          provider_details?: Json | null;
          created_at?: string;
        };
        Update: {
          /** Responsable de una publicación sin pieza (00230). */
          assigned_to?: string | null;
          content_post_id?: string | null;
          social_account_id?: string | null;
          publisher?: string | null;
          publisher_ref?: string | null;
          publish_progress?: Json | null;
          origin?: "system" | "external" | "manual";
          status?: SocialPostStatus | null;
          scheduled_at?: string | null;
          attempts?: number;
          last_error?: string | null;
          last_error_kind?: "temporary" | "permanent" | null;
          requested_visibility?: string | null;
          actual_visibility?: string | null;
          warning?: string | null;
          external_post_id?: string | null;
          url?: string | null;
          published_at?: string | null;
          caption?: string | null;
          media_type?: SocialPostMediaType | null;
          thumbnail_url?: string | null;
          provider_details?: Json | null;
          last_synced_at?: string | null;
          sync_error?: string | null;
          engagement_d7?: number | null;
          interactions_d7?: number | null;
          reach_d7?: number | null;
          views_d7?: number | null;
          d7_computed_at?: string | null;
          deleted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };

      // ── Metricas, comentarios y anuncios (00086, bloque 5) ────────────────
      //
      // Las cuatro las escribe solo el servidor. `Insert` y `Update` existen
      // igual porque las escribe el service role, que usa el mismo cliente
      // tipado.

      social_post_metrics_daily: {
        Row: {
          id: string;
          workspace_id: string;
          social_post_id: string;
          /** En la zona del workspace, no en UTC. */
          date: string;
          views: number | null;
          impressions: number | null;
          reach: number | null;
          likes: number | null;
          comments: number | null;
          shares: number | null;
          saves: number | null;
          watch_time_seconds: number | null;
          avg_view_duration_seconds: number | null;
          engagement_rate: number | null;
          /** Lo propio de cada red: reach_followers, reach_non_followers... */
          extra: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          social_post_id: string;
          date: string;
          views?: number | null;
          impressions?: number | null;
          reach?: number | null;
          likes?: number | null;
          comments?: number | null;
          shares?: number | null;
          saves?: number | null;
          watch_time_seconds?: number | null;
          avg_view_duration_seconds?: number | null;
          engagement_rate?: number | null;
          extra?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          views?: number | null;
          impressions?: number | null;
          reach?: number | null;
          likes?: number | null;
          comments?: number | null;
          shares?: number | null;
          saves?: number | null;
          watch_time_seconds?: number | null;
          avg_view_duration_seconds?: number | null;
          engagement_rate?: number | null;
          extra?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };

      social_account_metrics_daily: {
        Row: {
          id: string;
          workspace_id: string;
          social_account_id: string;
          date: string;
          followers: number | null;
          followers_gained: number | null;
          followers_lost: number | null;
          impressions: number | null;
          reach: number | null;
          profile_views: number | null;
          extra: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          social_account_id: string;
          date: string;
          followers?: number | null;
          followers_gained?: number | null;
          followers_lost?: number | null;
          impressions?: number | null;
          reach?: number | null;
          profile_views?: number | null;
          extra?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          followers?: number | null;
          followers_gained?: number | null;
          followers_lost?: number | null;
          impressions?: number | null;
          reach?: number | null;
          profile_views?: number | null;
          extra?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };

      social_post_comments: {
        Row: {
          id: string;
          workspace_id: string;
          /** Nullable: puede llegar antes que su publicacion. */
          social_post_id: string | null;
          platform: SocialPlatform;
          external_comment_id: string;
          parent_external_comment_id: string | null;
          author_external_id: string | null;
          author_username: string | null;
          author_name: string | null;
          author_avatar_url: string | null;
          /** Un comentario nuestro. Se guarda; nunca dispara automatizaciones. */
          is_own: boolean;
          text: string | null;
          commented_at: string | null;
          like_count: number | null;
          hidden: boolean;
          contact_id: string | null;
          /** El id del post en la red: con esto un comentario huerfano se adopta despues (00113). */
          external_post_id: string | null;
          source: CommentSource;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          social_post_id?: string | null;
          platform: SocialPlatform;
          external_comment_id: string;
          parent_external_comment_id?: string | null;
          author_external_id?: string | null;
          author_username?: string | null;
          author_name?: string | null;
          author_avatar_url?: string | null;
          is_own?: boolean;
          text?: string | null;
          commented_at?: string | null;
          like_count?: number | null;
          hidden?: boolean;
          contact_id?: string | null;
          external_post_id?: string | null;
          source?: CommentSource;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          social_post_id?: string | null;
          external_post_id?: string | null;
          text?: string | null;
          like_count?: number | null;
          hidden?: boolean;
          contact_id?: string | null;
          deleted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };

      meta_ads_insights_daily: {
        Row: {
          id: string;
          workspace_id: string;
          ad_account_id: string;
          level: AdsLevel;
          object_id: string;
          object_name: string | null;
          parent_name: string | null;
          campaign_id: string | null;
          adset_id: string | null;
          date: string;
          spend: number | null;
          impressions: number | null;
          reach: number | null;
          clicks: number | null;
          outbound_clicks: number | null;
          link_clicks: number | null;
          ctr: number | null;
          cpc: number | null;
          cpm: number | null;
          leads: number | null;
          purchases: number | null;
          purchase_value: number | null;
          video_p25: number | null;
          video_p50: number | null;
          video_p75: number | null;
          video_p95: number | null;
          video_p100: number | null;
          thruplays: number | null;
          video_avg_time_seconds: number | null;
          quality_ranking: string | null;
          engagement_ranking: string | null;
          conversion_ranking: string | null;
          status: string | null;
          effective_status: string | null;
          /** Las acciones crudas de Meta: sus nombres cambian por objetivo. */
          actions: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          ad_account_id: string;
          level: AdsLevel;
          object_id: string;
          object_name?: string | null;
          parent_name?: string | null;
          campaign_id?: string | null;
          adset_id?: string | null;
          date: string;
          spend?: number | null;
          impressions?: number | null;
          reach?: number | null;
          clicks?: number | null;
          outbound_clicks?: number | null;
          link_clicks?: number | null;
          ctr?: number | null;
          cpc?: number | null;
          cpm?: number | null;
          leads?: number | null;
          purchases?: number | null;
          purchase_value?: number | null;
          video_p25?: number | null;
          video_p50?: number | null;
          video_p75?: number | null;
          video_p95?: number | null;
          video_p100?: number | null;
          thruplays?: number | null;
          video_avg_time_seconds?: number | null;
          quality_ranking?: string | null;
          engagement_ranking?: string | null;
          conversion_ranking?: string | null;
          status?: string | null;
          effective_status?: string | null;
          actions?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          object_name?: string | null;
          parent_name?: string | null;
          spend?: number | null;
          impressions?: number | null;
          reach?: number | null;
          clicks?: number | null;
          outbound_clicks?: number | null;
          link_clicks?: number | null;
          ctr?: number | null;
          cpc?: number | null;
          cpm?: number | null;
          leads?: number | null;
          purchases?: number | null;
          purchase_value?: number | null;
          video_p25?: number | null;
          video_p50?: number | null;
          video_p75?: number | null;
          video_p95?: number | null;
          video_p100?: number | null;
          thruplays?: number | null;
          video_avg_time_seconds?: number | null;
          quality_ranking?: string | null;
          engagement_ranking?: string | null;
          conversion_ranking?: string | null;
          status?: string | null;
          effective_status?: string | null;
          actions?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };

      /** Reglas de vinculo con Meta (00318): «estos UTMs = este anuncio» o «no es un anuncio». Escribe solo el servidor. */
      meta_match_rules: {
        Row: {
          id: string;
          workspace_id: string;
          campaign_key: string;
          content_key: string;
          term_key: string;
          utm_campaign: string | null;
          utm_content: string | null;
          utm_term: string | null;
          action: "link" | "ignore";
          ad_id: string | null;
          adset_id: string | null;
          campaign_id: string | null;
          origin: "manual" | "confirmed" | "ai";
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };

      meta_campaigns: {
        Row: {
          id: string;
          workspace_id: string;
          ad_account_id: string;
          campaign_id: string;
          name: string | null;
          name_key: string | null;
          status: string | null;
          effective_status: string | null;
          objective: string | null;
          buying_type: string | null;
          daily_budget: number | null;
          lifetime_budget: number | null;
          start_time: string | null;
          stop_time: string | null;
          created_time: string | null;
          raw: Json;
          synced_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          ad_account_id: string;
          campaign_id: string;
          name?: string | null;
          name_key?: string | null;
          status?: string | null;
          effective_status?: string | null;
          objective?: string | null;
          buying_type?: string | null;
          daily_budget?: number | null;
          lifetime_budget?: number | null;
          start_time?: string | null;
          stop_time?: string | null;
          created_time?: string | null;
          raw?: Json;
          synced_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };

      meta_adsets: {
        Row: {
          id: string;
          workspace_id: string;
          ad_account_id: string;
          campaign_id: string | null;
          adset_id: string;
          name: string | null;
          name_key: string | null;
          status: string | null;
          effective_status: string | null;
          optimization_goal: string | null;
          billing_event: string | null;
          daily_budget: number | null;
          lifetime_budget: number | null;
          start_time: string | null;
          stop_time: string | null;
          created_time: string | null;
          raw: Json;
          synced_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          ad_account_id: string;
          campaign_id?: string | null;
          adset_id: string;
          name?: string | null;
          name_key?: string | null;
          status?: string | null;
          effective_status?: string | null;
          optimization_goal?: string | null;
          billing_event?: string | null;
          daily_budget?: number | null;
          lifetime_budget?: number | null;
          start_time?: string | null;
          stop_time?: string | null;
          created_time?: string | null;
          raw?: Json;
          synced_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };

      meta_ads: {
        Row: {
          id: string;
          workspace_id: string;
          ad_account_id: string;
          campaign_id: string | null;
          adset_id: string | null;
          ad_id: string;
          name: string | null;
          name_key: string | null;
          status: string | null;
          effective_status: string | null;
          created_time: string | null;
          creative_id: string | null;
          creative: Json;
          thumbnail_source_url: string | null;
          thumbnail_path: string | null;
          thumbnail_attempts: number;
          instagram_media_id: string | null;
          object_story_id: string | null;
          social_post_id: string | null;
          content_post_id: string | null;
          content_link_manual: boolean;
          video_id: string | null;
          transcript: string | null;
          transcript_status: string;
          transcript_source: string | null;
          transcript_updated_at: string | null;
          transcript_updated_by: string | null;
          raw: Json;
          synced_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          ad_account_id: string;
          campaign_id?: string | null;
          adset_id?: string | null;
          ad_id: string;
          name?: string | null;
          name_key?: string | null;
          status?: string | null;
          effective_status?: string | null;
          created_time?: string | null;
          creative_id?: string | null;
          creative?: Json;
          thumbnail_source_url?: string | null;
          thumbnail_path?: string | null;
          thumbnail_attempts?: number;
          instagram_media_id?: string | null;
          object_story_id?: string | null;
          social_post_id?: string | null;
          content_post_id?: string | null;
          content_link_manual?: boolean;
          video_id?: string | null;
          transcript?: string | null;
          transcript_status?: string;
          transcript_source?: string | null;
          transcript_updated_at?: string | null;
          transcript_updated_by?: string | null;
          raw?: Json;
          synced_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };

      provider_media: {
        Row: {
          id: string;
          workspace_id: string;
          publisher: string;
          storage_path: string;
          size_bytes: number | null;
          provider_url: string;
          uploaded_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          publisher: string;
          storage_path: string;
          size_bytes?: number | null;
          provider_url: string;
          uploaded_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          publisher?: string;
          storage_path?: string;
          size_bytes?: number | null;
          provider_url?: string;
          uploaded_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      /**
       * Los toques de atribucion de un contacto (migracion 00114). Cada
       * interaccion atribuible: un primer DM, un comentario, una reserva. La
       * escribe SOLO el servidor (`record_contact_touch`); el cliente solo lee.
       */
      contact_touches: {
        Row: {
          /** El canal del toque (00230; lo calcula un trigger). */
          channel: "organic" | "paid" | "referral" | "direct" | null;
          id: string;
          workspace_id: string;
          contact_id: string;
          occurred_at: string;
          source: string;
          medium: string | null;
          campaign: string | null;
          /** El "content" de la taxonomia: la pieza, en palabras. */
          content_label: string | null;
          term: string | null;
          /** El medio no es de la lista cerrada: se guardo crudo. */
          medium_raw: boolean;
          social_post_id: string | null;
          content_post_id: string | null;
          ad_id: string | null;
          adset_id: string | null;
          campaign_id: string | null;
          fbclid: string | null;
          gclid: string | null;
          ttclid: string | null;
          li_fat_id: string | null;
          ctwa_clid: string | null;
          referrer_url: string | null;
          landing_page: string | null;
          /** La URL de entrada completa, con todos sus parametros menos los sensibles (00215). Puede traer datos de la persona: nunca se loguea. */
          entry_url: string | null;
          origin: "dm" | "comment" | "booking" | "form" | "manual" | "import" | "webhook" | "link_click" | "whatsapp_group";
          dedupe_key: string;
          raw: Json;
          /** El vinculo con el catalogo de Meta (00192). */
          meta_campaign_id: string | null;
          meta_adset_id: string | null;
          meta_ad_id: string | null;
          meta_match_status: "none" | "matched" | "unmatched" | "manual" | "ignored";
          meta_match_method: string | null;
          meta_match_reason: string | null;
          meta_matched_at: string | null;
          meta_match_by: string | null;
          created_at: string;
          updated_at: string;
        };
        // El servidor escribe por la funcion de la base, no por la API de tablas.
        Insert: never;
        Update: never;
        Relationships: [];
      };
      social_accounts: {
        Row: {
          id: string;
          workspace_id: string;
          platform: SocialPlatform;
          handle: string | null;
          username: string | null;
          display_name: string | null;
          avatar_url: string | null;
          bio: string | null;
          profile_url: string | null;
          website: string | null;
          external_id: string | null;
          /** El canal de la bandeja, cuando la misma cuenta ademas conversa. */
          channel_id: string | null;
          default_publisher: string | null;
          /** Validado con Zod (lib/social/accounts-schema.ts) al escribir. */
          publishers: Json;
          is_active: boolean;
          profile_synced_at: string | null;
          /** El error de la ultima lectura de perfil; null si salio bien (00113). */
          profile_sync_error: string | null;
          /** Avance de la importación única del historial (00551, lib/metrics/history-import.ts). */
          history_import: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          platform: SocialPlatform;
          handle?: string | null;
          username?: string | null;
          display_name?: string | null;
          avatar_url?: string | null;
          bio?: string | null;
          profile_url?: string | null;
          website?: string | null;
          external_id?: string | null;
          channel_id?: string | null;
          default_publisher?: string | null;
          publishers?: Json;
          is_active?: boolean;
          profile_synced_at?: string | null;
          profile_sync_error?: string | null;
          history_import?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          handle?: string | null;
          username?: string | null;
          display_name?: string | null;
          avatar_url?: string | null;
          bio?: string | null;
          profile_url?: string | null;
          website?: string | null;
          external_id?: string | null;
          channel_id?: string | null;
          default_publisher?: string | null;
          publishers?: Json;
          is_active?: boolean;
          profile_synced_at?: string | null;
          profile_sync_error?: string | null;
          history_import?: Json | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      scheduling_profiles: {
        Row: {
          id: string;
          workspace_id: string;
          user_id: string;
          /** Va en los links: /calendario/<username>/<evento>. */
          username: string;
          display_name: string;
          avatar_url: string | null;
          timezone: string;
          time_format: TimeFormat;
          welcome_message: string | null;
          default_schedule_id: string | null;
          default_destination_calendar_id: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          user_id: string;
          username: string;
          display_name: string;
          avatar_url?: string | null;
          timezone: string;
          time_format?: TimeFormat;
          welcome_message?: string | null;
          default_schedule_id?: string | null;
          default_destination_calendar_id?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          username?: string;
          display_name?: string;
          avatar_url?: string | null;
          timezone?: string;
          time_format?: TimeFormat;
          welcome_message?: string | null;
          default_schedule_id?: string | null;
          default_destination_calendar_id?: string | null;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      calendars: {
        Row: {
          id: string;
          workspace_id: string;
          connection_id: string;
          user_id: string;
          external_calendar_id: string;
          name: string;
          color: string | null;
          access_role: CalendarAccessRole;
          is_primary: boolean;
          /** Se leen sus horarios ocupados al calcular disponibilidad. */
          check_conflicts: boolean;
          /** false = ya no viene en la cuenta (o la cuenta se desconecto). */
          is_active: boolean;
          push_channel_id: string | null;
          push_channel_expires_at: string | null;
          sync_token: string | null;
          /** 00510: «Mostrar en Agenda». */
          show_in_agenda: boolean;
          /** 00510: última lectura de la copia de eventos; null = falta la primera (60 días atrás). */
          events_synced_at: string | null;
          /** 00510: candado de la lectura. */
          events_sync_lock_until: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          connection_id: string;
          user_id: string;
          external_calendar_id: string;
          name: string;
          color?: string | null;
          access_role: CalendarAccessRole;
          is_primary?: boolean;
          check_conflicts?: boolean;
          is_active?: boolean;
          push_channel_id?: string | null;
          push_channel_expires_at?: string | null;
          sync_token?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          color?: string | null;
          access_role?: CalendarAccessRole;
          is_primary?: boolean;
          check_conflicts?: boolean;
          is_active?: boolean;
          push_channel_id?: string | null;
          push_channel_expires_at?: string | null;
          sync_token?: string | null;
          show_in_agenda?: boolean;
          events_synced_at?: string | null;
          events_sync_lock_until?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      /** 00510: copia de los eventos de Google Calendar que se ven en la Agenda. Escribe solo el servidor. */
      google_calendar_events: {
        Row: {
          id: string;
          workspace_id: string;
          user_id: string;
          connection_id: string;
          calendar_id: string;
          external_event_id: string;
          recurring_event_id: string | null;
          ical_uid: string | null;
          etag: string | null;
          status: "confirmed" | "tentative" | "cancelled";
          summary: string | null;
          description: string | null;
          location: string | null;
          html_link: string | null;
          meet_url: string | null;
          organizer_email: string | null;
          organizer_self: boolean;
          attendees: Json;
          self_response_status: string | null;
          guests_can_modify: boolean;
          start_at: string;
          end_at: string;
          all_day: boolean;
          start_date: string | null;
          end_date: string | null;
          time_zone: string | null;
          transparency: "opaque" | "transparent";
          google_event_type: string;
          booking_id: string | null;
          importing_until: string | null;
          google_updated_at: string | null;
          synced_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          user_id: string;
          connection_id: string;
          calendar_id: string;
          external_event_id: string;
          recurring_event_id?: string | null;
          ical_uid?: string | null;
          etag?: string | null;
          status?: "confirmed" | "tentative" | "cancelled";
          summary?: string | null;
          description?: string | null;
          location?: string | null;
          html_link?: string | null;
          meet_url?: string | null;
          organizer_email?: string | null;
          organizer_self?: boolean;
          attendees?: Json;
          self_response_status?: string | null;
          guests_can_modify?: boolean;
          start_at: string;
          end_at: string;
          all_day?: boolean;
          start_date?: string | null;
          end_date?: string | null;
          time_zone?: string | null;
          transparency?: "opaque" | "transparent";
          google_event_type?: string;
          booking_id?: string | null;
          importing_until?: string | null;
          google_updated_at?: string | null;
          synced_at?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["google_calendar_events"]["Insert"]>;
        Relationships: [];
      };
      availability_schedules: {
        Row: {
          id: string;
          workspace_id: string;
          user_id: string;
          name: string;
          timezone: string;
          is_default: boolean;
          weekly_hours: Json;
          date_overrides: Json;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          user_id: string;
          name: string;
          timezone: string;
          is_default?: boolean;
          weekly_hours?: Json;
          date_overrides?: Json;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          timezone?: string;
          is_default?: boolean;
          weekly_hours?: Json;
          date_overrides?: Json;
          deleted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      out_of_office: {
        Row: {
          id: string;
          workspace_id: string;
          user_id: string;
          starts_at: string;
          ends_at: string;
          all_day: boolean;
          reason: OutOfOfficeReason;
          note: string | null;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          user_id: string;
          starts_at: string;
          ends_at: string;
          all_day?: boolean;
          reason?: OutOfOfficeReason;
          note?: string | null;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          starts_at?: string;
          ends_at?: string;
          all_day?: boolean;
          reason?: OutOfOfficeReason;
          note?: string | null;
          deleted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      booking_categories: {
        Row: {
          id: string;
          workspace_id: string;
          /** null = area; con valor = tipo dentro de esa area. */
          parent_id: string | null;
          name: string;
          color: string | null;
          position: number;
          is_system: boolean;
          archived_at: string | null;
          /** Clave estable de lo que el codigo reconoce (00300). */
          system_key: string | null;
          /** Cuando se usa este tipo: lo lee la IA (00300). */
          description: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          system_key?: string | null;
          description?: string | null;
          parent_id?: string | null;
          name: string;
          color?: string | null;
          position?: number;
          is_system?: boolean;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          color?: string | null;
          position?: number;
          archived_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      event_types: {
        Row: {
          id: string;
          workspace_id: string;
          category_id: string;
          /** Vacío solo en los eventos rotatorios del negocio (00557). */
          owner_user_id: string | null;
          /** Eventos rotatorios (00557): reglas y participantes. */
          round_robin: Json | null;
          title: string;
          slug: string;
          description_md: string | null;
          duration_minutes: number;
          color: string | null;
          location_type: LocationType;
          location_text: string | null;
          hide_location_until_booked: boolean;
          is_internal: boolean;
          status: EventTypeStatus;
          scheduling_type: SchedulingType;
          schedule_id: string | null;
          destination_calendar_id: string | null;
          conflict_calendar_ids: string[];
          before_buffer_minutes: number;
          after_buffer_minutes: number;
          minimum_notice_minutes: number;
          slot_interval_minutes: number | null;
          max_per_day: number | null;
          max_per_week: number | null;
          period_type: PeriodType;
          period_days: number | null;
          period_start_date: string | null;
          period_end_date: string | null;
          contact_assignment: ContactAssignmentMode;
          success_redirect_url: string | null;
          redirect_with_params: boolean;
          change_min_notice_minutes: number | null;
          booking_fields: Json;
          unavailable_messages: Json | null;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          category_id: string;
          owner_user_id?: string | null;
          /** Eventos rotatorios (00557): reglas y participantes. Solo cambia por set_round_robin_*. */
          round_robin?: Json | null;
          title: string;
          slug: string;
          description_md?: string | null;
          duration_minutes?: number;
          color?: string | null;
          location_type?: LocationType;
          location_text?: string | null;
          hide_location_until_booked?: boolean;
          is_internal?: boolean;
          status?: EventTypeStatus;
          scheduling_type?: SchedulingType;
          schedule_id?: string | null;
          destination_calendar_id?: string | null;
          conflict_calendar_ids?: string[];
          before_buffer_minutes?: number;
          after_buffer_minutes?: number;
          minimum_notice_minutes?: number;
          slot_interval_minutes?: number | null;
          max_per_day?: number | null;
          max_per_week?: number | null;
          period_type?: PeriodType;
          period_days?: number | null;
          period_start_date?: string | null;
          period_end_date?: string | null;
          contact_assignment?: ContactAssignmentMode;
          success_redirect_url?: string | null;
          redirect_with_params?: boolean;
          change_min_notice_minutes?: number | null;
          booking_fields?: Json;
          unavailable_messages?: Json | null;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          category_id?: string;
          title?: string;
          slug?: string;
          description_md?: string | null;
          duration_minutes?: number;
          color?: string | null;
          location_type?: LocationType;
          location_text?: string | null;
          hide_location_until_booked?: boolean;
          is_internal?: boolean;
          status?: EventTypeStatus;
          schedule_id?: string | null;
          destination_calendar_id?: string | null;
          conflict_calendar_ids?: string[];
          before_buffer_minutes?: number;
          after_buffer_minutes?: number;
          minimum_notice_minutes?: number;
          slot_interval_minutes?: number | null;
          max_per_day?: number | null;
          max_per_week?: number | null;
          period_type?: PeriodType;
          period_days?: number | null;
          period_start_date?: string | null;
          period_end_date?: string | null;
          contact_assignment?: ContactAssignmentMode;
          success_redirect_url?: string | null;
          redirect_with_params?: boolean;
          booking_fields?: Json;
          unavailable_messages?: Json | null;
          deleted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      bookings: {
        Row: {
          id: string;
          workspace_id: string;
          /** Token publico de 22 caracteres. Nunca se le entrega al agente. */
          uid: string;
          event_type_id: string;
          category_id: string | null;
          category_snapshot: Json | null;
          metadata: Json;
          host_user_id: string;
          contact_id: string;
          title: string;
          start_at: string;
          end_at: string;
          status: BookingStatusKey;
          /** Calculada por la base desde `status`. */
          status_group: BookingStatusGroup;
          status_changed_at: string | null;
          status_changed_by: string | null;
          booker_name: string | null;
          booker_email: string | null;
          booker_phone: string | null;
          booker_timezone: string | null;
          host_timezone: string | null;
          location_type: LocationType | null;
          location_text: string | null;
          meet_url: string | null;
          responses: Json;
          origin: BookingOrigin;
          utm: Json;
          referrer_url: string | null;
          created_by: string | null;
          reschedule_count: number;
          cancelled_at: string | null;
          cancelled_by_type: CancelledByType | null;
          cancelled_by_user_id: string | null;
          cancellation_reason: string | null;
          internal_notes: string | null;
          google_sync_status: GoogleSyncStatus;
          google_sync_error: string | null;
          google_connection_id: string | null;
          google_calendar_id: string | null;
          google_event_id: string | null;
          ical_uid: string | null;
          google_event_deleted_at: string | null;
          is_do_not_contact_at_booking: boolean;
          /** 00540: la respuesta de formulario de la que viene (link con `rid`). La escribe el servidor después de crear. */
          form_submission_id?: string | null;
          /** Agenda v2 (00130): el horario dejó de contar como ocupado. null = nunca se liberó. */
          slot_released_at: string | null;
          slot_released_by: string | null;
          /** Agenda v2 (00130, reasignar): a nombre de quién está sincronizado el evento hoy. */
          google_host_connection_id: string | null;
          google_host_calendar_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          uid: string;
          event_type_id: string;
          category_id?: string | null;
          category_snapshot?: Json | null;
          metadata?: Json;
          host_user_id: string;
          contact_id: string;
          title: string;
          start_at: string;
          end_at: string;
          status?: BookingStatusKey;
          booker_name?: string | null;
          booker_email?: string | null;
          booker_phone?: string | null;
          booker_timezone?: string | null;
          host_timezone?: string | null;
          location_type?: LocationType | null;
          location_text?: string | null;
          meet_url?: string | null;
          responses?: Json;
          origin?: BookingOrigin;
          utm?: Json;
          referrer_url?: string | null;
          created_by?: string | null;
          is_do_not_contact_at_booking?: boolean;
          google_sync_status?: GoogleSyncStatus;
        };
        Update: {
          title?: string;
          start_at?: string;
          end_at?: string;
          status?: BookingStatusKey;
          status_changed_at?: string | null;
          status_changed_by?: string | null;
          category_id?: string | null;
          category_snapshot?: Json | null;
          location_type?: LocationType | null;
          location_text?: string | null;
          meet_url?: string | null;
          reschedule_count?: number;
          cancelled_at?: string | null;
          cancelled_by_type?: CancelledByType | null;
          cancelled_by_user_id?: string | null;
          cancellation_reason?: string | null;
          internal_notes?: string | null;
          google_sync_status?: GoogleSyncStatus;
          google_sync_error?: string | null;
          google_connection_id?: string | null;
          google_calendar_id?: string | null;
          google_event_id?: string | null;
          ical_uid?: string | null;
          google_event_deleted_at?: string | null;
          metadata?: Json;
          updated_at?: string;
          slot_released_at?: string | null;
          slot_released_by?: string | null;
          host_user_id?: string;
          host_timezone?: string | null;
          google_host_connection_id?: string | null;
          google_host_calendar_id?: string | null;
        };
        Relationships: [];
      };
      rate_limits: {
        Row: { id: string; key: string; window_start: string; count: number; created_at: string };
        Insert: { id?: string; key: string; window_start: string; count?: number };
        Update: { count?: number };
        Relationships: [];
      };
      /** Reserva de «un paso no manda dos veces al mismo numero en la misma sesion» (00222). Solo la escribe el servidor. */
      /** Links anteriores de un evento que cambio de anfitrion (00290). Solo service_role. */
      event_type_moved_links: {
        Row: { username: string; slug: string; workspace_id: string; event_type_id: string; created_at: string };
        Insert: { username: string; slug: string; workspace_id: string; event_type_id: string; created_at?: string };
        Update: Record<string, never>;
        Relationships: [];
      };
      flow_send_claims: {
        Row: { id: string; workspace_id: string; session_id: string; node_id: string; target: string; created_at: string };
        Insert: { id?: string; workspace_id: string; session_id: string; node_id: string; target: string };
        Update: Record<string, never>;
        Relationships: [];
      };

      // @plantilla-desde(finanzas)
      /** Proveedores (Finanzas, 00225). Un proveedor con `user_id` es una persona del equipo. Se escribe con `as never`. */
      vendors: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          country: string | null;
          email: string | null;
          payment_details: string | null;
          terms: string | null;
          notes: string | null;
          user_id: string | null;
          archived_at: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };

      /** Plantillas de gastos que se repiten (Finanzas, 00225). */
      recurring_expenses: {
        Row: {
          id: string;
          workspace_id: string;
          concept: string;
          vendor_id: string | null;
          category_key: string;
          amount_type: "fixed" | "variable";
          amount: number | null;
          currency: "USD";
          charge_mode: "automatic" | "manual";
          frequency: "weekly" | "biweekly" | "monthly" | "yearly";
          weekly_day: number | null;
          weekly_interval: number | null;
          monthly_day: number | null;
          yearly_month: number | null;
          yearly_day: number | null;
          start_date: string;
          end_date: string | null;
          lead_days: number;
          is_active: boolean;
          paused_at: string | null;
          generation_anchor: string;
          responsible_id: string | null;
          notes: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };

      /** Gastos (Finanzas, 00225). Nada se borra: se anula. La plata es USD. */
      expenses: {
        Row: {
          id: string;
          workspace_id: string;
          concept: string;
          vendor_id: string | null;
          category_key: string;
          amount: number;
          currency: "USD";
          status: "por_revisar" | "programado" | "vencido" | "pagado" | "anulado";
          scheduled_date: string;
          paid_date: string | null;
          paid_by: string | null;
          origin: "manual" | "recurring" | "processor_fee" | "meta_ads" | "adjustment" | "commission_payout";
          recurring_expense_id: string | null;
          auto_key: string | null;
          source_ref: Json | null;
          auto_drift_amount: number | null;
          auto_drift_detected_at: string | null;
          auto_drift_resolved_at: string | null;
          adjusts_expense_id: string | null;
          receipt_path: string | null;
          receipt_name: string | null;
          responsible_id: string | null;
          notes: string | null;
          void_reason: string | null;
          void_kind: "manual" | "auto_zero" | null;
          voided_at: string | null;
          voided_by: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      // @plantilla-hasta(finanzas)
      // @plantilla-desde(comisiones)
      commission_rules: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          role: string;
          position: number;
          conditions: Json;
          calc_type: "percent" | "fixed";
          rate: number | null;
          fixed_amount: number | null;
          base: "gross" | "net_of_fees";
          beneficiary_user_id: string | null;
          hold_days: number;
          valid_from: string | null;
          valid_until: string | null;
          is_active: boolean;
          archived_at: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      commissions: {
        Row: {
          id: string;
          workspace_id: string;
          kind: "earned" | "adjustment";
          role: string | null;
          user_id: string | null;
          payment_id: string | null;
          sale_id: string | null;
          rule_id: string | null;
          rule_snapshot: Json | null;
          base_amount: number | null;
          amount: number;
          currency: "USD";
          attribution_touch_id: string | null;
          attribution_snapshot: Json | null;
          paid_on: string | null;
          available_on: string;
          expense_id: string | null;
          voided_at: string | null;
          voided_by: string | null;
          void_reason: string | null;
          notes: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      // @plantilla-hasta(comisiones)
    };
    Views: {
      ai_outcomes: {
        Row: {
          source: "draft" | "proposal";
          id: string;
          workspace_id: string;
          agent_id: string | null;
          channel_id: string | null;
          kind: string;
          tool_key: string;
          outcome: "approved" | "approved_edited" | "rejected";
          proposed_text: string | null;
          final_text: string | null;
          reject_reason: string | null;
          reject_note: string | null;
          decided_by: string | null;
          decided_at: string;
        };
        Relationships: [];
      };
    };
    Functions: {
      /** Vistas de tablas (00360): crea o edita una vista. Compartir es de Owner/Admin. */
      /** Comentarios (00364): escribir, editar y borrar lo propio; la lista del `@`. Miran la visibilidad con la sesión. */
      post_comment: { Args: { p_entity_type: string; p_entity_id: string; p_body: string; p_mentions?: string[] }; Returns: string };
      edit_comment: { Args: { p_id: string; p_body: string; p_mentions?: string[] }; Returns: undefined };
      delete_comment: { Args: { p_id: string }; Returns: undefined };
      comment_mention_candidates: { Args: { p_entity_type: string; p_entity_id: string }; Returns: Array<{ user_id: string }> };
      can_see_comment_entity: { Args: { p_entity_type: string; p_entity_id: string }; Returns: boolean };
      /** Propuestas de una reunión (00366): reclamar una (pending|failed -> executing) y cambiar una. Solo service_role. */
      call_proposal_claim: { Args: { p_call_id: string; p_proposal_id: string }; Returns: boolean };
      call_proposal_patch: { Args: { p_call_id: string; p_proposal_id: string; p_patch: Json }; Returns: Json };
      save_table_view: {
        Args: { p_id: string | null; p_workspace: string; p_table_key: string; p_name: string; p_config: Json; p_visibility?: string; p_member_ids?: string[] | null };
        Returns: string;
      };
      /** Vistas de tablas (00360): borra una vista (la dueña, o Owner/Admin si no es privada). */
      delete_table_view: { Args: { p_id: string }; Returns: undefined };
      /** Vistas de tablas (00360): deja una vista como predeterminada de la persona o, siendo Owner/Admin, de otras. */
      set_table_view_default: { Args: { p_workspace: string; p_table_key: string; p_view: string | null; p_user_ids?: string[] | null }; Returns: undefined };
      /** El grafico diario de un numero de WhatsApp (00348; `broadcast` desde la 00349). Solo service_role. */
      whatsapp_channel_daily_messages: {
        Args: { p_workspace_id: string; p_channel_id: string; p_since: string; p_time_zone: string };
        Returns: Array<{ day: string; received: number; automation: number; broadcast: number; agent: number; approved: number; human: number; external: number }>;
      };
      // @plantilla-desde(disenador)
      /** Diseñador IA (00320): lo único que ve el link público /d/<código>. anon la puede ejecutar. */
      design_public_get: { Args: { p_code: string }; Returns: Json };
      /** Diseñador IA (00320): gemela de estructura del documento (`lib/designer/doc/schema.ts`). */
      validate_design_doc: { Args: { p: Json }; Returns: boolean };
      /** Diseñador IA (00319): gemela de estructura de `workspaces.design_settings`. */
      validate_design_settings: { Args: { p: Json }; Returns: boolean };
      // @plantilla-hasta(disenador)
      // @plantilla-desde(comisiones)
      /** Comisiones (00231): los hechos de un pago que mira el motor. Solo service_role. */
      commission_facts: { Args: { p_payment_id: string }; Returns: Json };
      // @plantilla-hasta(comisiones)
      // @plantilla-desde(comisiones)
      /** Comisiones (00231): genera las comisiones de un pago cobrado (idempotente). Solo service_role. */
      generate_commissions_for_payment: { Args: { p_payment_id: string }; Returns: Json };
      // @plantilla-hasta(comisiones)
      // @plantilla-desde(comisiones)
      /** Comisiones (00231): revierte las comisiones libres de un pago que dejo de estar cobrado. Solo service_role. */
      revert_commissions_for_payment: { Args: { p_payment_id: string }; Returns: Json };
      // @plantilla-hasta(comisiones)
      // @plantilla-desde(comisiones)
      /** Comisiones (00231): convierte comisiones en gastos de liquidacion. Solo service_role. */
      create_commission_payout: {
        Args: { p_workspace: string; p_commission_ids: string[]; p_mode: string; p_scheduled_date: string; p_concepts: Json; p_notes: string | null; p_actor: string | null; p_today: string };
        Returns: Json;
      };
      // @plantilla-hasta(comisiones)
      // @plantilla-desde(comisiones)
      /** Comisiones (00231): el responsable de la pieza o publicacion que trajo una venta. Solo service_role. */
      commission_content_owner: { Args: { p_social_post_id: string | null; p_content_post_id: string | null; p_workspace: string }; Returns: string | null };
      // @plantilla-hasta(comisiones)
      // @plantilla-desde(finanzas)
      /** Finanzas (00228): pasa a `vencido` los programados con fecha anterior a hoy. Devuelve los ids. Solo service_role. */
      mark_expenses_overdue: {
        Args: { p_workspace_id: string; p_today: string };
        Returns: string[];
      };
      // @plantilla-hasta(finanzas)
      // @plantilla-desde(finanzas)
      /** Finanzas (00229): la decision pura sobre un gasto automatico (gemela de decideAutoExpenseAction). Solo service_role. */
      decide_auto_expense_action: {
        Args: { p_existing: Json | null; p_total_cents: number; p_ctx: Json };
        Returns: Json;
      };
      // @plantilla-hasta(finanzas)
      // @plantilla-desde(finanzas)
      /** Finanzas (00229): crea o recalcula un gasto automatico por su clave, con candado. Solo service_role. */
      upsert_auto_expense: {
        Args: {
          p_workspace: string; p_auto_key: string; p_origin: string; p_total_cents: number; p_concept: string; p_month: string;
          p_vendor_id: string | null; p_category_key: string; p_charge_mode: string; p_source_ref: Json | null; p_today: string;
        };
        Returns: Json;
      };
      // @plantilla-hasta(finanzas)
      // @plantilla-desde(ventas)
      /** Metodos de pago (00224): el elemento de `workspaces.payment_methods` por clave, o null. */
      workspace_payment_method: {
        Args: { p_workspace: string; p_key: string };
        Returns: Json | null;
      };
      // @plantilla-hasta(ventas)
      // @plantilla-desde(ventas)
      /** Busca un contacto por telefono primero y despues por email; NO crea (Formularios, 00156). Solo service_role. */
      find_contact_by_phone_or_email: {
        Args: { p_workspace_id: string; p_phone: string; p_email: string };
        Returns: Json;
      };
      // @plantilla-hasta(ventas)
      /** La regla unica "buscar o crear contacto" (00200). Siempre por lib/contacts/find-or-create.ts. Solo service_role. */
      find_or_create_contact: {
        Args: { p_workspace_id: string; p_identity: Json; p_defaults?: Json; p_mode?: string; p_allow_without_identity?: boolean };
        Returns: Json;
      };
      // @plantilla-desde(formularios)
      /** Busca un contacto por telefono, email o redes; devuelve tambien los conflictos; NO crea (00175). Solo service_role. */
      find_contact_for_form: {
        Args: { p_workspace_id: string; p_phone: string | null; p_email: string | null; p_social: Json };
        Returns: Json;
      };
      // @plantilla-hasta(formularios)
      // @plantilla-desde(webhooks)
      /** Guarda un envio de webhook con candado por (endpoint, id de envio o huella): dos entregas identicas simultaneas dan un `received` y un `ignored` (00216). Solo service_role. */
      receive_inbound_webhook: {
        Args: { p_row: Json; p_duplicate_window_seconds?: number };
        Returns: Json;
      };
      // @plantilla-hasta(webhooks)
      /** Completa con el anuncio de origen el toque de un mensaje de Instagram (00221). Nunca pisa un anuncio ni un vinculo manual. Solo service_role. */
      enrich_touch_ad_origin: {
        Args: { p_workspace_id: string; p_dedupe_key: string; p_ad_id: string; p_title?: string; p_post_id?: string };
        Returns: Json;
      };
      /** La tabla Meta vs CRM: lo que paso en el CRM por campaña, conjunto o anuncio (00195). SECURITY INVOKER: la RLS de quien mira decide que cuenta. */
      /** Las filas que forman cada numero de la tabla Meta vs CRM (00219). SECURITY INVOKER. */
      ads_crm_items: {
        Args: { p_level: string; p_metric: string; p_since: string; p_until: string; p_workspace_id: string; p_ad_account_id?: string | null; p_object_id?: string | null; p_object_ids?: string[] | null };
        Returns: Array<{ obj: string; contact_id: string | null; item_id: string | null; occurred_at: string | null; origin: string | null; detail_at: string | null; amount_cents: number | null }>;
      };
      /** La tabla Meta vs CRM v2: lo mismo que `ads_crm_metrics` mas una fila `is_total` con personas distintas y el primer pago (00219). SECURITY INVOKER. */
      flow_node_stats: {
        Args: { p_flow_id: string; p_from: string; p_to: string };
        Returns: Array<{ node_id: string; metric: string; key: string | null; value: number }>;
      };
      ads_crm_metrics_v2: {
        Args: { p_level: string; p_since: string; p_until: string; p_ad_account_id?: string | null; p_workspace_id?: string | null; p_object_ids?: string[] | null };
        Returns: Array<{
          object_id: string | null;
          is_total: boolean;
          leads_first: number | null;
          leads_total: number | null;
          leads_with_booking: number | null;
          bookings: number | null;
          bookings_attended: number | null;
          sales: number | null;
          revenue_cents: number | null;
          cash_cents: number | null;
          uf_cash_cents: number | null;
        }>;
      };
      /** El detalle de una celda de la tabla Meta vs CRM, de a 50 (00219). SECURITY INVOKER. */
      ads_crm_cell_detail: {
        Args: { p_level: string; p_metric: string; p_since: string; p_until: string; p_ad_account_id?: string | null; p_workspace_id?: string | null; p_object_id?: string | null; p_object_ids?: string[] | null; p_limit?: number; p_offset?: number };
        Returns: Array<{ item_id: string | null; contact_id: string | null; contact_name: string | null; occurred_at: string | null; origin: string | null; detail_at: string | null; amount_cents: number | null; total_count: number }>;
      };
      // @plantilla-desde(ventas)
      ads_crm_metrics: {
        Args: { p_level: string; p_since: string; p_until: string; p_ad_account_id?: string | null; p_workspace_id?: string | null };
        Returns: Array<{
          object_id: string;
          leads_first: number;
          leads_total: number;
          leads_with_booking: number;
          bookings: number;
          bookings_attended: number;
          sales: number;
          revenue_cents: number;
          cash_cents: number;
        }>;
      };
      // @plantilla-hasta(ventas)
      /** Resuelve los datos de un toque contra el catalogo de Meta (00192). Solo service_role. La gemela en TS es lib/attribution/meta-match.ts. */
      resolve_meta_match: {
        Args: {
          p_workspace_id: string;
          p_ad_id: string | null;
          p_adset_id: string | null;
          p_campaign_id: string | null;
          p_utm_campaign: string | null;
          p_utm_content: string | null;
          p_utm_term: string | null;
          p_fbclid: string | null;
        };
        Returns: Json;
      };
      /** Los ultimos N toques de cada reunion anteriores a su creacion, de cualquier canal (00358). Solo service_role. */
      booking_last_touches: {
        Args: { p_workspace_id: string; p_booking_ids: string[]; p_limit?: number };
        Returns: Array<{
          booking_id: string;
          touch_rank: number;
          touch_id: string;
          occurred_at: string;
          source: string;
          medium: string | null;
          campaign: string | null;
          content_label: string | null;
          term: string | null;
          origin: string;
          channel: string | null;
          social_post_id: string | null;
          content_post_id: string | null;
          ad_id: string | null;
          adset_id: string | null;
          campaign_id: string | null;
          meta_campaign_id: string | null;
          meta_adset_id: string | null;
          meta_ad_id: string | null;
          meta_match_status: string;
          entry_url: string | null;
        }>;
      };
      /** Vuelve a resolver los toques sin vincular de los ultimos dias; devuelve cuantos cambiaron (00192, 00194). Solo service_role. */
      rematch_meta_touches: {
        Args: { p_workspace_id: string; p_since: string };
        Returns: number;
      };
      /** Vincula, ignora o quita el vinculo de un toque con Meta, y recalcula la atribucion del contacto (00192, 00194). Solo service_role. */
      /** Crea (o reemplaza) una regla de vinculo y la aplica a los toques con esos UTMs (00318). Solo service_role. */
      create_meta_match_rule: {
        Args: {
          p_workspace_id: string;
          p_user_id: string;
          p_utm_campaign: string | null;
          p_utm_content: string | null;
          p_utm_term: string | null;
          p_action: string;
          p_ad_id?: string;
          p_adset_id?: string;
          p_campaign_id?: string;
          p_origin?: string;
        };
        Returns: Json;
      };
      /** Borra una regla y vuelve a resolver sus toques (00318). Solo service_role. */
      delete_meta_match_rule: {
        Args: { p_workspace_id: string; p_rule_id: string };
        Returns: Json;
      };
      set_touch_meta_match: {
        Args: {
          p_workspace_id: string;
          p_touch_id: string;
          p_action: string;
          p_user_id: string;
          p_ad_id?: string;
          p_adset_id?: string;
          p_campaign_id?: string;
        };
        Returns: Json;
      };
      // @plantilla-desde(ventas)
      /** Crea una venta con sus pagos, estado, eventos y auditoria en UNA transaccion (00162). Solo service_role. */
      create_sale: {
        Args: { p_payload: Json; p_actor_id: string };
        Returns: Json;
      };
      // @plantilla-hasta(ventas)
      // @plantilla-desde(ventas)
      /** Cancela una venta: anula programados y morosos, conserva lo cobrado (00162). Solo service_role. */
      cancel_sale: {
        Args: { p_sale_id: string; p_reason: string; p_actor_id: string };
        Returns: Json;
      };
      // @plantilla-hasta(ventas)
      // @plantilla-desde(ventas)
      /** Recalcula el estado de una venta y emite el evento si cambio (00162). Solo service_role. */
      refresh_sale_status: {
        Args: { p_sale_id: string; p_change_id?: string };
        Returns: string;
      };
      // @plantilla-hasta(ventas)
      /** Crea la agenda entera en una transaccion (00099, F26). */
      book_round_robin: {
        Args: {
          p_event_type_id: string;
          p_free: string[];
          p_reachable: string[];
          p_anchor: Json | null;
          p_manual_host: string | null;
          p_host_timezones: Json;
          p_booking: Json;
          p_now?: string;
        };
        Returns: Json;
      };
      set_round_robin_settings: {
        Args: { p_event_type_id: string; p_settings: Json };
        Returns: Json;
      };
      set_round_robin_participant: {
        Args: { p_event_type_id: string; p_user_id: string; p_action: string; p_patch?: Json; p_now?: string };
        Returns: Json;
      };
      round_robin_state_for: {
        Args: { p_event_type_id: string; p_now?: string };
        Returns: Json;
      };
      round_robin_settings_problems: {
        Args: { p: Json };
        Returns: string[];
      };
      create_booking: {
        Args: {
          p_workspace_id: string;
          p_event_type_id: string;
          p_host_user_id: string;
          p_start_at: string;
          p_end_at: string;
          p_title: string;
          p_name: string | null;
          p_email: string | null;
          p_phone: string | null;
          p_timezone: string | null;
          p_host_timezone: string | null;
          p_location_type: string | null;
          p_location_text: string | null;
          p_responses: Json;
          p_origin: string;
          p_utm: Json;
          p_referrer_url: string | null;
          p_uid: string;
          p_category_id: string | null;
          p_category_snapshot: Json | null;
          p_contact_assignment: string;
          p_created_by?: string | null;
          p_contact_id?: string | null;
          p_metadata?: Json;
          /** Agenda v2 (00129): la página donde se reservó, para el toque de atribución. */
          p_landing_page?: string | null;
        };
        Returns: Json;
      };
      bump_rate_limit: {
        Args: { p_key: string; p_window_start: string };
        Returns: number;
      };
      // @plantilla-desde(llamadas)
      /** Llamadas (00145): toma el candado de renovacion del refresh token de Fathom. Solo service_role. */
      claim_oauth_refresh: {
        Args: { p_connection_id: string; p_seconds: number };
        Returns: boolean;
      };
      // @plantilla-hasta(llamadas)
      // @plantilla-desde(llamadas)
      release_oauth_refresh: {
        Args: { p_connection_id: string };
        Returns: undefined;
      };
      // @plantilla-hasta(llamadas)
      // @plantilla-desde(tareas)
      /** Tareas (00197): completa una tarea y aplica el plan de fechas, todo o nada. Devuelve `{ok, ...}` o `{ok:false, error}`. */
      complete_task_with_shifts: {
        Args: { p_task_id: string; p_shifts: Json; p_expected: Json };
        Returns: Json;
      };
      // @plantilla-hasta(tareas)
      // @plantilla-desde(tareas)
      /** Tareas × CRM (00207): las dependientes (transitivas) de una tarea y los demas bloqueantes, para la regla de fechas. Titulo solo de las que se ven. */
      task_shift_context: {
        Args: { p_task_id: string };
        Returns: Json;
      };
      // @plantilla-hasta(tareas)
      /** La fusion de contactos (00207), en una transaccion. Solo service_role. */
      /** Calificacion (00329): la unica forma de cambiar el nivel de calificacion. Solo service_role. */
      set_contact_qualification: {
        Args: {
          p_workspace_id: string;
          p_contact_id: string;
          p_mode: "set" | "add" | "clear";
          p_value?: number | null;
          p_actor_user?: string | null;
          p_actor_agent?: string | null;
          p_source?: "person" | "agent" | "automation" | "import";
          p_flow_id?: string | null;
          p_reason?: string | null;
          p_respect_human?: boolean;
          p_only_raise?: boolean;
        };
        Returns: Json;
      };
      /** Pipeline (00245): la unica forma de cambiar el estado de setter o de vendedor. Solo service_role. */
      set_contact_status: {
        Args: {
          p_workspace_id: string;
          p_contact_id: string;
          p_role: "setter" | "closer";
          p_status: string | null;
          p_actor_user?: string | null;
          p_actor_agent?: string | null;
          p_reason?: string | null;
          p_respect_human?: boolean;
        };
        Returns: Json;
      };
      // @plantilla-desde(llamadas)
      /** Analizadores por área (00536): crea «Analizador de reuniones de Ventas» y «de Servicio» si faltan, apagados. Idempotente. Solo service_role. */
      ensure_area_analyzer_agents: {
        Args: { p_workspace_id: string; p_agents: Json };
        Returns: Json;
      };
      // @plantilla-hasta(llamadas)
      /** Agentes IA (00252): crea el agente de chat y completa modelo e instrucciones de los agentes. Idempotente. Solo service_role. */
      ensure_default_agents: {
        Args: {
          p_workspace_id: string;
          p_provider: string | null;
          p_model: string | null;
          p_chat_prompt: string;
          p_copywriter_instructions: string;
        };
        Returns: Json;
      };
      /** Registra un evento CALL de Evolution (00258, solo service_role). */
      /** Marca un mensaje de WhatsApp como borrado "para todos" (00356, solo service_role). Devuelve cuantas filas marco. */
      record_message_receipts: {
        Args: {
          p_workspace_id: string;
          p_channel_id: string;
          p_platform_ids: string[];
          p_kind: string;
          p_at?: string;
        };
        Returns: number;
      };
      mark_message_deleted_for_everyone: {
        Args: {
          p_workspace_id: string;
          p_channel_id: string;
          p_platform_message_id: string;
          p_source: string;
          p_by?: string | null;
          p_at?: string;
        };
        Returns: number;
      };
      note_late_inbound: {
        Args: {
          p_conversation_id: string;
          p_platform_message_ids: string[];
        };
        Returns: number;
      };
      record_whatsapp_call: {
        Args: {
          p_workspace_id: string;
          p_channel_id: string;
          p_conversation_id: string;
          p_call_id: string;
          p_is_video: boolean;
          p_event: string;
          p_at: string;
        };
        Returns: Json;
      };
      /** Aplica las reglas de asignacion a una conversacion nueva (00255, solo service_role). */
      assign_new_conversation: {
        Args: { p_conversation_id: string };
        Returns: Json;
      };
      conversation_rule_pick: {
        Args: { p_mode: string; p_member_ids: string[]; p_active_ids: string[]; p_last: string | null };
        Returns: string | null;
      };
      merge_contacts: {
        Args: { p_workspace_id: string; p_main: string; p_duplicate: string; p_actor: string | null };
        Returns: Json;
      };
      /** Suscripcion a emails (00271): solo service_role, via lib/email/subscription.ts. */
      set_email_status: {
        Args: {
          p_contact_id: string;
          p_status: string;
          p_source: string;
          p_occurred_at?: string | null;
          p_reason?: string | null;
          p_performed_by?: string | null;
          p_mode?: string;
          p_address?: string | null;
          p_subscribed_at?: string | null;
          p_extra?: Json;
        };
        Returns: Json;
      };
      set_email_status_by_address: {
        Args: {
          p_workspace_id: string;
          p_email: string;
          p_status: string;
          p_source: string;
          p_occurred_at?: string | null;
          p_reason?: string | null;
          p_performed_by?: string | null;
          p_mode?: string;
          p_subscribed_at?: string | null;
          p_extra?: Json;
        };
        Returns: Json;
      };
      email_address_status: {
        Args: { p_workspace_id: string; p_email: string };
        Returns: string;
      };
      email_address_send_state: {
        Args: { p_workspace_id: string; p_email: string; p_contact_id?: string | null };
        Returns: Json;
      };
      // @plantilla-desde(tareas)
      /** Tareas (00197): guarda las dependencias sin ciclos. */
      set_task_blockers: {
        Args: { p_task_id: string; p_blockers: Json };
        Returns: Json;
      };
      // @plantilla-hasta(tareas)
      // @plantilla-desde(tareas)
      /** Tareas (00197): borrado logico que la saca de las dependencias de las demas. */
      delete_task: {
        Args: { p_task_id: string };
        Returns: Json;
      };
      // @plantilla-hasta(tareas)
      // @plantilla-desde(llamadas)
      /** Llamadas (00148): escribe la configuracion de UNA tarea de llamadas y devuelve la anterior. Solo service_role. */
      set_ai_background_task_settings: {
        Args: { p_workspace_id: string; p_task: string; p_value: Json };
        Returns: Json;
      };
      // @plantilla-hasta(llamadas)
      /** Agenda v2 (00129): valores de fuente/medio/campaña para el filtro UTM. */
      booking_utm_options: {
        Args: { p_workspace_id: string };
        Returns: Json;
      };
      /** Opciones de los filtros de atribución de la lista de contactos (00283). SECURITY INVOKER. */
      contact_attribution_options: {
        Args: { p_workspace_id: string };
        Returns: Json;
      };
      purge_rate_limits: { Args: Record<string, never>; Returns: number };
      /** Marca un horario por defecto en una transaccion (00096). */
      set_default_schedule: {
        Args: { p_schedule_id: string };
        Returns: undefined;
      };
      /** Crea "Horario normal" si la persona no tiene ninguno (00096). */
      ensure_default_schedule: {
        Args: { p_workspace_id: string; p_user_id: string };
        Returns: string;
      };
      scheduling_can_manage: {
        Args: { p_workspace_id: string; p_user_id: string };
        Returns: boolean;
      };
      /** Deduplicacion cross-canal (migracion 00025). Unica fuente de verdad. */
      /**
       * Registra un toque de atribucion y recalcula el primero y el ultimo
       * (migracion 00114). Solo service_role. Idempotente por `dedupe_key`.
       */
      /** Suma un uso a un recurso de la banca (00132). No revela si existe. */
      touch_response_asset: {
        Args: { p_asset_id: string };
        Returns: undefined;
      };
      /** Miembros con email y nombre de auth.users, en una consulta (00141). Solo service_role. */
      workspace_member_profiles: {
        Args: { p_workspace_id: string };
        Returns: {
          user_id: string;
          role: string;
          role_id: string | null;
          joined_at: string;
          email: string | null;
          full_name: string | null;
          meta_name: string | null;
          /** 00274: la foto de user_profiles. */
          avatar_path: string | null;
        }[];
      };
      // @plantilla-desde(formularios)
      get_public_form: {
        Args: { p_slug: string };
        Returns: Json;
      };
      // @plantilla-hasta(formularios)
      // @plantilla-desde(formularios)
      publish_form_version: {
        Args: { p_form_id: string; p_actor: string | null };
        Returns: { changed: boolean; version_id: string; version_number: number };
      };
      // @plantilla-hasta(formularios)
      // @plantilla-desde(formularios)
      save_eod_draft: {
        Args: {
          p_workspace_id: string;
          p_form_id: string;
          p_user_id: string;
          p_report_date: string;
          p_rev: number;
          p_answers: Json;
          p_channels: Json;
          p_report_mode: string;
        };
        Returns: Json;
      };
      // @plantilla-hasta(formularios)
      // @plantilla-desde(formularios)
      submit_eod_report: {
        Args: {
          p_workspace_id: string;
          p_form_id: string;
          p_user_id: string;
          p_report_date: string;
          p_rev: number;
          p_form_version_id: string;
          p_answers: Json;
          p_channels: Json;
          p_metrics: Json;
          p_report_mode: string;
          p_audit_changes: Json | null;
        };
        Returns: Json;
      };
      // @plantilla-hasta(formularios)
      // @plantilla-desde(formularios)
      form_metrics_daily: {
        Args: { p_form_id: string; p_from: string; p_to: string };
        Returns: {
          day: string;
          views: number;
          starts: number;
          submissions: number;
          spam: number;
          rejected: number;
        }[];
      };
      /** 00541: el abandono por pregunta (solo cuentas). */
      form_question_funnel: {
        Args: { p_form_id: string; p_from: string; p_to: string };
        Returns: { field_key: string; views: number; completed: number }[];
      };
      // @plantilla-hasta(formularios)
      // @plantilla-desde(formularios)
      submit_form_response: {
        Args: {
          p_form_id: string;
          p_version_id: string;
          p_idempotency_key: string;
          p_answers: Json;
          p_attribution: Json;
          p_meta: Json;
          p_contact_hint?: Json;
          p_extra?: Json;
        };
        Returns: {
          ok: boolean;
          duplicate: boolean;
          submission_id: string;
          status: FormSubmissionStatus;
          contact_id: string | null;
          contact_created: boolean;
          matched_by?: string | null;
          conflict_contact_id?: string | null;
          /** La firma, si el formulario es un contrato (00157). */
          signature_id?: string | null;
          error?: string;
        };
      };
      // @plantilla-hasta(formularios)
      // @plantilla-desde(formularios)
      record_contract_signature: {
        Args: { p_submission_id: string; p_signature_path: string | null; p_legal: Json; p_signer_name?: string; p_signer_email?: string | null };
        Returns: string;
      };
      // @plantilla-hasta(formularios)
      record_contact_touch: {
        Args: {
          p_workspace_id: string;
          p_contact_id: string;
          p_touch: Json;
        };
        Returns: { inserted: boolean; reason?: string; touch_id?: string };
      };
      find_or_link_contact: {
        Args: {
          p_channel_id: string;
          p_sender_id: string;
          p_display_name?: string | null;
          p_username?: string | null;
          p_avatar_url?: string | null;
          p_phone?: string | null;
          p_email?: string | null;
          p_interaction_at?: string;
          p_stamp_existing?: boolean;
        };
        Returns: {
          contact_id: string | null;
          existed: boolean;
          linked_by: ContactLinkReason | null;
          suggested_contact_id: string | null;
        };
      };
      /**
       * Marca de "no contactar" automatica (migracion 00027). Solo service_role:
       * la llaman los dos receptores de webhooks. Idempotente.
       */
      apply_opt_out_check: {
        Args: {
          p_contact_id: string;
          p_conversation_id?: string | null;
          p_text?: string | null;
        };
        Returns: {
          matched: boolean;
          phrase?: string | null;
          already: boolean;
          sequences_paused: number;
        };
      };
      /** true si el mensaje contiene la frase como palabras completas (migracion 00027). */
      text_matches_phrase: {
        Args: {
          p_text: string | null;
          p_phrase: string | null;
        };
        Returns: boolean;
      };
      /**
       * Momento 2 de la verificación (migración 00077): bajo advisory lock por
       * conversación, true si ya hubo un saliente posterior al inbound del turno
       * que no es el propio run. Solo service_role.
       */
      approve_content_idea_v2: {
        Args: {
          p_idea_id: string;
          p_title: string;
          p_format?: string | null;
        };
        Returns: string;
      };
      claim_agent_reply: {
        Args: {
          p_conversation_id: string;
          p_inbound_at: string;
          p_run_id: string | null;
        };
        Returns: boolean;
      };
      /** Normaliza un texto para agrupar mensajes (migración 00076). */
      normalize_for_grouping: {
        Args: { p_raw: string | null };
        Returns: string;
      };
      /** Funciones de métricas del dashboard de Chat (migración 00078, F15). */
      chat_dashboard_numbers: {
        Args: { p_workspace_id: string; p_from: string | null; p_to: string | null; p_channel?: string | null; p_author?: string | null };
        Returns: { new_conversations: number; messages_in: number; messages_out: number; first_response_median_seconds: number | null }[];
      };
      chat_waiting_now: {
        Args: { p_workspace_id: string; p_channel?: string | null };
        Returns: number;
      };
      /** 00259: esperando respuesta en tres (se puede responder, ventana vencida, no necesita respuesta). */
      chat_waiting_now_v2: {
        Args: { p_workspace_id: string; p_channel?: string | null };
        Returns: { can_reply: number; window_closed: number; no_reply_needed: number }[];
      };
      /** 00259: marca o desmarca "no necesita respuesta". Solo service_role. */
      set_conversation_no_reply: {
        Args: {
          p_conversation_id: string;
          p_needed: boolean;
          p_reason: string;
          p_by?: string | null;
          p_expected_last_inbound_at?: string | null;
        };
        Returns: boolean;
      };
      /** 00261: tiempo de respuesta de las personas (o del autor filtrado). */
      chat_dashboard_response_time: {
        Args: { p_workspace_id: string; p_from: string | null; p_to: string | null; p_channel?: string | null; p_author?: string | null };
        Returns: { avg_seconds: number | null; median_seconds: number | null; turns: number }[];
      };
      chat_dashboard_response_time_daily: {
        Args: {
          p_workspace_id: string;
          p_from: string | null;
          p_to: string | null;
          p_channel?: string | null;
          p_author?: string | null;
          p_tz?: string;
        };
        Returns: { day: string; turns: number; total_seconds: number | null }[];
      };
      chat_dashboard_agent: {
        Args: { p_workspace_id: string; p_from: string | null; p_to: string | null; p_channel?: string | null };
        Returns: { new_conversations: number; agent_acted: number; agent_took_first: number; agent_escalated: number }[];
      };
      /** Segunda vuelta (migracion 00110): una fila por autor, con Automatizaciones junta. */
      chat_dashboard_team: {
        Args: { p_workspace_id: string; p_from: string | null; p_to: string | null; p_channel?: string | null };
        Returns: {
          author: string;
          conversations: number;
          messages_out: number;
          first_response_median_seconds: number | null;
          reply_median_seconds: number | null;
          replies_under_1h_pct: number | null;
          escalations_received: number | null;
          drafts_approved: number | null;
          drafts_approved_unedited_pct: number | null;
        }[];
      };
      /** Lo mismo, leyendo los mensajes de una sola pasada (migracion 00305). */
      chat_dashboard_team_v2: {
        Args: { p_workspace_id: string; p_from: string | null; p_to: string | null; p_channel?: string | null };
        Returns: {
          author: string;
          conversations: number;
          messages_out: number;
          first_response_median_seconds: number | null;
          reply_median_seconds: number | null;
          replies_under_1h_pct: number | null;
          escalations_received: number | null;
          drafts_approved: number | null;
          drafts_approved_unedited_pct: number | null;
        }[];
      };
      /**
       * Cifras, tendencias y seccion del agente, de una sola pasada (migracion 00305).
       * La forma del jsonb esta en `ChatCore` (lib/dashboards/chat/loaders.ts).
       */
      chat_dashboard_core: {
        Args: {
          p_workspace_id: string;
          p_from: string | null;
          p_to: string | null;
          p_prev_from: string | null;
          p_prev_to: string | null;
          p_channel?: string | null;
          p_author?: string | null;
          p_tz?: string;
          p_include_agent?: boolean;
        };
        Returns: Record<string, unknown>;
      };
      /** Los mensajes que la persona puede ver, sin texto (migracion 00305). */
      chat_visible_messages: {
        Args: { p_workspace_id: string; p_channel?: string | null };
        Returns: {
          id: string;
          conversation_id: string;
          contact_id: string;
          channel_id: string;
          direction: string;
          origin: string | null;
          sent_by_user_id: string | null;
          status: string | null;
          created_at: string;
        }[];
      };
      /** Serie densa por dia, por grupo de autor y con la mediana diaria (00110). */
      chat_dashboard_trends: {
        Args: { p_workspace_id: string; p_from: string | null; p_to: string | null; p_channel?: string | null; p_author?: string | null; p_tz?: string };
        Returns: {
          day: string;
          messages_in: number;
          messages_out: number;
          new_conversations: number;
          sent_agent: number;
          sent_team: number;
          sent_automations: number;
          sent_external: number;
          first_response_median_seconds: number | null;
        }[];
      };
      chat_dashboard_agent_weekly: {
        Args: { p_workspace_id: string; p_channel?: string | null; p_tz?: string; p_weeks?: number };
        Returns: { week_start: string; new_conversations: number; acted: number; took_first: number; escalated: number }[];
      };
      chat_dashboard_first_responder: {
        Args: { p_workspace_id: string; p_from: string | null; p_to: string | null; p_channel?: string | null };
        Returns: { responder: string; episodes: number }[];
      };
      chat_dashboard_escalation_reasons: {
        Args: { p_workspace_id: string; p_from: string | null; p_to: string | null; p_channel?: string | null; p_limit?: number };
        Returns: { reason_key: string; reason_label: string; origin: string | null; escalations: number; pct: number | null; is_other: boolean }[];
      };
      chat_dashboard_agent_actions: {
        Args: { p_workspace_id: string; p_from: string | null; p_to: string | null; p_channel?: string | null };
        Returns: { action: string; actions: number; reverted: number }[];
      };
      chat_dashboard_rule_results: {
        Args: { p_workspace_id: string; p_from: string | null; p_to: string | null; p_channel?: string | null };
        Returns: { rule_id: string | null; rule_index: number | null; action: string; runs: number; degraded_to_draft: number; is_default: boolean }[];
      };
      chat_dashboard_drafts: {
        Args: { p_workspace_id: string; p_from: string | null; p_to: string | null; p_channel?: string | null; p_tz?: string };
        Returns: {
          approved_unchanged: number;
          corrected: number;
          answered_manually: number;
          discarded: number;
          window_missed: number;
          agent_median_s: number | null;
          approval_median_s: number | null;
          pending_now: number;
          pending_under_6h: number;
          missed_last_7d: number;
          unedited_weekly: Json;
        }[];
      };
      chat_episodes: {
        Args: { p_workspace_id: string; p_channel?: string | null };
        Returns: { conversation_id: string; contact_id: string; channel_id: string; episode_no: number; episode_start: string; first_inbound_at: string | null; first_outbound_at: string | null; first_outbound_origin: string | null }[];
      };
      /** Patrones con text_id, autor principal y % que obtuvo respuesta (migracion 00111). */
      chat_dashboard_patterns: {
        Args: {
          p_workspace_id: string;
          p_direction: string;
          p_from: string | null;
          p_to: string | null;
          p_channel?: string | null;
          p_author?: string | null;
        };
        Returns: {
          category_id: string;
          category_name: string;
          description: string | null;
          is_fallback: boolean;
          message_count: number;
          text_count: number;
          top_author: string | null;
          reply_rate: number | null;
          rank: number;
          top_variants: Json;
        }[];
      };
      /** Lo mismo, con el permiso decidido una vez por conversacion (migracion 00305). */
      chat_dashboard_patterns_v2: {
        Args: {
          p_workspace_id: string;
          p_direction: string;
          p_from: string | null;
          p_to: string | null;
          p_channel?: string | null;
          p_author?: string | null;
        };
        Returns: {
          category_id: string;
          category_name: string;
          description: string | null;
          is_fallback: boolean;
          message_count: number;
          text_count: number;
          top_author: string | null;
          reply_rate: number | null;
          rank: number;
          top_variants: Json;
        }[];
      };
      chat_dashboard_replies: {
        Args: { p_workspace_id: string; p_category_id: string; p_from: string | null; p_to: string | null; p_channel?: string | null };
        Returns: {
          reply_category_id: string | null;
          reply_category_name: string;
          reply_is_fallback: boolean;
          replies: number;
          pct_of_replies: number | null;
          outbound_total: number;
          outbound_with_reply: number;
        }[];
      };
      message_text_volumes: {
        Args: { p_workspace_id: string; p_direction?: string | null; p_from?: string | null; p_to?: string | null };
        Returns: {
          text_id: string;
          direction: string;
          category_id: string | null;
          source: string | null;
          confidence: number | null;
          review_result: string | null;
          is_button: boolean;
          prompt_version: number | null;
          classified_at: string | null;
          reviewed_at: string | null;
          sample_text: string | null;
          message_count: number;
        }[];
      };
      message_classification_status: {
        Args: { p_workspace_id: string; p_tz?: string };
        Returns: {
          last_run_at: string | null;
          last_run_status: string | null;
          last_run_detail: string | null;
          texts_classified_today: number;
          unclassified_pending: number;
          active_prompt_version: number | null;
        }[];
      };
      /**
       * Reclama un envio automatizado en la ventana horaria del canal
       * (migracion 00037). Devuelve false cuando se llego al tope de la hora.
       * Solo service_role.
       */
      claim_automated_send: {
        Args: {
          p_channel_id: string;
          p_limit?: number;
        };
        Returns: boolean;
      };
      /** Cola de envios (00285): toma el lugar del carril si ya vencio y lo corre a `p_next`. Solo service_role. */
      /** Cambia el anfitrion de un evento y guarda el link anterior, en una transaccion (00290). Solo service_role. */
      change_event_type_host: {
        Args: { p_workspace_id: string; p_event_type_id: string; p_expected_host_id: string; p_new_host_id: string };
        Returns: Json;
      };
      /** Cola de WhatsApp (00420): el turno del carril con un reloj dado. Solo service_role. */
      claim_lane_slot_at: {
        Args: { p_channel_id: string; p_now: string; p_next: string };
        Returns: boolean;
      };
      /** Cola de WhatsApp (00420): el próximo envío listo de un número, por prioridad. Solo service_role. */
      claim_send_queue_item: {
        Args: { p_channel_id: string; p_now: string; p_priorities: string[] };
        Returns: Database["public"]["Tables"]["send_queue_items"]["Row"][];
      };
      release_scheduled_send_queue_items: {
        Args: { p_now: string };
        Returns: number;
      };
      /** 00510: el «Ocupado» (sin título ni invitados) de los eventos de Google de otras personas. */
      google_busy_blocks: {
        Args: { p_workspace_id: string; p_user_ids: string[]; p_from: string; p_to: string };
        Returns: Array<{ user_id: string; start_at: string; end_at: string; all_day: boolean; start_date: string | null; end_date: string | null }>;
      };
      expire_send_queue_items: {
        Args: { p_now: string };
        Returns: number;
      };
      /** El cupo usado de un número: TODO lo que sale por él (00420). Solo service_role. */
      send_lane_counts: {
        Args: { p_channel_id: string; p_day_start: string; p_now: string };
        Returns: { last_minute: number; last_hour: number; today: number }[];
      };
      empty_send_queue: {
        Args: { p_workspace_id: string; p_channel_id: string; p_reason: string };
        Returns: number;
      };
      send_contact_day_count: {
        Args: {
          p_workspace_id: string;
          p_contact_id: string | null;
          p_group_id: string | null;
          p_phone: string | null;
          p_day_start: string;
          p_urgent_counts: boolean;
          p_exclude: string | null;
        };
        Returns: number;
      };
      claim_lane_slot: {
        Args: { p_channel_id: string; p_next: string };
        Returns: boolean;
      };
      /** Las conversaciones que el barrido de inactividad puede cerrar (migracion 00306). Solo service_role. */
      closable_inactive_conversations: {
        Args: {
          p_workspace_id: string;
          p_channel_ids: string[];
          p_inactive_before: string;
          p_active_since: string;
          p_now?: string;
          p_limit?: number;
        };
        Returns: {
          id: string;
          channel_id: string;
          agent_enabled: boolean | null;
          agent_paused_until: string | null;
          last_message_at: string;
        }[];
      };
      /** El proximo destinatario pendiente de un broadcast, reservado (pending -> sending). Solo service_role. */
      claim_broadcast_recipient: {
        Args: { p_broadcast_id: string };
        Returns: Database["public"]["Tables"]["broadcast_recipients"]["Row"][];
      };
      /** La guardia de entrega (00287): reserva un lugar para un email de marketing. Solo service_role. */
      reserve_email_send: {
        Args: {
          p_workspace_id: string;
          p_to: string;
          p_subject: string;
          p_kind: string;
          p_contact_id?: string | null;
          p_related_type?: string | null;
          p_related_id?: string | null;
          p_created_by?: string | null;
          p_flow_node_id?: string | null;
          p_automation_run_id?: string | null;
        };
        Returns: Json;
      };
      /** La guardia de entrega (00287): cuanto queda hoy, sin reservar. Solo service_role. */
      email_send_capacity: { Args: { p_workspace_id: string }; Returns: Json };
      /** Mezcla claves en la config de Resend (00287); un valor null borra la clave. Solo service_role. */
      patch_resend_config: { Args: { p_workspace_id: string; p_patch: Json }; Returns: boolean };
      /** Un evento de entrega de Resend sobre su fila de email_log (00287). Solo service_role. */
      record_email_delivery_event: {
        Args: { p_provider_message_id: string; p_event: string; p_at: string; p_url?: string | null };
        Returns: { email_log_id: string; workspace_id: string; category: string | null; contact_id: string | null }[];
      };
      /** La actividad mas reciente de cada contacto (00287). Solo service_role. */
      contact_last_activity: {
        Args: { p_workspace_id: string; p_contact_ids: string[] };
        Returns: { contact_id: string; activity_at: string }[];
      };
      /** Recalcula los contadores desde los destinatarios y cierra el broadcast si no queda nada. Solo service_role. */
      refresh_broadcast_counts: {
        Args: { p_broadcast_id: string };
        Returns: string;
      };
      /** Borra un broadcast que nunca mando nada (00347). Solo service_role. */
      delete_unsent_broadcast: {
        Args: { p_workspace_id: string; p_broadcast_id: string };
        Returns: string;
      };
      /** Vuelve a borrador un programado o pausado que nunca mando nada (00355). Solo service_role. */
      reopen_unsent_broadcast: {
        Args: { p_workspace_id: string; p_broadcast_id: string };
        Returns: string;
      };
      /**
       * Reclama las inscripciones vencidas para una corrida del cron
       * (migracion 00042). El claim es lo que evita que dos corridas
       * solapadas manden el mismo mensaje dos veces. Solo service_role.
       */
      claim_sequence_enrollments: {
        Args: {
          p_limit?: number;
          p_stale_after?: string;
        };
        Returns: Database["public"]["Tables"]["sequence_enrollments"]["Row"][];
      };
      /**
       * Pausa las secuencias activas del contacto en ese canal cuando responde
       * (migracion 00044, F11). Devuelve cuantas freno. Solo service_role.
       */
      pause_sequences_on_reply: {
        Args: {
          p_contact_id: string;
          p_channel_id: string;
        };
        Returns: number;
      };
      /** Borra las ventanas de envio viejas (migracion 00037). Solo service_role. */
      purge_send_windows: {
        Args: {
          p_retention_days?: number;
        };
        Returns: number;
      };
      /** Purga de los borrados logicos (migraciones 00025, 00096, 00098, 00106). Solo service_role. */
      purge_soft_deleted: {
        Args: {
          p_retention_days?: number;
        };
        Returns: {
          cutoff: string;
          contacts: number;
          conversations: number;
          contact_notes: number;
          response_assets: number;
          availability_schedules: number;
          out_of_office: number;
          event_types: number;
        };
      };
      /**
       * Agenda o empuja un job reprogramable (migracion 00061). Atomica. Solo
       * service_role.
       */
      push_debounced_job: {
        Args: {
          p_type: string;
          p_dedupe_key: string;
          p_payload: Json;
          p_run_at: string;
          p_deadline: string | null;
          /**
           * Claves del payload que se descartan si el job se fusiona con otro
           * disparador (migracion 00070). Opcional: sin ellas, la firma vieja.
           */
          p_volatile_keys?: string[];
        };
        Returns: { job_id: string; job_run_at: string; created: boolean }[];
      };
      /**
       * Busqueda semantica con el filtro de acceso del agente adentro del SQL
       * (migracion 00062): tags permitidos y exclusion de internal_only.
       */
      propose_learned_rule_if_due: {
        Args: { p_workspace_id: string; p_agent_id: string; p_reason: string; p_threshold: number; p_window_days: number; p_text: string };
        Returns: string | null;
      };
      /** Calidad semanal de la IA (00441). SECURITY INVOKER. */
      ai_quality_weekly: {
        Args: { p_workspace_id: string; p_weeks?: number; p_agent_id?: string | null };
        Returns: Array<{ week_start: string; decided: number; approved: number; approved_edited: number; rejected: number; reasons: Json }>;
      };
      match_knowledge_chunks_scoped: {
        Args: {
          p_workspace_id: string;
          p_query_embedding: string;
          p_match_count: number;
          p_min_similarity: number;
          p_tags: string[] | null;
          p_document_ids: string[] | null;
          p_folder_ids: string[] | null;
          p_include_internal: boolean;
        };
        Returns: {
          chunk_id: string;
          document_id: string;
          document_title: string;
          chunk_index: number;
          content: string;
          similarity: number;
        }[];
      };
      match_knowledge_chunks_filtered: {
        Args: {
          p_workspace_id: string;
          p_query_embedding: string;
          p_match_count: number;
          p_min_similarity: number;
          p_tags: string[] | null;
          p_include_internal: boolean;
        };
        Returns: {
          chunk_id: string;
          document_id: string;
          document_title: string;
          chunk_index: number;
          content: string;
          similarity: number;
        }[];
      };
      /** Agregados de costo de IA de un periodo (migracion 00069). Solo service_role. */
      ai_cost_report: {
        Args: {
          p_workspace_id: string;
          p_from: string;
          p_to: string;
        };
        Returns: Json;
      };
      /** Gasto de IA por dia y por origen, serie densa (migracion 00112). Solo service_role. */
      ai_spend_by_day: {
        Args: {
          p_workspace_id: string;
          p_from: string | null;
          p_to: string | null;
          p_tz: string;
        };
        Returns: Json;
      };
      /** Corridas de IA para la dispersion costo/tiempo (migracion 00112). Solo service_role. */
      ai_runs_scatter: {
        Args: {
          p_workspace_id: string;
          p_from: string | null;
          p_to: string | null;
          p_limit?: number;
        };
        Returns: Json;
      };
      /**
       * Franja de la cola de borradores (migracion 00071). Se llama con el
       * cliente del usuario: a un Member le devuelve sus numeros siempre.
       */
      draft_queue_metrics: {
        Args: {
          p_workspace_id: string;
          p_from: string;
          p_to: string;
          p_user_id?: string | null;
        };
        Returns: Json;
      };
      /** Desglose por persona de la cola de borradores (00071). Solo Owner/Admin. */
      draft_queue_metrics_by_person: {
        Args: {
          p_workspace_id: string;
          p_from: string;
          p_to: string;
        };
        Returns: Json;
      };
      /** Gasto de IA en USD desde un instante (migracion 00064). Solo service_role. */
      sum_ai_task_spend: {
        Args: {
          p_workspace_id: string;
          p_since: string;
          p_source: string;
          p_detail_like?: string | null;
        };
        Returns: number;
      };
      set_ai_task_cap: {
        Args: {
          p_workspace_id: string;
          p_task: string;
          p_monthly_cap_usd: number | null;
        };
        Returns: Json;
      };
      sum_ai_spend: {
        Args: {
          p_workspace_id: string;
          p_since: string;
          p_agent_id?: string | null;
        };
        Returns: number;
      };
      increment_unread: {
        Args: {
          conv_id: string;
          preview: string;
        };
        Returns: undefined;
      };
      increment_broadcast_sent: {
        Args: {
          b_id: string;
        };
        Returns: undefined;
      };
      increment_broadcast_failed: {
        Args: {
          b_id: string;
        };
        Returns: undefined;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}
