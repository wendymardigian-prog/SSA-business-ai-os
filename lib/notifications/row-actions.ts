/**
 * Lo que se puede hacer desde cada aviso de la pantalla de Notificaciones: los botones «Abrir …» (lo que el aviso
 * nombra y, si lo hay, su contacto), el pedido de asistencia (Confirmar / Rechazar) y «No avisarme más» de un
 * formulario. PURO: lo que no se sabe (el contacto de una reunión, si la tarea es un pedido) lo trae
 * `lib/notifications/related.ts` con la sesión de quien mira, y acá solo se arma.
 */
import { linkFor } from "@/lib/notifications/types";

/** Lo que se cargó de cada aviso de la página. Sin dato: el botón no se dibuja (nunca se inventa un link). */
export interface NotificationRelated {
  /** El contacto del registro al que apunta, solo si quien mira puede verlo. */
  contactId?: string | null;
  /** Un pedido de asistencia del portal todavía abierto, solo si quien mira puede marcar asistencias. */
  attendance?: AttendanceRequest | null;
  /** El formulario de una respuesta, solo si quien mira puede administrar formularios («No avisarme más»). */
  muteFormId?: string | null;
}

export interface AttendanceRequest {
  taskId: string;
  contactId: string;
  sessionId: string;
  occursOn: string;
}

export interface NotificationLink {
  key: string;
  label: string;
  href: string;
}

/** Cómo se llama el botón que abre lo que el aviso nombra. */
const OPEN_LABELS: Record<string, string> = {
  conversation: "Abrir chat",
  channel: "Abrir canales",
  sequence_enrollment: "Abrir secuencia",
  contact: "Abrir contacto",
  booking: "Abrir reunión",
  flow: "Abrir automatización",
  fathom: "Abrir Mi Fathom",
  call: "Abrir grabación",
  eod_report: "Abrir reporte",
  eod_form: "Completar reporte",
  form: "Abrir formulario",
  form_submission: "Abrir respuesta",
  expense: "Abrir gasto",
  commission: "Abrir comisión",
  sale: "Abrir venta",
  service: "Abrir servicio",
  task: "Abrir tarea",
  webhook_endpoint: "Abrir webhook",
  integration: "Abrir integraciones",
  system: "Ver dónde se arregla",
  design_template: "Abrir plantilla",
  content_post: "Abrir pieza",
  draft_queue: "Abrir borradores",
  community_post: "Abrir post",
};

export function openLabel(entityType: string | null): string {
  return (entityType && OPEN_LABELS[entityType]) || "Abrir";
}

/**
 * Los botones «Abrir …» de un aviso: primero lo que nombra (el mismo destino que el clic en la fila) y después su
 * contacto, si se conoce y no es lo mismo. Sin destino, ninguno.
 */
export function notificationLinks(
  item: { entityType: string | null; entityId: string | null; metadata: Record<string, unknown> | null },
  related: NotificationRelated | undefined,
): NotificationLink[] {
  const out: NotificationLink[] = [];
  const href = linkFor(item.entityType, item.entityId, item.metadata);
  if (href) out.push({ key: "open", label: openLabel(item.entityType), href });
  const contactId = related?.contactId;
  if (contactId && item.entityType !== "contact") {
    out.push({ key: "contact", label: "Abrir contacto", href: `/dashboard/contacts/${contactId}` });
  }
  return out;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Las tareas que crea el portal cuando un alumno pide asistencia: `portal_att:<clase>:<AAAA-MM-DD>`. */
export const ATTENDANCE_REF_PREFIX = "portal_att:";

/** La clase y el día de un pedido de asistencia, o null si la tarea no es uno (o su referencia está rota). */
export function parseAttendanceRef(ref: string | null | undefined): { sessionId: string; occursOn: string } | null {
  if (!ref || !ref.startsWith(ATTENDANCE_REF_PREFIX)) return null;
  const [sessionId, occursOn, ...rest] = ref.slice(ATTENDANCE_REF_PREFIX.length).split(":");
  if (rest.length > 0 || !sessionId || !occursOn || !UUID.test(sessionId) || !DATE.test(occursOn)) return null;
  const d = new Date(`${occursOn}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== occursOn) return null;
  return { sessionId, occursOn };
}

/** La referencia del pedido de asistencia de una clase y un día (la inversa de `parseAttendanceRef`). */
export function attendanceRef(sessionId: string, occursOn: string): string {
  return `${ATTENDANCE_REF_PREFIX}${sessionId}:${occursOn}`;
}

/** Si una tarea es un pedido de asistencia del portal (aunque su referencia esté rota: igual es del portal). */
export function isAttendanceRequestRef(ref: string | null | undefined): boolean {
  return typeof ref === "string" && ref.startsWith(ATTENDANCE_REF_PREFIX);
}

const NOTE_START = "Su mensaje: ";
const NOTE_END = "\n\nSi corresponde, marcá la asistencia";

/**
 * El mensaje que dejó el alumno al pedir la asistencia. La función del portal lo guarda dentro de la descripción de la
 * tarea («… Su mensaje: <texto> … Si corresponde, marcá la asistencia …»); sin mensaje (o con otro formato), null.
 */
export function attendanceRequestNote(description: string | null | undefined): string | null {
  if (!description) return null;
  const start = description.indexOf(NOTE_START);
  if (start < 0) return null;
  const rest = description.slice(start + NOTE_START.length);
  const end = rest.lastIndexOf(NOTE_END);
  const note = (end >= 0 ? rest.slice(0, end) : rest).trim();
  return note || null;
}
