/**
 * Catalogo de tipos de notificacion (F18).
 *
 * Vive en TypeScript y no en un CHECK de la base, igual que el catalogo de
 * proveedores: sumar un tipo nuevo es agregar una entrada aca, no una
 * migracion. Es el mismo criterio que integration_configs.provider.
 *
 * Sin dependencias de servidor: lo importa el Client Component de la campana
 * para saber que icono y que link mostrar.
 */

import { drawerHref } from "@/lib/content/drawer-url";

export const NOTIFICATION_TYPES = [
  "human_takeover",
  "channel_disconnected",
  "channel_reconnected",
  "channel_error",
  /** Se conectó una cuenta y hay roles que eligen cuenta por cuenta: no la ven hasta que se la den (00249). */
  "channel_access_needed",
  "sequence_collision",
  "agent_error",
  "agent_spend_limit",
  /** Se esta por llegar a un tope de gasto de IA: paso el % que eligio el usuario. */
  "ai_spend_threshold",
  /** Los rechazos repetidos con el mismo motivo sugieren una regla nueva para el prompt de un agente (00442). */
  "ai_rule_proposed",
  /** Un agente (o el asistente del equipo) dejó una acción para aprobar (00441). */
  "ai_proposal_pending",
  "agent_output_blocked",
  "draft_window",
  "refresh_health",
  "integration_attention",
  "content_review_requested",
  "content_returned",
  "content_publish_failed",
  /** Desconectar una cuenta saco redes programadas de la cola (Contenido v4). */
  "content_networks_unscheduled",
  "content_copy_ready",
  "content_copy_failed",
  /** Diseñador IA (F55): una generación no se hizo (falta un dato o falló el render). */
  "design_generation_failed", // @plantilla-quitar(disenador)
  // Agenda (Etapa 4, F38).
  "booking_created",
  "booking_rescheduled",
  "booking_cancelled",
  "booking_sync_failed",
  /** Se llegó al tope diario de emails de marketing (o a la cuota de Resend): lo que falta sale mañana (00287). */
  "email_quota_reached",
  /** El freno automático pausó el marketing por rebotes o quejas (00287). Se reanuda a mano en Resend. */
  "email_marketing_paused",
  /** El asistente no pudo interpretar un mensaje y derivó la conversación (F10). */
  "needs_human",
  /** Te asignaron una conversación (a mano, por una regla o al marcar un conocido). Va SOLO a esa persona, nunca a quien la asignó. */
  "conversation_assigned",
  /** Alguien llamó por WhatsApp y nadie atendió (00258). Va al responsable del chat, si no al setter, al vendedor o a Owner/Admin. */
  "whatsapp_call_missed",
  // @plantilla-desde(llamadas)
  // Llamadas (Fathom + analizador).
  /** Se cayó la conexión de Fathom de una persona: hay que reconectar. Va SOLO a esa persona. */
  "fathom_connection_error",
  /** El tope de gasto de IA frenó el análisis de llamadas. Va a quien configura el análisis. */
  "call_analysis_budget",
  /** El closer no está de acuerdo con una sección del análisis. Va a quienes editan llamadas. */
  "call_objection",
  // @plantilla-hasta(llamadas)
  // @plantilla-desde(formularios)
  // Formularios.
  /** Alguien respondió un formulario. Va a quienes eligió el formulario (por defecto, Owner y Admin). */
  "form_submitted",
  // Reportes de fin de día.
  /** Alguien envió su reporte del día. Va a quienes eligió el reporte (`eod_config.notify`). */
  "eod_submitted",
  /** A la hora configurada: a quien le toca y todavía no envió el de hoy (E13). Va SOLO a esa persona. */
  "eod_reminder",
  /**
   * El evento de la agenda de un camino de «Después de enviar» se apagó o se borró. Va SOLO a quien editó
   * el formulario por última vez (si no es Owner ni Admin: ellos reciben `form_destination_broken`).
   */
  "form_destination_broken_editor",
  // @plantilla-hasta(formularios)
  /** Un flujo mandó un aviso al equipo (nodo "Avisar en la campana"). */
  "flow_notice",
  // Fallos del sistema (solo Owner y Admin, correo encendido por defecto). Todos van sin `recipient_id` y con
  // `entity_type: "system"`; los crea `notifySystemFailure` (`lib/notifications/system-alerts.ts`).
  /** Un trabajo automático falló después de todos sus intentos. */
  "system_job_failed",
  /** No se pudieron traer los anuncios de Meta, o falta su conexión. */
  "meta_ads_sync_failed",
  /** Un evento de la API de Conversiones de Meta no se pudo mandar. */
  "meta_capi_failed",
  /** Slack rechaza el token del bot: no sale ningún aviso ni mensaje por Slack. */
  "slack_connection_error",
  /** Resend rechaza la clave: no sale ningún correo. */
  "email_provider_error",
  /** Zernio rechaza la clave: Instagram no manda ni sincroniza por la API. */
  "zernio_key_error",
  /** Una conexión OAuth del negocio no se pudo renovar al leer métricas. */
  "google_business_token_error",
  /** El servicio de render del Diseñador IA no está configurado. */
  "render_not_configured",
  /** A una persona del equipo se le cortó su Google Calendar o su Fathom (copia para Owner y Admin). */
  "team_connection_lost",
  /** El evento de un camino de «Después de enviar» de un formulario se apagó o se borró: «Destino roto». */
  "form_destination_broken",
  // @plantilla-desde(webhooks)
  // Webhooks entrantes.
  /** Un endpoint acumuló 5 envíos con error en una hora. Va a quien lo creó y a Owner/Admin. */
  "webhook_errors",
  // @plantilla-hasta(webhooks)
  // @plantilla-desde(tareas)
  // Tareas (Extra A). Todas van a una persona concreta (`recipient_id`), nunca a quien hizo la acción.
  /** Te asignaron una tarea. */
  "task_assigned",
  /** Te agregaron como seguidor de una tarea. */
  "task_follow_added",
  /** Cambió el estado, la fecha o el responsable de una tarea que tenés a cargo o seguís. */
  "task_changed",
  /** Una tarea tuya quedó sin bloqueantes pendientes. */
  "task_unblocked",
  /** Se movió la fecha de una tarea tuya (al completar la que la bloqueaba). */
  "task_date_moved",
  /** Una tarea vence hoy. */
  "task_due_today",
  /** Una tarea venció y sigue sin completarse. */
  "task_overdue",
  // @plantilla-hasta(tareas)
  // @plantilla-desde(finanzas)
  // Finanzas (Extra I). Van a Owner y Admin (sin destinatario concreto).
  /** El trabajo diario venció uno o más gastos. */
  "expense_overdue",
  /** Se generaron gastos «por revisar»: falta cargarles el monto. */
  "expense_review_pending",
  /** Un gasto automático ya pagado cambió su total después de pagado. */
  "expense_auto_changed",
  // @plantilla-hasta(finanzas)
  // @plantilla-desde(comisiones)
  // Comisiones (Extra I). Van a UNA persona concreta (`recipient_id`), nunca a quien hizo el cambio.
  /** Generaste comisiones por una venta (agrupado: una por persona cada 10 minutos). */
  "commission_generated",
  /** El gasto que liquida tus comisiones se pagó. */
  "commission_payout_paid",
  /** Se revirtió un cobro con comisiones ya liquidadas: revisá si corresponde un ajuste. Va a Owner/Admin. */
  "commission_review_needed",
  /** Una comisión quedó sin persona: la del rol ya no está en el equipo (00343). Va a Owner/Admin. */
  "commission_unassigned",
  // @plantilla-hasta(comisiones)
  // @plantilla-desde(servicios)
  // Servicios (Corrida A1; en el catálogo desde Servicios A2, F124). Los escribe la base (`app_servicio.notify`).
  /** Te dejaron a cargo de un servicio. Va SOLO a esa persona. */
  "svc_owner_assigned",
  /** Un servicio quedó a nombre de la persona de respaldo (la elegida no está). Va a Owner/Admin. */
  "svc_owner_fallback",
  /** Se fue del equipo alguien con servicios a cargo. Va a Owner/Admin. */
  "svc_owner_departed",
  /** Se canceló la venta de un servicio ya completado. Va a Owner/Admin. */
  "svc_sale_closed",
  /** Cambió la venta de un servicio: revisarlo. Va al responsable. */
  "svc_sale_changed",
  /** Se canceló una venta que había extendido un servicio. Va a Owner/Admin. */
  "svc_extension_sale_closed",
  /** Se revirtió un pago de un servicio. Va al responsable y a Owner/Admin. */
  "svc_payment_reverted",
  /** Compró una renovación sin servicio anterior. Va a Owner/Admin. */
  "svc_renewal_without_previous",
  /** Un cliente no empezó el Reto a tiempo (`challenge.start_by`, Servicios A3). Va al responsable, una vez. */
  "svc_challenge_start_overdue",
  /** Algo automático del módulo no se pudo hacer (un enganche falló). Va a Owner/Admin. */
  "svc_hook_failed",
  /** Llegó una respuesta de un formulario del camino que no completó ningún paso. Va al responsable. */
  "svc_item_unmatched",
  /** Al unir dos contactos quedaron dos servicios activos del mismo producto. Va a Owner/Admin. */
  "svc_merge_two_services",
  // Servicios A4 (F134). Solo campana por defecto.
  /** Una reunión quedó «Por revisar»: el cliente tiene varios servicios posibles. Va a quien grabó y a los responsables. */
  "call_service_review",
  /** Una reunión de servicio agendada terminó hace 2 horas sin grabación. Va al anfitrión y al responsable. */
  "call_missing_recording",
  /** El analizador dejó propuestas para aprobar. Va al responsable del servicio (o a quien grabó). */
  "call_proposals_pending",
  /** Se aprobó una propuesta de tipo «aviso». Va al responsable del servicio o a quien grabó. */
  "call_note",
  /** Nadie del reparto tenía lugar y el servicio quedó a nombre del respaldo. Va a quien configura Servicios. */
  "svc_capacity_full",
  /** Un estudiante tocó el botón de la invitación para pasarse (00404). Va a quien elige la variante. */
  "svc_upgrade_interest",
  /** Un alumno pidió asistencia a una clase desde el portal (00552, trigger sobre la tarea). Va a quien tiene la tarea. */
  "attendance_requested",
  /** Comunidad del portal (00555): un alumno publicó, comentó, comentó una clase o reportó algo. */
  "portal_post",
  "portal_comment",
  "portal_lesson_comment",
  "portal_report",
  // @plantilla-hasta(servicios)
  // Comentarios (Servicios A4, F132): te mencionaron en una tarea o una reunión. Va a la persona mencionada.
  "mentioned",
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** A que apunta la notificacion. Define el deep-link y el scope en la RLS. */
export type NotificationEntity =
  | "conversation"
  | "channel"
  | "sequence_enrollment"
  | "contact"
  | "draft_queue"
  | "integration"
  /** Un fallo del sistema (solo Owner y Admin): el destino sale de `metadata.area`. */
  | "system"
  | "content_post"
  // @plantilla-desde(disenador)
  /** Diseñador IA: una plantilla (el aviso abre su pestaña Generaciones). */
  | "design_template"
  // @plantilla-hasta(disenador)
  | "booking"
  | "flow"
  | "fathom" // @plantilla-quitar(llamadas)
  | "call" // @plantilla-quitar(llamadas)
  // @plantilla-desde(formularios)
  | "form_submission"
  /** Un reporte de fin de día enviado (el id del formulario viaja en la metadata). */
  | "eod_report"
  /** Un reporte de fin de día para completar (el id es el del formulario). */
  | "eod_form"
  /** Un formulario (el aviso abre su editor). */
  | "form"
  // @plantilla-hasta(formularios)
  /** Un endpoint de webhooks entrantes (el id es el del endpoint).  @plantilla-quitar(webhooks) */
  | "webhook_endpoint" // @plantilla-quitar(webhooks)
  /** Una tarea (el id es el de la tarea).  @plantilla-quitar(tareas) */
  | "task" // @plantilla-quitar(tareas)
  /** Un gasto (el id es el del gasto); sin id apunta a la lista filtrada por `metadata.pill`.  @plantilla-quitar(finanzas) */
  | "expense" // @plantilla-quitar(finanzas)
  /** Una comisión (el id es el de la comisión); abre su ficha.  @plantilla-quitar(comisiones) */
  | "commission" // @plantilla-quitar(comisiones)
  /** Una venta (el id es el de la venta).  @plantilla-quitar(ventas) */
  | "sale" // @plantilla-quitar(ventas)
  /** Un servicio (el id es el del servicio): abre su ficha en Clientes.  @plantilla-quitar(servicios) */
  | "service" // @plantilla-quitar(servicios)
  /** Un post de la comunidad del portal (el id es el post raíz; el programa y el espacio, en la metadata).  @plantilla-quitar(servicios) */
  | "community_post"; // @plantilla-quitar(servicios)

export interface NotificationDefinition {
  type: NotificationType;
  /** Nombre corto del tipo, para agrupar o filtrar. */
  label: string;
  /**
   * Que tan urgente es. Solo cambia el color del punto en la campana: no hay
   * escalamiento ni silenciado en esta fase.
   */
  tone: "info" | "warning" | "success";
  /** Entidad a la que apunta, cuando siempre es la misma. */
  entity?: NotificationEntity;
}

const systemDef = (type: NotificationType, label: string): NotificationDefinition => ({ type, label, tone: "warning", entity: "system" });

/** Los fallos del sistema: todos avisan con el mismo tono y apuntan a `system`. */
const SYSTEM_DEFINITIONS = {
  system_job_failed: systemDef("system_job_failed", "Un trabajo automático falló"),
  meta_ads_sync_failed: systemDef("meta_ads_sync_failed", "No se pudieron traer los anuncios de Meta"),
  meta_capi_failed: systemDef("meta_capi_failed", "Un evento no se pudo mandar a Meta"),
  slack_connection_error: systemDef("slack_connection_error", "Se cortó la conexión con Slack"),
  email_provider_error: systemDef("email_provider_error", "Resend rechaza la clave"),
  zernio_key_error: systemDef("zernio_key_error", "Zernio rechaza la clave"),
  google_business_token_error: systemDef("google_business_token_error", "Una conexión del negocio no se renovó"),
  render_not_configured: systemDef("render_not_configured", "Falta el servicio de render del Diseñador IA"),
  team_connection_lost: systemDef("team_connection_lost", "Se cortó una conexión de alguien del equipo"),
  form_destination_broken: systemDef("form_destination_broken", "Un formulario lleva a un evento apagado"),
} satisfies Partial<Record<NotificationType, NotificationDefinition>>;

export const NOTIFICATION_DEFINITIONS: Record<NotificationType, NotificationDefinition> = {
  ...SYSTEM_DEFINITIONS,
  human_takeover: {
    type: "human_takeover",
    label: "Derivada a una persona",
    tone: "warning",
    entity: "conversation",
  },
  channel_disconnected: {
    type: "channel_disconnected",
    label: "Canal desconectado",
    tone: "warning",
    entity: "channel",
  },
  channel_reconnected: {
    type: "channel_reconnected",
    label: "Canal reconectado",
    tone: "success",
    entity: "channel",
  },
  channel_error: {
    type: "channel_error",
    label: "Problema en un canal",
    tone: "warning",
    entity: "channel",
  },
  channel_access_needed: {
    type: "channel_access_needed",
    label: "Cuenta nueva sin acceso",
    tone: "info",
    entity: "channel",
  },
  sequence_collision: {
    type: "sequence_collision",
    label: "Secuencias en colision",
    tone: "warning",
    entity: "sequence_enrollment",
  },
  /** El agente no pudo responder y el lead puede estar sin respuesta (Fase 3). */
  agent_error: {
    type: "agent_error",
    label: "El agente no pudo responder",
    tone: "warning",
    entity: "conversation",
  },
  /** Se alcanzo un tope de gasto de IA (Fase 3). */
  agent_spend_limit: {
    type: "agent_spend_limit",
    label: "Tope de gasto de IA",
    tone: "warning",
  },
  /** Se paso el porcentaje de aviso de un tope de gasto de IA, sin haber llegado al tope todavia. */
  ai_spend_threshold: {
    type: "ai_spend_threshold",
    label: "Gasto de IA cerca del tope",
    tone: "warning",
  },
  ai_rule_proposed: {
    type: "ai_rule_proposed",
    label: "Regla aprendida para revisar",
    tone: "info",
  },
  ai_proposal_pending: {
    type: "ai_proposal_pending",
    label: "Propuesta de la IA para aprobar",
    tone: "info",
  },
  /** El guardarrail de salida freno un mensaje en envio directo (el lead no lo vio). */
  agent_output_blocked: {
    type: "agent_output_blocked",
    label: "Mensaje bloqueado por guardarrail",
    tone: "warning",
    entity: "conversation",
  },
  /**
   * Borradores por vencer (Bloque 2c, 00072): agregado por persona y corte de
   * la ventana. Los sin asignar van a Owner/Admin.
   */
  draft_window: {
    type: "draft_window",
    label: "Borradores por vencer",
    tone: "warning",
    entity: "draft_queue",
  },
  /** Salud del refresco contra Zernio (F12): sin refresco la verificación queda ciega. */
  refresh_health: {
    type: "refresh_health",
    label: "Fallos en el refresco contra Zernio",
    tone: "warning",
  },
  /**
   * Una integracion necesita atencion (etapa 2, F15): el token vence pronto o
   * se revoco, falta un permiso, o se llego al tope del plan.
   *
   * Es un solo tipo y no cuatro: lo que cambia es el motivo, que va en el
   * texto y en la metadata. Cuatro tipos obligarian a cuatro iconos y cuatro
   * links para llevar siempre al mismo lugar.
   */
  integration_attention: {
    type: "integration_attention",
    label: "Una integracion necesita atencion",
    tone: "warning",
    entity: "integration",
  },
  /**
   * Se lleno el tope diario de emails de marketing o la cuota del plan de Resend (00287, la guardia de entrega).
   *
   * Desde la guardia nada se pierde (lo que falta sale manana), pero quien manda tiene que saber por que su envio
   * va mas lento. Lleva a la tarjeta de Resend, donde se ve el tope y el calentamiento.
   */
  email_quota_reached: {
    type: "email_quota_reached",
    label: "Se lleno el tope de emails del dia",
    tone: "warning",
    entity: "integration",
  },
  /**
   * El freno automatico pauso todo el marketing del negocio: rebotes o quejas por encima del limite (00287). Los
   * transaccionales siguen. Se reanuda a mano desde la tarjeta de Resend.
   */
  email_marketing_paused: {
    type: "email_marketing_paused",
    label: "Se pausaron los emails de marketing",
    tone: "warning",
    entity: "integration",
  },
  /**
   * El asistente no pudo interpretar un mensaje y derivo la conversacion (F10).
   * Es warning y no info: hay un lead esperando respuesta.
   */
  needs_human: {
    type: "needs_human",
    label: "Necesita una persona",
    tone: "warning",
    entity: "conversation",
  },
  /** Alguien pidio revision de una pieza (F37). Va a quien pueda aprobar. */
  content_review_requested: {
    type: "content_review_requested",
    label: "Una pieza espera revision",
    tone: "info",
    entity: "content_post",
  },
  /** La pieza volvio a produccion con un comentario (F37). Va a quien la escribio. */
  content_returned: {
    type: "content_returned",
    label: "Te devolvieron una pieza",
    tone: "warning",
    entity: "content_post",
  },
  /**
   * Una publicacion no salio (F35).
   *
   * Es el aviso mas importante de todo el modulo: sin el, una pieza que
   * fallo a las 3 de la mañana se descubre al otro dia mirando el kanban.
   */
  content_publish_failed: {
    type: "content_publish_failed",
    label: "Una publicacion no salio",
    tone: "warning",
    entity: "content_post",
  },

  content_networks_unscheduled: {
    type: "content_networks_unscheduled",
    label: "Redes desprogramadas",
    tone: "warning",
    entity: "integration",
  },

  /**
   * El copywriter escribe en segundo plano (E6): quien lo pidio puede haberse
   * ido a otra pantalla, asi que el aviso es como se entera de que ya esta.
   */
  content_copy_ready: {
    type: "content_copy_ready",
    label: "El copywriter termino",
    tone: "info",
    entity: "content_post",
  },
  content_copy_failed: {
    type: "content_copy_failed",
    label: "El copywriter no pudo escribir",
    tone: "warning",
    entity: "content_post",
  },
  // @plantilla-desde(disenador)
  design_generation_failed: {
    type: "design_generation_failed",
    label: "Una generación del Diseñador IA no se hizo",
    tone: "warning",
    entity: "design_template",
  },
  // @plantilla-hasta(disenador)
  booking_created: {
    type: "booking_created",
    label: "Agenda nueva",
    tone: "info",
    entity: "booking",
  },
  booking_rescheduled: {
    type: "booking_rescheduled",
    label: "Agenda reagendada",
    tone: "info",
    entity: "booking",
  },
  booking_cancelled: {
    type: "booking_cancelled",
    label: "Agenda cancelada",
    tone: "warning",
    entity: "booking",
  },
  booking_sync_failed: {
    type: "booking_sync_failed",
    label: "Agenda sin sincronizar con Google",
    tone: "warning",
    entity: "booking",
  },
  // @plantilla-desde(llamadas)
  /** La conexion de Fathom dejo de dar acceso: sin reconectar no entran llamadas nuevas. */
  fathom_connection_error: {
    type: "fathom_connection_error",
    label: "Reconectá tu Fathom",
    tone: "warning",
    entity: "fathom",
  },
  /** El tope de gasto de IA dejo llamadas sin analizar. */
  call_analysis_budget: {
    type: "call_analysis_budget",
    label: "Llamadas sin analizar por el tope de gasto",
    tone: "warning",
  },
  call_objection: {
    type: "call_objection",
    label: "Objeción a un análisis de llamada",
    tone: "info",
    entity: "call",
  },
  // @plantilla-hasta(llamadas)
  // @plantilla-desde(formularios)
  /** Una respuesta nueva. No pasa por el motor de flows: llega aunque el contacto esté en "no contactar". */
  form_submitted: {
    type: "form_submitted",
    label: "Nueva respuesta en un formulario",
    tone: "info",
    entity: "form_submission",
  },
  eod_submitted: {
    type: "eod_submitted",
    label: "Reporte de fin de día enviado",
    tone: "info",
    entity: "eod_report",
  },
  eod_reminder: {
    type: "eod_reminder",
    label: "Falta el reporte del día",
    tone: "warning",
    entity: "eod_form",
  },
  form_destination_broken_editor: {
    type: "form_destination_broken_editor",
    label: "Un formulario lleva a un evento apagado",
    tone: "warning",
    entity: "form",
  },
  // @plantilla-hasta(formularios)
  conversation_assigned: { type: "conversation_assigned", label: "Te asignaron una conversación", tone: "info", entity: "conversation" },
  whatsapp_call_missed: { type: "whatsapp_call_missed", label: "Llamada perdida de WhatsApp", tone: "warning", entity: "conversation" },
  // @plantilla-desde(tareas)
  task_assigned: { type: "task_assigned", label: "Te asignaron una tarea", tone: "info", entity: "task" },
  task_follow_added: { type: "task_follow_added", label: "Seguís una tarea", tone: "info", entity: "task" },
  task_changed: { type: "task_changed", label: "Cambió una tarea que seguís", tone: "info", entity: "task" },
  task_unblocked: { type: "task_unblocked", label: "Una tarea quedó libre", tone: "success", entity: "task" },
  task_date_moved: { type: "task_date_moved", label: "Se movió la fecha de una tarea", tone: "warning", entity: "task" },
  task_due_today: { type: "task_due_today", label: "Una tarea vence hoy", tone: "warning", entity: "task" },
  task_overdue: { type: "task_overdue", label: "Una tarea está vencida", tone: "warning", entity: "task" },
  // @plantilla-hasta(tareas)
  // @plantilla-desde(finanzas)
  expense_overdue: { type: "expense_overdue", label: "Gastos vencidos", tone: "warning", entity: "expense" },
  expense_review_pending: { type: "expense_review_pending", label: "Gastos por revisar", tone: "info", entity: "expense" },
  expense_auto_changed: { type: "expense_auto_changed", label: "Un gasto automático cambió después de pagado", tone: "warning", entity: "expense" },
  // @plantilla-hasta(finanzas)
  // @plantilla-desde(comisiones)
  commission_generated: { type: "commission_generated", label: "Generaste comisiones", tone: "success", entity: "commission" },
  commission_payout_paid: { type: "commission_payout_paid", label: "Se pagaron tus comisiones", tone: "success", entity: "commission" },
  commission_review_needed: { type: "commission_review_needed", label: "Un cobro revertido tenía comisiones liquidadas", tone: "warning", entity: "commission" },
  commission_unassigned: { type: "commission_unassigned", label: "Una comisión quedó sin persona", tone: "warning", entity: "sale" },
  // @plantilla-hasta(comisiones)
  // @plantilla-desde(servicios)
  svc_owner_assigned: { type: "svc_owner_assigned", label: "Tenés un servicio a cargo", tone: "info", entity: "service" },
  svc_owner_fallback: { type: "svc_owner_fallback", label: "Servicio a nombre del respaldo", tone: "warning", entity: "service" },
  svc_owner_departed: { type: "svc_owner_departed", label: "Servicios con responsable que ya no está", tone: "warning" },
  svc_sale_closed: { type: "svc_sale_closed", label: "Se canceló la venta de un servicio completado", tone: "warning", entity: "service" },
  svc_sale_changed: { type: "svc_sale_changed", label: "La venta de un servicio cambió", tone: "warning", entity: "service" },
  svc_extension_sale_closed: { type: "svc_extension_sale_closed", label: "Se canceló una venta que extendió un servicio", tone: "warning", entity: "service" },
  svc_payment_reverted: { type: "svc_payment_reverted", label: "Se revirtió un pago de un servicio", tone: "warning", entity: "service" },
  svc_renewal_without_previous: { type: "svc_renewal_without_previous", label: "Renovación sin servicio anterior", tone: "warning" },
  svc_challenge_start_overdue: { type: "svc_challenge_start_overdue", label: "Un cliente no empezó el Reto", tone: "warning", entity: "service" },
  svc_hook_failed: { type: "svc_hook_failed", label: "Algo automático de Servicios no se hizo", tone: "warning" },
  svc_item_unmatched: { type: "svc_item_unmatched", label: "Una respuesta no completó ningún paso", tone: "warning", entity: "form_submission" },
  svc_merge_two_services: { type: "svc_merge_two_services", label: "Dos servicios del mismo producto", tone: "warning", entity: "contact" },
  call_service_review: { type: "call_service_review", label: "Una reunión quedó por revisar", tone: "warning", entity: "call" },
  call_missing_recording: { type: "call_missing_recording", label: "Una reunión terminó sin grabación", tone: "warning", entity: "booking" },
  call_proposals_pending: { type: "call_proposals_pending", label: "Hay propuestas para aprobar", tone: "info", entity: "call" },
  call_note: { type: "call_note", label: "Aviso de una reunión", tone: "info", entity: "call" },
  svc_capacity_full: { type: "svc_capacity_full", label: "Nadie del reparto tenía lugar", tone: "warning", entity: "service" },
  svc_upgrade_interest: { type: "svc_upgrade_interest", label: "Quiere pasarse al programa completo", tone: "success", entity: "service" },
  attendance_requested: { type: "attendance_requested", label: "Un alumno pidió asistencia a una clase", tone: "info", entity: "task" },
  portal_post: { type: "portal_post", label: "Un alumno publicó en la comunidad", tone: "info", entity: "community_post" },
  portal_comment: { type: "portal_comment", label: "Un alumno comentó en la comunidad", tone: "info", entity: "community_post" },
  portal_lesson_comment: { type: "portal_lesson_comment", label: "Un alumno comentó una clase", tone: "info", entity: "community_post" },
  portal_report: { type: "portal_report", label: "Reportaron algo en la comunidad", tone: "warning", entity: "community_post" },
  // @plantilla-hasta(servicios)
  mentioned: { type: "mentioned", label: "Te mencionaron", tone: "info" },
  // @plantilla-desde(webhooks)
  webhook_errors: {
    type: "webhook_errors",
    label: "Un webhook está fallando",
    tone: "warning",
    entity: "webhook_endpoint",
  },
  // @plantilla-hasta(webhooks)
  flow_notice: {
    type: "flow_notice",
    label: "Aviso de una automatización",
    tone: "info",
  },
};

export function isNotificationType(value: string): value is NotificationType {
  return (NOTIFICATION_TYPES as readonly string[]).includes(value);
}

/** El tono de un tipo, con un default para tipos que no conozca esta version. */
export function toneFor(type: string): NotificationDefinition["tone"] {
  return isNotificationType(type) ? NOTIFICATION_DEFINITIONS[type].tone : "info";
}

/** Las áreas de un fallo del sistema y la pantalla donde se arregla cada una. */
export const SYSTEM_AREA_LINKS = {
  integrations: "/dashboard/settings/integrations",
  channels: "/dashboard/channels",
  ads: "/dashboard/anuncios",
  designer: "/dashboard/disenos",
  team: "/dashboard/settings/team",
  forms: "/dashboard/formularios",
} as const;
export type SystemArea = keyof typeof SYSTEM_AREA_LINKS;

// @plantilla-desde(servicios)
const LINK_KEY = /^[a-z0-9_]{1,40}$/;
const LINK_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** El link de un post de la comunidad del portal: sin programa, la lista de programas. */
function communityPostLink(entityId: string | null, metadata?: Record<string, unknown> | null): string {
  const productId = metadata?.product_id;
  if (typeof productId !== "string" || !LINK_UUID.test(productId)) return "/dashboard/portal";
  const params = new URLSearchParams({ tab: "comunidad" });
  const community = metadata?.community_key;
  if (typeof community === "string" && LINK_KEY.test(community)) params.set("comunidad", community);
  const item = metadata?.program_item_id;
  const space = metadata?.space_key;
  if (typeof item === "string" && LINK_UUID.test(item)) params.set("clase", item);
  else if (typeof space === "string" && LINK_KEY.test(space)) params.set("espacio", space);
  if (entityId && LINK_UUID.test(entityId)) params.set("post", entityId);
  return `/dashboard/portal/${productId}?${params.toString()}`;
}
// @plantilla-hasta(servicios)

function systemAreaLink(area: unknown): string {
  return typeof area === "string" && Object.hasOwn(SYSTEM_AREA_LINKS, area)
    ? SYSTEM_AREA_LINKS[area as SystemArea]
    : SYSTEM_AREA_LINKS.integrations;
}

/**
 * A donde lleva hacer clic en la notificacion.
 *
 * Devuelve null cuando no hay a donde ir: la campana la muestra igual, sin
 * link, en vez de llevar a una pantalla vacia o a un 404.
 */
export function linkFor(
  entityType: string | null,
  entityId: string | null,
  metadata?: Record<string, unknown> | null,
): string | null {
  if (!entityType) return null;

  switch (entityType) {
    case "conversation":
      return entityId ? `/dashboard/inbox?c=${entityId}` : "/dashboard/inbox";

    case "channel":
      // Una cuenta nueva que algunos roles no ven se resuelve en Roles (00249).
      return metadata?.target === "roles" ? "/dashboard/settings/roles" : "/dashboard/channels";

    case "sequence_enrollment": {
      // La inscripcion no tiene pantalla propia: se va a la secuencia, que es
      // donde esta el aviso de colision y los botones para resolverla.
      const sequenceId = metadata?.sequence_id;
      return typeof sequenceId === "string"
        ? `/dashboard/sequences/${sequenceId}`
        : "/dashboard/sequences";
    }

    case "contact":
      return entityId ? `/dashboard/contacts/${entityId}` : "/dashboard/contacts";

    // Etapa 4: la agenda se abre en su panel de detalle.
    case "booking":
      return entityId ? `/dashboard/agenda?agenda=${entityId}` : "/dashboard/agenda";

    // El flujo que no pudo mandar: se abre en el editor.
    case "flow":
      return entityId ? `/dashboard/flows/${entityId}` : "/dashboard/flows";

    // @plantilla-desde(llamadas)
    // Llamadas: la conexion de Fathom se arregla en su pantalla (la ve cualquier
    // miembro; Integraciones es solo de admins), y una llamada abre su ficha.
    case "fathom":
      return "/dashboard/llamadas/mi-fathom";

    case "call":
      // Una mención abre la pestaña Actividad (Servicios A4, F145).
      if (!entityId) return "/dashboard/llamadas";
      return metadata?.comment_id ? `/dashboard/llamadas/${entityId}?tab=actividad` : `/dashboard/llamadas/${entityId}`;
    // @plantilla-hasta(llamadas)

    // @plantilla-desde(formularios)
    // Reportes de fin de día: el enviado abre su detalle; el que falta, la pantalla para completarlo.
    case "eod_report": {
      const formId = metadata?.form_id;
      if (typeof formId !== "string") return "/dashboard/eod";
      return entityId ? `/dashboard/formularios/${formId}/reportes/${entityId}` : `/dashboard/formularios/${formId}/reportes`;
    }

    case "eod_form":
      return entityId ? `/dashboard/eod/${entityId}` : "/dashboard/eod";
    case "form":
      return entityId ? `/dashboard/formularios/${entityId}?tab=campos` : "/dashboard/formularios";
    // @plantilla-hasta(formularios)

    // @plantilla-desde(finanzas)
    // Finanzas: un gasto abre su ficha; un aviso agrupado, la lista filtrada por la pastilla que corresponda.
    case "expense": {
      if (entityId) return `/dashboard/finanzas/gastos/${entityId}`;
      const pill = metadata?.pill;
      return typeof pill === "string" ? `/dashboard/finanzas/gastos?pastilla=${encodeURIComponent(pill)}` : "/dashboard/finanzas/gastos";
    }
    // @plantilla-hasta(finanzas)

    // @plantilla-desde(comisiones)
    // Comisiones: una comisión abre su ficha; un aviso de una venta, la lista filtrada por esa venta.
    case "commission": {
      if (entityId) return `/dashboard/finanzas/comisiones?commission=${entityId}`;
      // El aviso de que se pagó un gasto de liquidación con varias comisiones: la lista de ese gasto.
      const expenseId = metadata?.expense_id;
      if (typeof expenseId === "string") return `/dashboard/finanzas/comisiones?gasto=${encodeURIComponent(expenseId)}`;
      const saleId = metadata?.sale_id;
      return typeof saleId === "string" ? `/dashboard/finanzas/comisiones?venta=${encodeURIComponent(saleId)}` : "/dashboard/finanzas/comisiones";
    }
    // @plantilla-hasta(comisiones)

    // @plantilla-desde(ventas)
    case "sale":
      return entityId ? `/dashboard/ventas/${entityId}` : "/dashboard/ventas";
    // @plantilla-hasta(ventas)

    // @plantilla-desde(servicios)
    // Servicios: la ficha del servicio, en modal encima de Clientes (Servicios A2).
    case "service":
      return entityId ? `/dashboard/clientes?servicio=${encodeURIComponent(entityId)}` : "/dashboard/clientes";

    // La comunidad del portal: el programa, en su comunidad y su espacio (o la clase), bajando hasta el post (00555).
    case "community_post":
      return communityPostLink(entityId, metadata);
    // @plantilla-hasta(servicios)

    // @plantilla-desde(tareas)
    // Tareas: abre la tarea en su drawer.
    case "task":
      // Una mención abre la pestaña Comentarios del panel (Servicios A4, F156).
      if (!entityId) return "/dashboard/tareas";
      return metadata?.comment_id ? `/dashboard/tareas?task=${entityId}&panel=comentarios` : `/dashboard/tareas?task=${entityId}`;
    // @plantilla-hasta(tareas)

    // @plantilla-desde(webhooks)
    // Webhooks entrantes: el historial del endpoint que falla.
    case "webhook_endpoint":
      return entityId ? `/dashboard/settings/integrations/webhooks/${entityId}` : "/dashboard/settings/integrations/webhooks";
    // @plantilla-hasta(webhooks)

    // @plantilla-desde(formularios)
    // Formularios: la respuesta abre su detalle (necesita el id del formulario, que viaja en la metadata).
    case "form_submission": {
      const formId = metadata?.form_id;
      if (typeof formId !== "string") return "/dashboard/formularios";
      return entityId ? `/dashboard/formularios/${formId}/respuestas/${entityId}` : `/dashboard/formularios/${formId}/respuestas`;
    }
    // @plantilla-hasta(formularios)

    case "integration":
      // Todas llevan a la pantalla de integraciones, con el filtro puesto:
      // desde ahi se reconecta, que es lo unico que se puede hacer.
      return "/dashboard/settings/integrations";

    // Fallos del sistema: la pantalla donde se arregla, según el área que viaja en la metadata.
    case "system":
      // Un formulario con «Destino roto» abre su editor (el resto, la pantalla del área).
      if (metadata?.area === "forms" && typeof metadata.form_id === "string") return `/dashboard/formularios/${metadata.form_id}?tab=campos`;
      return systemAreaLink(metadata?.area);

    // @plantilla-desde(disenador)
    // Diseñador IA: la pestaña Generaciones de la plantilla, con el filtro de fallidas.
    case "design_template":
      return entityId ? `/dashboard/disenos/t/${entityId}?tab=generaciones&estado=fallidas` : "/dashboard/disenos?tab=plantillas";
    // @plantilla-hasta(disenador)

    case "content_post":
      return entityId
        ? drawerHref(new URLSearchParams(), { kind: "piece", id: entityId })
        : "/dashboard/content";

    case "draft_queue":
      // Avisos de ventana: a la cola, filtrada por los que estan por vencer.
      return metadata?.unassigned === true
        ? "/dashboard/drafts?quien=sin-asignar&ventana=por-vencer"
        : "/dashboard/drafts?ventana=por-vencer";

    default:
      return null;
  }
}

/** "hace 5 minutos", "ayer". Para la lista de la campana. */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";

  const seconds = Math.floor((now.getTime() - then) / 1000);

  if (seconds < 60) return "recien";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `hace ${minutes} ${minutes === 1 ? "minuto" : "minutos"}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} ${hours === 1 ? "hora" : "horas"}`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "ayer";
  if (days < 30) return `hace ${days} dias`;
  const months = Math.floor(days / 30);
  if (months < 12) return `hace ${months} ${months === 1 ? "mes" : "meses"}`;
  return `hace mas de un ano`;
}
