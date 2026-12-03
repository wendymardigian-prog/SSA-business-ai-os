/**
 * El catalogo de disparadores que ve una persona (auditoria de automatizaciones, oct 2026). Puro: lo usan el
 * selector de disparador, el panel, el nodo del lienzo y la lista de automatizaciones (el registro del motor no se
 * puede importar en el navegador).
 *
 * Es UNA lista: antes estaban el array del panel, las etiquetas en ingles del nodo (que cubrian 7 de 34 tipos y
 * mostraban el id crudo del resto) y el "Keyword Trigger" de la paleta. `registry/consistency.test.ts` exige que
 * diga exactamente lo mismo que el registro y que el CHECK de `triggers.type` en la base.
 */

import type { TriggerType } from "@/lib/types/database";
import { presetFor, SALES_PRESETS } from "@/lib/sales/automation/presets"; // @plantilla-quitar(ventas)
import { triggerConfigDefaults } from "./trigger-defaults";

export type TriggerGroupKey =
  | "mensajes"
  | "comentarios"
  | "contactos"
  | "agenda"
  | "formularios" // @plantilla-quitar(formularios)
  | "ventas" // @plantilla-quitar(ventas)
  | "tareas" // @plantilla-quitar(tareas)
  | "llamadas" // @plantilla-quitar(llamadas)
  | "webhooks" // @plantilla-quitar(webhooks)
  | "grupos_whatsapp"
  | "fecha_hora"
  | "servicios" // @plantilla-quitar(servicios)
  | "equipo"; // @plantilla-quitar(formularios)

export const TRIGGER_GROUPS: ReadonlyArray<{ key: TriggerGroupKey; label: string }> = [
  { key: "mensajes", label: "Mensajes" },
  { key: "comentarios", label: "Comentarios" },
  { key: "contactos", label: "Contactos y CRM" },
  { key: "agenda", label: "Agenda" },
  { key: "formularios", label: "Formularios" }, // @plantilla-quitar(formularios)
  { key: "ventas", label: "Ventas y pagos" }, // @plantilla-quitar(ventas)
  { key: "tareas", label: "Tareas" }, // @plantilla-quitar(tareas)
  { key: "llamadas", label: "Llamadas" }, // @plantilla-quitar(llamadas)
  { key: "webhooks", label: "Webhooks" }, // @plantilla-quitar(webhooks)
  { key: "grupos_whatsapp", label: "Grupos de WhatsApp" },
  { key: "fecha_hora", label: "Fecha y hora" },
  { key: "servicios", label: "Servicios y portal" }, // @plantilla-quitar(servicios)
  { key: "equipo", label: "Equipo" }, // @plantilla-quitar(formularios)
];

export interface TriggerCatalogEntry {
  type: TriggerType;
  label: string;
  description: string;
  group: TriggerGroupKey;
  /** Otras palabras con las que alguien lo buscaria. */
  synonyms?: string[];
}

