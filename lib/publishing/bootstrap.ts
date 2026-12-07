/**
 * Enchufar los publicadores y los handlers de job (F30, F35).
 *
 * Un solo lugar que se importa una vez desde el runner. Registrar al
 * importar cada modulo tendria el mismo efecto solo si alguien lo importa, y
 * un publicador que nadie importo es una publicacion que falla en
 * produccion y anda en los tests.
 *
 * Es idempotente: registrar dos veces deja lo mismo.
 */

import { registerPublisher } from "./registry";
import { zernioPublisher } from "./zernio";
import { postproxyPublisher } from "./postproxy";
import { linkedinPublisher } from "./linkedin";
import { threadsPublisher } from "./threads";
import { createYouTubePublisher, CHUNK_BYTES } from "./youtube";
import { registerContentPublishHandlers } from "@/lib/jobs/handlers/content-publish";
import { registerContentCopyHandler } from "@/lib/jobs/handlers/content-copy";
import { registerMetricsHandlers } from "@/lib/jobs/handlers/metrics-sync";
import { registerSocialHistoryHandlers } from "@/lib/metrics/history-import";
import { registerMetaAdsHandlers } from "@/lib/jobs/handlers/meta-ads-sync";
import { registerMetaAdThumbnailsHandler } from "@/lib/jobs/handlers/meta-ad-thumbnails";
import { registerZernioAdOriginHandler } from "@/lib/jobs/handlers/zernio-ad-origin";
import { registerMetaCapiHandler } from "@/lib/jobs/handlers/meta-capi";
import { registerWhatsappGroupImportHandler } from "@/lib/jobs/handlers/whatsapp-group-import";
import { registerInboxImportHandlers } from "@/lib/jobs/handlers/inbox-import";
import { registerWhatsappHistoryImportHandler } from "@/lib/jobs/handlers/whatsapp-history-import";
import { registerWhatsappGapSyncHandler } from "@/lib/jobs/handlers/whatsapp-gap-sync";
import { registerBookingJobHandlers } from "@/lib/jobs/handlers/booking-sync";
import { registerBookingRelativeHandler } from "@/lib/jobs/handlers/booking-relative";
import { registerFlowWaitTimeoutHandler } from "@/lib/jobs/handlers/flow-wait-timeout";
import { registerFlowScheduledRunHandler } from "@/lib/jobs/handlers/flow-scheduled-run";
import { registerBgTaskHandler } from "@/lib/jobs/handlers/bg-task";
import { registerDesignerHandlers } from "@/lib/jobs/handlers/designer"; // @plantilla-quitar(disenador)
import { loadModuleDesignExtensions } from "@/lib/designer/module-extensions"; // @plantilla-quitar(disenador)
import { registerSvcCertificateHandler } from "@/lib/jobs/handlers/svc-certificate"; // @plantilla-quitar(servicios)
import { registerSvcDailyHandler } from "@/lib/jobs/handlers/svc-daily"; // @plantilla-quitar(servicios)
import { registerMeetingSeriesHandler } from "@/lib/jobs/handlers/meeting-series"; // @plantilla-quitar(servicios)
import { registerPortalDigestHandler } from "@/lib/jobs/handlers/portal-digest"; // @plantilla-quitar(servicios)
import { registerCommunityPostEmailHandlers } from "@/lib/jobs/handlers/community-post-email"; // @plantilla-quitar(servicios)
import { registerCallMissingRecordingHandler } from "@/lib/jobs/handlers/call-missing-recording"; // @plantilla-quitar(servicios)
import { registerTranscribeAudioHandler } from "@/lib/jobs/handlers/transcribe-audio";
import { registerDescribeMediaHandler } from "@/lib/jobs/handlers/describe-media";
import { registerWhatsappMediaRetryHandler } from "@/lib/jobs/handlers/whatsapp-media-retry";
import { registerFathomSyncHandler } from "@/lib/jobs/handlers/fathom-sync"; // @plantilla-quitar(llamadas)
import { registerFathomHistoryImportHandler } from "@/lib/jobs/handlers/fathom-history-import"; // @plantilla-quitar(llamadas)
import { registerCallClassifyHandler } from "@/lib/jobs/handlers/call-classify"; // @plantilla-quitar(llamadas)
import { registerCallAnalyzeHandler } from "@/lib/jobs/handlers/call-analyze"; // @plantilla-quitar(llamadas)
import { registerCallSummaryHandler } from "@/lib/jobs/handlers/call-summary"; // @plantilla-quitar(llamadas)
import { registerCallIndexKnowledgeHandler } from "@/lib/jobs/handlers/call-index-knowledge"; // @plantilla-quitar(llamadas)
import { registerContractPdfHandler } from "@/lib/jobs/handlers/contract-pdf"; // @plantilla-quitar(formularios)
import { registerSalesContactEvalHandler } from "@/lib/jobs/handlers/sales-contact-eval";
import { registerPaymentsOverdueSweepHandler } from "@/lib/jobs/handlers/payments-overdue-sweep"; // @plantilla-quitar(ventas)
import { registerGoogleCalendarInboundHandler } from "@/lib/jobs/handlers/google-calendar-inbound";
import { registerTasksDueSweepHandler } from "@/lib/jobs/handlers/tasks-due-sweep"; // @plantilla-quitar(tareas)
import { registerFinanceDailyHandler } from "@/lib/jobs/handlers/finance-daily"; // @plantilla-quitar(finanzas)
import { registerCommentBackfillHandlers } from "@/lib/jobs/handlers/comment-backfill";
import { registerNotificationDeliverHandler } from "@/lib/jobs/handlers/notification-deliver";
import { registerCommissionsPaymentHandler } from "@/lib/jobs/handlers/commissions-payment"; // @plantilla-quitar(comisiones)
import { registerEodReminderHandler } from "@/lib/jobs/handlers/eod-reminder"; // @plantilla-quitar(formularios)
import { registerFormPartialAbandonHandler } from "@/lib/jobs/handlers/form-partial-abandon"; // @plantilla-quitar(formularios)
import { registerPaymentRelativeHandler } from "@/lib/jobs/handlers/payment-relative"; // @plantilla-quitar(ventas)
import { registerContractEmailHandler } from "@/lib/jobs/handlers/contract-email"; // @plantilla-quitar(formularios)

