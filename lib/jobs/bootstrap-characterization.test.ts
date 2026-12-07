/**
 * Caracterizacion del registro de jobs ANTES de la Etapa 4.
 *
 * Fija la lista exacta de tipos que `registerPublishing()` da de alta. B4a y
 * B7a suman `booking_google_sync`, `booking_ended` y
 * `booking_relative_trigger`; este test se extiende con ellos y nada mas.
 */
import { describe, expect, it } from "vitest";
import { registeredJobTypes, resetJobHandlers } from "./registry";
import { registerPublishing, resetPublishingBootstrap } from "@/lib/publishing/bootstrap";
import { isExcludedFromRunner, MAX_ATTEMPTS, retryDelayMs } from "./dispatch";

describe("registro de jobs (caracterizacion previa a la etapa 4)", () => {
  it("registerPublishing da de alta exactamente estos tipos", () => {
    resetJobHandlers();
    resetPublishingBootstrap();
    registerPublishing();
    // La Etapa 4 sumo los tres de agenda; Mejoras de Chat suma describe_media y  @plantilla-quitar(proyecto)
    // transcribe_audio; Llamadas suma fathom_sync (y despues call_*). Los ocho  @plantilla-quitar(proyecto)
    // originales no cambian.  @plantilla-quitar(proyecto)
    //  @plantilla-quitar(proyecto)
    // El valor de esta lista es que un handler nuevo NO se registre por
    // accidente: cada tipo que aparece aca tiene que ser uno que alguien quiso
    // dar de alta, y el que se olvida de llamar a su register* lo ve faltar.
    expect(registeredJobTypes()).toEqual([
      "bg_task",
      "booking_ended",
      "booking_google_sync",
      "booking_relative_trigger",
      "call_analyze", // @plantilla-quitar(llamadas)
      "call_classify", // @plantilla-quitar(llamadas)
      "call_index_knowledge", // @plantilla-quitar(llamadas)
      // Servicios A4 (F139): el barrido horario de reuniones de servicio sin grabación. // @plantilla-quitar(servicios)
      "call_missing_recording_sweep", // @plantilla-quitar(servicios)
      "call_summary", // @plantilla-quitar(llamadas)
      // Atribución orgánica (Extra I, AO1): el vínculo retroactivo de comentarios.
      "comment_backfill",
      "comment_backfill_workspace",
      // Comisiones (Extra I, CM1): generar o revertir las de un pago. // @plantilla-quitar(comisiones)
      "commissions_payment", // @plantilla-quitar(comisiones)
      // El aviso por correo de un post de la comunidad (00405): el reparto y un envío por persona. // @plantilla-quitar(servicios)
      "community_post_email", // @plantilla-quitar(servicios)
      "community_post_email_send", // @plantilla-quitar(servicios)
      "content_copy",
      "content_provider_schedule",
      "content_publish",
      "content_publish_check",
      "content_upload",
      "contract_email", // @plantilla-quitar(formularios)
      "contract_pdf", // @plantilla-quitar(formularios)
      "describe_media",
      // @plantilla-desde(disenador)
      // Diseñador IA (F6): render, generar para varios, sincronizar con Contenido, la IA y la limpieza diaria.
      "design_ai_generate",
      "design_cleanup",
      "design_content_sync",
      "design_generate_many",
      "design_render",
      // @plantilla-hasta(disenador)
      // Reporte de fin de día (E13): el recordatorio. // @plantilla-quitar(formularios)
      "eod_reminder_sweep", // @plantilla-quitar(formularios)
      "fathom_history_import", // @plantilla-quitar(llamadas)
      "fathom_sync", // @plantilla-quitar(llamadas)
      // Finanzas (Extra I, G1): el trabajo diario. // @plantilla-quitar(finanzas)
      "finance_daily", // @plantilla-quitar(finanzas)
      // «En una fecha y hora»: cada vez programada de una automatización.
      "flow_scheduled_run",
      // Auditoria de automatizaciones: el vencimiento de un "Esperar respuesta".
      "flow_wait_timeout",
      // Respuestas parciales (00541): el chequeo de «Formulario sin terminar». // @plantilla-quitar(formularios)
      "form_partial_abandon", // @plantilla-quitar(formularios)
      // 00430: lo que quien atiende mueve o cancela en su Google Calendar.
      "google_calendar_inbound",
      // La importacion de conversaciones de Zernio, por partes y sin tope (00267).
      "inbox_import",
      "inbox_import_pass",
      // Catalogo de Meta (Extra L, AT2): las miniaturas de los anuncios.
      // Servicios (00524): cortar en Google una serie de reuniones que terminó. // @plantilla-quitar(servicios)
      "meeting_series_end", // @plantilla-quitar(servicios)
      "meta_ad_thumbnails",
      "meta_ads_sync",
      // La API de Conversiones de Meta (00328): cada evento que se le manda.
      "meta_capi_send",
      "metrics_sync",
      // Mi cuenta → Notificaciones (00275): la entrega de un aviso por email y WhatsApp.
      "notification_deliver",
      // Ventas (B4): los recordatorios relativos al vencimiento de un pago y el barrido de mora. // @plantilla-quitar(ventas)
      "payment_relative_trigger", // @plantilla-quitar(ventas)
      "payments_overdue_sweep", // @plantilla-quitar(ventas)
      // Servicios A3 (F128): el resumen semanal del estudiante. // @plantilla-quitar(servicios)
      "portal_digest", // @plantilla-quitar(servicios)
      "portal_due_today", // @plantilla-quitar(servicios)
      // La asignacion automatica de un contacto (B2).
      "sales_contact_eval",
      "social_history_import",
      // Servicios A1 (CE, F67): emitir el certificado al llegar al paso. // @plantilla-quitar(servicios)
      "svc_certificate_issue", // @plantilla-quitar(servicios)
      // Servicios A1 (X, F88): el barrido diario de un negocio. // @plantilla-quitar(servicios)
      "svc_daily", // @plantilla-quitar(servicios)
      // Tareas (Extra A, F18): el barrido de vencimientos. // @plantilla-quitar(tareas)
      "tasks_due_sweep", // @plantilla-quitar(tareas)
      "transcribe_audio",
      // Reconectar WhatsApp (00544): lo que falto mientras el numero estaba desconectado.
      "whatsapp_gap_sync",
      // Grupos de WhatsApp (00280): «Importar miembros».
      "whatsapp_group_import",
      // La importacion del historial de WhatsApp guardado en Evolution.
      "whatsapp_history_import",
      "whatsapp_media_retry",
      // Atribucion (Extra L, Tiron 2, A1): el anuncio de origen de una conversacion de Instagram, desde Zernio.
      "zernio_ad_origin",
    ]);
  });

  it("la cola reintenta 3 veces con 10 s y 20 s, y no toma los turnos del agente", () => {
    expect(MAX_ATTEMPTS).toBe(3);
    expect(retryDelayMs(0)).toBe(10_000);
    expect(retryDelayMs(1)).toBe(20_000);
    expect(isExcludedFromRunner("agent_burst")).toBe(true);
    expect(isExcludedFromRunner("booking_google_sync")).toBe(false);
  });
});