export const TRIGGER_CATALOG: readonly TriggerCatalogEntry[] = [
  { type: "keyword", label: "Palabra clave", description: "Cuando el lead escribe una palabra o frase que coincide", group: "mensajes", synonyms: ["keyword", "dm", "mensaje", "chat", "whatsapp", "instagram"] },
  { type: "welcome", label: "Primer mensaje", description: "La primera vez que el lead escribe", group: "mensajes", synonyms: ["bienvenida", "nuevo"] },
  { type: "default", label: "Respuesta por defecto", description: "Cuando ningún otro disparador de mensaje coincide", group: "mensajes", synonyms: ["fallback", "ninguno"] },
  { type: "postback", label: "Clic en un botón", description: "Cuando el lead toca un botón de un mensaje (Instagram)", group: "mensajes", synonyms: ["boton", "postback"] },
  { type: "quick_reply", label: "Respuesta rápida", description: "Cuando el lead toca una respuesta rápida (Instagram)", group: "mensajes", synonyms: ["opcion"] },
  { type: "inactivity", label: "Inactividad", description: "Cuando pasan X horas o días sin que el lead conteste", group: "mensajes", synonyms: ["sin respuesta", "seguimiento"] },
  { type: "email_received", label: "Email recibido", description: "Cuando entra un correo a la dirección del negocio", group: "mensajes", synonyms: ["correo", "mail"] },
  { type: "comment_keyword", label: "Palabra clave en un comentario", description: "Cuando alguien comenta una publicación con una palabra clave", group: "comentarios", synonyms: ["comentario", "post", "publicacion"] },
  { type: "new_contact", label: "Contacto nuevo", description: "Cuando se crea un contacto, venga de donde venga (mensaje, importación o alta manual)", group: "contactos", synonyms: ["lead nuevo", "alta"] },
  { type: "crm_event", label: "Evento del CRM", description: "Cuando cambia algo del contacto: una etiqueta, un campo, el estado, el setter o el vendedor", group: "contactos", synonyms: ["tag", "etiqueta", "campo", "estado", "setter", "vendedor"] },
  { type: "booking_created", label: "Se agendó una reunión", description: "Cuando alguien agenda: por el link, a mano, por el embed o por el agente", group: "agenda", synonyms: ["reunion", "cita", "agenda", "llamada"] },
  { type: "booking_rescheduled", label: "Se cambió la fecha de una reunión", description: "Cuando una reunión se mueve a otro horario", group: "agenda", synonyms: ["reagendar"] },
  { type: "booking_cancelled", label: "Se canceló una reunión", description: "Cuando se cancela una reunión", group: "agenda" },
  { type: "booking_updated", label: "Se editó una reunión", description: "Cuando cambia la ubicación o las notas", group: "agenda" },
  { type: "booking_ended", label: "Terminó una reunión", description: "Cuando pasa la hora de fin y la reunión no quedó cancelada", group: "agenda" },
  { type: "booking_status_changed", label: "Cambió el estado de una reunión", description: "Cuando la reunión pasa a otro estado (no se presentó, venta, seguimiento…)", group: "agenda", synonyms: ["no show"] },
  { type: "booking_before_start", label: "Antes de una reunión", description: "Un recordatorio antes de la hora de inicio", group: "agenda", synonyms: ["recordatorio"] },
  { type: "booking_after_end", label: "Después de una reunión", description: "Un seguimiento después de la hora de fin", group: "agenda", synonyms: ["seguimiento"] },
  { type: "booking_after_created", label: "Después de agendar", description: "Un mensaje un rato después de que agendaron", group: "agenda" },
  { type: "form_submitted", label: "Se envió un formulario", description: "Cuando alguien envía un formulario personalizado", group: "formularios", synonyms: ["form"] }, // @plantilla-quitar(formularios)
  { type: "survey_answered", label: "Se respondió una encuesta", description: "Cuando alguien responde una encuesta, con su puntaje", group: "formularios", synonyms: ["nps"] }, // @plantilla-quitar(formularios)
  { type: "contract_signed", label: "Se firmó un contrato", description: "Cuando alguien firma un contrato", group: "formularios", synonyms: ["firma"] }, // @plantilla-quitar(formularios)
  { type: "form_abandoned", label: "Formulario sin terminar", description: "Cuando alguien empieza un formulario, deja su email o teléfono y no lo envía", group: "formularios", synonyms: ["abandono", "incompleto", "recuperar"] }, // @plantilla-quitar(formularios)
  { type: "sale_created", label: "Venta creada", description: "Cuando se carga una venta nueva", group: "ventas" }, // @plantilla-quitar(ventas)
  { type: "sale_status_changed", label: "Cambió el estado de la venta", description: "Cuando una venta pasa a otro estado (cancelada, pagada, con mora…)", group: "ventas" }, // @plantilla-quitar(ventas)
  { type: "payment_created", label: "Pago creado", description: "Cuando se crea un pago: programado, cobrado o un reembolso", group: "ventas" }, // @plantilla-quitar(ventas)
  { type: "payment_status_changed", label: "Cambió el estado del pago", description: "Cuando un pago pasa a cobrado, moroso, incobrable…", group: "ventas" }, // @plantilla-quitar(ventas)
  { type: "payment_before_due", label: "Antes de un vencimiento", description: "Un recordatorio X días antes de que venza un pago", group: "ventas" }, // @plantilla-quitar(ventas)
  { type: "payment_after_due", label: "Después de un vencimiento impago", description: "Un aviso X días después del vencimiento si el pago sigue sin cobrarse", group: "ventas" }, // @plantilla-quitar(ventas)
  { type: "affiliate_lead_created", label: "Un afiliado trajo un lead", description: "Cuando un contacto queda asignado a un afiliado por su link", group: "ventas", synonyms: ["afiliado", "referido", "link"] }, // @plantilla-quitar(ventas)
  { type: "affiliate_sale_created", label: "Venta de un afiliado", description: "Cuando una venta queda con un afiliado", group: "ventas", synonyms: ["afiliado", "referido", "comision"] }, // @plantilla-quitar(ventas)
  { type: "affiliate_assignment_expired", label: "Venció la asignación de un afiliado", description: "Cuando un contacto deja de estar asignado a su afiliado (una vez por vencimiento)", group: "ventas", synonyms: ["afiliado", "referido", "vencio"] }, // @plantilla-quitar(ventas)
  { type: "task_completed", label: "Se completó una tarea", description: "Cuando alguien completa una tarea. Si la tarea no tiene contacto, corre sin contacto", group: "tareas" }, // @plantilla-quitar(tareas)
  { type: "task_overdue", label: "Una tarea quedó vencida", description: "Cuando una tarea vence sin completarse (una vez por vencimiento)", group: "tareas" }, // @plantilla-quitar(tareas)
  { type: "call_analyzed", label: "Se analizó una llamada", description: "Cuando una llamada con contacto queda analizada (nueva o regenerada)", group: "llamadas", synonyms: ["fathom"] }, // @plantilla-quitar(llamadas)
  { type: "call_linked", label: "Se vinculó una llamada", description: "Cuando una llamada se vincula a un contacto, sola o a mano", group: "llamadas", synonyms: ["fathom"] }, // @plantilla-quitar(llamadas)
  { type: "webhook_received", label: "Webhook recibido", description: "Cuando un formulario externo (Typeform, Tally, Framer…) manda datos a tu URL. Arranca sin contacto", group: "webhooks", synonyms: ["api", "zapier", "make", "typeform", "tally"] }, // @plantilla-quitar(webhooks)
  { type: "whatsapp_group_joined", label: "Se unió a un grupo de WhatsApp", description: "Cuando alguien entra a un grupo activado (por link o porque lo sumaron). Corre sobre el contacto", group: "grupos_whatsapp", synonyms: ["grupo", "comunidad", "whatsapp", "miembro", "entro"] },
  { type: "whatsapp_group_reaction", label: "Reaccionó a un mensaje de un grupo", description: "Cuando alguien reacciona con un emoji a un mensaje de un grupo activado", group: "grupos_whatsapp", synonyms: ["grupo", "reaccion", "emoji", "whatsapp"] },
  { type: "whatsapp_group_poll_vote", label: "Votó en una encuesta de un grupo", description: "Cuando alguien elige una opción (o cualquiera) en una encuesta de un grupo activado", group: "grupos_whatsapp", synonyms: ["grupo", "encuesta", "voto", "opcion", "whatsapp"] },
  { type: "scheduled_time", label: "En una fecha y hora", description: "Arranca solo el día y la hora que elijas, una vez o repetido. Sin contacto: para mandar una encuesta a un grupo, avisar al equipo...", group: "fecha_hora", synonyms: ["programar", "programado", "agendar", "fecha", "hora", "dia", "semana", "mes", "repetir", "recurrente", "cron", "encuesta", "grupo"] },
  { type: "service_created", label: "Se creó un servicio", description: "Cuando nace un servicio, solo al cobrar o a mano", group: "servicios", synonyms: ["servicio", "cliente", "estudiante"] }, // @plantilla-quitar(servicios)
  { type: "service_started", label: "Empezó un servicio", description: "El día de la fecha de inicio del servicio", group: "servicios", synonyms: ["servicio", "cliente", "estudiante"] }, // @plantilla-quitar(servicios)
  { type: "service_ending_soon", label: "Un servicio está por terminar", description: "N días antes de la fecha de fin", group: "servicios", synonyms: ["servicio", "cliente", "estudiante"] }, // @plantilla-quitar(servicios)
  { type: "service_relative", label: "Días u horas antes o después de…", description: "Del inicio, el fin o la creación del servicio, de una fase o de completar un paso", group: "servicios", synonyms: ["servicio", "cliente", "estudiante", "dias", "horas", "antes", "despues", "recordatorio"] }, // @plantilla-quitar(servicios)
  { type: "service_phase_periodic", label: "Cada N días en una fase", description: "Mientras el servicio esté en esa fase (sin contar las pausas)", group: "servicios", synonyms: ["servicio", "cliente", "estudiante", "cada", "periodico", "semanal", "seguimiento"] }, // @plantilla-quitar(servicios)
  { type: "service_metric_reached", label: "Una cifra del estudiante llega a…", description: "Sus puntos, su facturación cargada o sus proyectos reales en el programa llegan a un número", group: "servicios", synonyms: ["cifra", "puntos", "facturacion", "facturación", "proyectos", "meta", "hito", "objetivo", "estudiante"] }, // @plantilla-quitar(servicios)
  { type: "service_status_changed", label: "Cambió el estado de un servicio", description: "Activo, pausado, completado, cancelado o renovado", group: "servicios", synonyms: ["servicio", "cliente", "estudiante"] }, // @plantilla-quitar(servicios)
  { type: "service_extended", label: "Se extendió un servicio", description: "Cuando se corre la fecha de fin", group: "servicios", synonyms: ["servicio", "cliente", "estudiante"] }, // @plantilla-quitar(servicios)
  { type: "service_paused", label: "Se pausó un servicio", description: "Cuando se pausa", group: "servicios", synonyms: ["servicio", "cliente", "estudiante"] }, // @plantilla-quitar(servicios)
  { type: "service_resumed", label: "Se reanudó un servicio", description: "Cuando se reanuda", group: "servicios", synonyms: ["servicio", "cliente", "estudiante"] }, // @plantilla-quitar(servicios)
  { type: "service_phase_started", label: "Empezó una fase del camino", description: "Al abrirse una fase", group: "servicios", synonyms: ["servicio", "cliente", "estudiante"] }, // @plantilla-quitar(servicios)
  { type: "service_phase_completed", label: "Terminó una fase del camino", description: "Al cerrarse una fase", group: "servicios", synonyms: ["servicio", "cliente", "estudiante"] }, // @plantilla-quitar(servicios)
  { type: "service_item_completed", label: "Se completó un paso del camino", description: "Cuando un paso queda completo", group: "servicios", synonyms: ["servicio", "cliente", "estudiante"] }, // @plantilla-quitar(servicios)
  { type: "service_item_overdue", label: "Se venció un paso del camino", description: "Cuando un paso pasa su fecha", group: "servicios", synonyms: ["servicio", "cliente", "estudiante"] }, // @plantilla-quitar(servicios)
  { type: "service_light_changed", label: "Cambió el semáforo de un servicio", description: "Cuando cambia el color", group: "servicios", synonyms: ["servicio", "cliente", "estudiante"] }, // @plantilla-quitar(servicios)
  { type: "program_lesson_completed", label: "Completó una clase", description: "Cuando un estudiante termina una clase del programa", group: "servicios", synonyms: ["programa", "clase", "modulo", "estudiante"] }, // @plantilla-quitar(servicios)
  { type: "program_module_completed", label: "Completó un módulo", description: "Cuando un estudiante termina un módulo", group: "servicios", synonyms: ["programa", "clase", "modulo", "estudiante"] }, // @plantilla-quitar(servicios)
  { type: "quiz_passed", label: "Aprobó una evaluación", description: "Cuando aprueba una evaluación automática", group: "servicios", synonyms: ["evaluacion", "examen", "nota"] }, // @plantilla-quitar(servicios)
  { type: "quiz_failed", label: "No aprobó una evaluación", description: "Cuando no llega a la nota", group: "servicios", synonyms: ["evaluacion", "examen", "nota"] }, // @plantilla-quitar(servicios)
  { type: "task_submission_received", label: "Entregó una actividad", description: "Cuando llega una entrega", group: "servicios", synonyms: ["actividad", "entrega"] }, // @plantilla-quitar(servicios)
  { type: "task_submission_reviewed", label: "Se revisó una actividad", description: "Cuando el equipo la revisa o la califica", group: "servicios", synonyms: ["actividad", "entrega"] }, // @plantilla-quitar(servicios)
  { type: "live_session_missed", label: "Faltó a una clase en vivo", description: "Al cerrarse la ventana de asistencia sin asistencia", group: "servicios", synonyms: ["clase en vivo", "asistencia"] }, // @plantilla-quitar(servicios)
  { type: "challenge_started", label: "Empezó el Reto", description: "Cuando se abre la fase Reto", group: "servicios", synonyms: ["reto", "entrega"] }, // @plantilla-quitar(servicios)
  { type: "challenge_occurrence_due_soon", label: "Se acerca una entrega del Reto", description: "Antes de que venza una repetición", group: "servicios", synonyms: ["reto", "entrega"] }, // @plantilla-quitar(servicios)
  { type: "challenge_occurrence_overdue", label: "Se venció una entrega del Reto", description: "Cuando una repetición vence sin entregar", group: "servicios", synonyms: ["reto", "entrega"] }, // @plantilla-quitar(servicios)
  { type: "challenge_completed", label: "Terminó el Reto", description: "Cuando se cierra la fase Reto", group: "servicios", synonyms: ["reto", "entrega"] }, // @plantilla-quitar(servicios)
  { type: "points_level_up", label: "Subió de nivel", description: "Cuando sus puntos lo llevan al nivel siguiente", group: "servicios", synonyms: ["puntos", "nivel"] }, // @plantilla-quitar(servicios)
  { type: "service_upgrade_interest", label: "Tocó la invitación para pasarse", description: "Desde un módulo que su variante no incluye (una vez cada 7 días)", group: "servicios", synonyms: ["upgrade", "pasarse", "invitación", "módulo", "lite"] }, // @plantilla-quitar(servicios)
  { type: "certificate_issued", label: "Se emitió un certificado", description: "Cuando se genera el certificado del servicio", group: "servicios", synonyms: ["certificado", "diploma"] }, // @plantilla-quitar(servicios)
  { type: "portal_access_expiring", label: "Un acceso al portal está por vencer", description: "Antes de que venza un acceso", group: "servicios", synonyms: ["portal", "acceso"] }, // @plantilla-quitar(servicios)
  { type: "portal_access_expired", label: "Venció un acceso al portal", description: "Cuando un acceso llega a su fin", group: "servicios", synonyms: ["portal", "acceso"] }, // @plantilla-quitar(servicios)
  { type: "daily_agenda", label: "Agenda del día de cada persona", description: "A la hora que elijas, le corre una vez a cada persona del equipo que tiene reuniones ese día (hoy o mañana), con su lista armada. Para mandarle a cada closer su agenda por WhatsApp", group: "equipo", synonyms: ["agenda", "reuniones", "llamadas", "closer", "setter", "resumen", "diario", "dia", "mañana", "hoy", "equipo", "whatsapp"] },
  { type: "eod_submitted", label: "Se envió un reporte de fin de día", description: "Cuando alguien del equipo envía su reporte del día. Es sobre la persona, sin contacto", group: "equipo", synonyms: ["eod", "reporte"] }, // @plantilla-quitar(formularios)
];