/**
 * Lee el video por rangos desde la URL firmada.
 *
 * `Range` sobre la URL firmada de Storage: nunca entra el archivo entero en
 * memoria, que es la unica forma de subir un video de 800 MB desde un
 * contenedor chico.
 */
export function signedUrlReader(fetchImpl: typeof fetch = fetch) {
  return async (url: string) => {
    const head = await fetchImpl(url, { method: "HEAD" });
    if (!head.ok) {
      throw new Error(`No pude leer el video para subirlo (${head.status})`);
    }
    const sizeBytes = Number(head.headers.get("content-length") ?? 0);
    if (!sizeBytes) {
      throw new Error("No pude saber cuanto pesa el video");
    }

    return {
      sizeBytes,
      contentType: head.headers.get("content-type") ?? "video/mp4",
      read: async (start: number, end: number) => {
        const part = await fetchImpl(url, { headers: { Range: `bytes=${start}-${end}` } });
        if (!part.ok) {
          throw new Error(`No pude leer el video para subirlo (${part.status})`);
        }
        return part.arrayBuffer();
      },
    };
  };
}

let done = false;

export function registerPublishing(): void {
  if (done) return;
  done = true;

  registerPublisher(zernioPublisher);
  registerPublisher(postproxyPublisher);
  registerPublisher(linkedinPublisher);
  registerPublisher(threadsPublisher);
  registerPublisher(
    createYouTubePublisher({ createReader: signedUrlReader(), chunkBytes: CHUNK_BYTES }),
  );

  registerContentPublishHandlers();
  registerContentCopyHandler();
  registerMetricsHandlers();
  // El historial de publicaciones de Instagram y TikTok, una vez por cuenta (00551).
  registerSocialHistoryHandlers();
  registerMetaAdsHandlers();
  registerMetaAdThumbnailsHandler();
  // El anuncio de origen de una conversacion de Instagram, desde Zernio (Tiron 2, A1).
  registerZernioAdOriginHandler();
  // La API de Conversiones de Meta: cada evento que se le manda (00328).
  registerMetaCapiHandler();
  // «Importar miembros» de un grupo de WhatsApp (00280).
  registerWhatsappGroupImportHandler();
  // La importacion de conversaciones de Zernio, por partes y sin tope (00267).
  registerInboxImportHandlers();
  // La importacion del historial de WhatsApp guardado en Evolution, por partes.
  registerWhatsappHistoryImportHandler();
  registerWhatsappGapSyncHandler();
  // Agenda (Etapa 4): crear/mover/borrar el evento en Google y el fin de agenda.
  registerBookingJobHandlers();
  // Los avisos relativos a la hora de la reunion (F44).
  registerBookingRelativeHandler();
  // El vencimiento de un "Esperar respuesta" (auditoria de automatizaciones).
  registerFlowWaitTimeoutHandler();
  // «En una fecha y hora»: corre cada vez programada y agenda la siguiente.
  registerFlowScheduledRunHandler();

  // Las tareas de IA en segundo plano (F24). Despacha por `payload.task`: una
  // tarea sin implementacion falla con el motivo, no completa en silencio.
  registerBgTaskHandler();
  registerDesignerHandlers(); // @plantilla-quitar(disenador)
  // Lo que los módulos le suman al Diseñador (Servicios: variables y el aviso que completa el paso Certificado).
  loadModuleDesignExtensions(); // @plantilla-quitar(disenador)
  registerSvcCertificateHandler(); // @plantilla-quitar(servicios)
  registerSvcDailyHandler(); // @plantilla-quitar(servicios)
  registerMeetingSeriesHandler(); // @plantilla-quitar(servicios)
  registerPortalDigestHandler(); // @plantilla-quitar(servicios)
  registerCommunityPostEmailHandlers(); // @plantilla-quitar(servicios)
  registerCallMissingRecordingHandler(); // @plantilla-quitar(servicios)

  // Mejoras de Chat: pasar a texto las notas de voz, para que el agente sepa
  // que le dijeron (F7).
  registerTranscribeAudioHandler();

  // Y describir las imagenes, para que una captura no sea un mensaje vacio (F8).
  registerDescribeMediaHandler();

  // Y volver a pedirle a Evolution un archivo de WhatsApp que fallo.
  registerWhatsappMediaRetryHandler();

  // @plantilla-desde(llamadas)
  // Llamadas: la consulta a Fathom de una conexion (F8) y la importacion de su historial.
  registerFathomSyncHandler();
  registerFathomHistoryImportHandler();
  registerCallClassifyHandler();
  registerCallAnalyzeHandler();
  registerCallSummaryHandler();
  registerCallIndexKnowledgeHandler();
  // @plantilla-hasta(llamadas)

  // @plantilla-desde(formularios)
  // Formularios: el PDF firmado de un contrato y su copia por email (F27, F28).
  registerContractPdfHandler();
  registerContractEmailHandler();
  // @plantilla-hasta(formularios)

  // La asignacion automatica de setter, vendedor y referido (F15).
  registerSalesContactEvalHandler();
  registerPaymentsOverdueSweepHandler(); // @plantilla-quitar(ventas)
  // Lo que quien atiende mueve o cancela en su Google Calendar (00430).
  registerGoogleCalendarInboundHandler();
  registerTasksDueSweepHandler(); // @plantilla-quitar(tareas)
  registerFinanceDailyHandler(); // @plantilla-quitar(finanzas)
  registerCommentBackfillHandlers();
  // Mi cuenta → Notificaciones (00274/00275): los avisos por email y WhatsApp.
  registerNotificationDeliverHandler();
  registerCommissionsPaymentHandler(); // @plantilla-quitar(comisiones)
  // @plantilla-desde(formularios)
  // Reporte de fin de día (E13): el recordatorio.
  registerEodReminderHandler();
  registerFormPartialAbandonHandler();
  // @plantilla-hasta(formularios)
  registerPaymentRelativeHandler(); // @plantilla-quitar(ventas)
}

/** Para los tests. */
export function resetPublishingBootstrap(): void {
  done = false;
}