const BY_TYPE = new Map<string, TriggerCatalogEntry>(TRIGGER_CATALOG.map((e) => [e.type, e]));

export function triggerEntry(type: string | null | undefined): TriggerCatalogEntry | undefined {
  return type ? BY_TYPE.get(type) : undefined;
}

/** Una opcion del selector: un tipo, o un atajo (un tipo + la configuracion que deja elegida). */
export interface TriggerChoice {
  key: string;
  type: TriggerType;
  label: string;
  description: string;
  group: TriggerGroupKey;
  synonyms: string[];
  /** Lo que la opcion deja elegido ademas de los valores por defecto del tipo. */
  config: Record<string, unknown>;
}

/** Las opciones del selector, en el orden de los grupos (con sus atajos, si los hay). */
export function triggerChoices(): TriggerChoice[] {
  const out: TriggerChoice[] = [];
  for (const group of TRIGGER_GROUPS) {
    // @plantilla-desde(ventas)
    if (group.key === "ventas") {
      for (const preset of SALES_PRESETS) {
        out.push({ key: `sales:${preset.key}`, type: preset.type, label: preset.label, description: preset.description, group: "ventas", synonyms: ["venta", "pago", "cobro"], config: preset.config });
      }
      continue;
    }
    // @plantilla-hasta(ventas)
    for (const entry of TRIGGER_CATALOG.filter((e) => e.group === group.key)) {
      out.push({ key: entry.type, type: entry.type, label: entry.label, description: entry.description, group: entry.group, synonyms: entry.synonyms ?? [], config: {} });
    }
  }
  return out;
}

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** El buscador del selector: por nombre, descripcion, grupo y sinonimos; todas las palabras tienen que estar. */
export function filterTriggerChoices(choices: TriggerChoice[], query: string): TriggerChoice[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return choices;
  return choices.filter((choice) => {
    const group = TRIGGER_GROUPS.find((g) => g.key === choice.group)?.label ?? "";
    const haystack = fold([choice.label, choice.description, group, ...choice.synonyms].join(" "));
    return words.every((w) => haystack.includes(w));
  });
}

/** Las claves del nodo disparador que no son configuracion. */
const NODE_KEYS = new Set(["label", "triggerType"]);

/** Si el disparador ya tiene algo configurado (cambiarlo lo perderia y conviene avisar). */
export function hasTriggerConfig(data: Record<string, unknown> | null | undefined): boolean {
  if (!data) return false;
  return Object.entries(data).some(([key, value]) => {
    if (NODE_KEYS.has(key) || value === undefined || value === null || value === "" || value === false) return false;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === "object") return Object.keys(value as object).length > 0;
    return true;
  });
}

/**
 * Los datos del nodo al elegir una opcion: el tipo, sus valores por defecto (los que el panel muestra) y lo que deja
 * elegido el atajo. Lo del disparador anterior NO se arrastra (era de otro tipo); el nombre del paso si.
 */
export function applyTriggerChoice(current: Record<string, unknown> | null | undefined, choice: TriggerChoice): Record<string, unknown> {
  const label = typeof current?.label === "string" ? { label: current.label } : {};
  const keywords = choice.type === "keyword" || choice.type === "comment_keyword" ? { keywords: [] } : {};
  const dueDefaults = choice.type === "payment_before_due" || choice.type === "payment_after_due" ? { offset_days: 3, at_time: "09:00" } : {}; // @plantilla-quitar(ventas)
  // @plantilla-sin(ventas): const dueDefaults = {};
  return { ...label, triggerType: choice.type, ...keywords, ...triggerConfigDefaults(choice.type), ...dueDefaults, ...choice.config };
}

/** El tipo elegido: `null` si todavia no se eligio. Un nodo viejo sin la clave se lee como palabra clave. */
export function chosenType(data: Record<string, unknown> | null | undefined): string | null {
  if (!data || !("triggerType" in data) || data.triggerType === undefined) return "keyword";
  return typeof data.triggerType === "string" && data.triggerType.trim() ? data.triggerType : null;
}

/** Como se llama el disparador elegido, para el nodo del lienzo y el panel. */
export function triggerDisplayLabel(data: Record<string, unknown> | null | undefined): string {
  const type = chosenType(data);
  if (!type) return "Elegí cómo arranca";
  const preset = presetFor(type, data); // @plantilla-quitar(ventas)
  if (preset) return preset.label; // @plantilla-quitar(ventas)
  return triggerEntry(type)?.label ?? type;
}

/** La opcion del selector que corresponde a lo guardado (para marcarla): el atajo, o el tipo. */
export function choiceKeyFor(data: Record<string, unknown> | null | undefined): string | null {
  const type = chosenType(data);
  if (!type) return null;
  const preset = presetFor(type, data); // @plantilla-quitar(ventas)
  return preset ? `sales:${preset.key}` : type; // @plantilla-quitar(ventas)
  // @plantilla-sin(ventas): return type;
}
