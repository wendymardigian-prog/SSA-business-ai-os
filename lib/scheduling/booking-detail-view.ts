/**
 * Lo que arma el detalle de una reunión para mostrar (Agenda): textos del
 * historial, la categoría congelada y las respuestas con su etiqueta. Puro:
 * lo usa la acción que carga el detalle aparte de la página.
 */
import { ORIGIN_LABELS } from "@/lib/scheduling/agenda-filters";
import { isBookingStatus, statusLabel } from "@/lib/scheduling/booking-status";
import type { BookingField } from "@/lib/scheduling/types";

export function snapshotLabel(snapshot: unknown): string {
  const snap = snapshot as { area_name?: string | null; type_name?: string | null } | null;
  if (!snap?.area_name) return "";
  return snap.type_name ? `${snap.area_name} · ${snap.type_name}` : snap.area_name;
}

export interface BookingAnswer {
  label: string;
  value: string;
  /** Si la pregunta es de teléfono o de email (por su tipo, no por como se ve el texto). */
  kind?: "phone" | "email";
  /** Es el teléfono o el email PROPIO del invitado (los campos del sistema), no una pregunta extra del formulario. */
  own?: boolean;
}

/**
 * Las respuestas con la etiqueta del formulario. Si el evento cambió de
 * preguntas, la clave se muestra tal cual: es preferible a esconder una
 * respuesta que la persona sí escribió.
 */
export function answersOf(responses: unknown, fields: BookingField[] | null | undefined): BookingAnswer[] {
  const byId = new Map((fields ?? []).map((f) => [f.identifier, f]));
  const out: BookingAnswer[] = [];
  for (const [key, value] of Object.entries((responses as Record<string, unknown>) ?? {})) {
    if (value === null || value === undefined || value === "") continue;
    const field = byId.get(key);
    const answer: BookingAnswer = { label: field?.label ?? key, value: Array.isArray(value) ? value.join(", ") : String(value) };
    if (field?.type === "phone" || field?.type === "email") {
      answer.kind = field.type;
      answer.own = field.system;
    }
    out.push(answer);
  }
  return out;
}

/** Una línea del historial en palabras. */
export function historyText(entry: { action: string; metadata: unknown; changes: unknown; performed_by: string | null }, names: Map<string, string>): string {
  const who = entry.performed_by ? names.get(entry.performed_by) ?? "Alguien del equipo" : "El sistema";
  const meta = (entry.metadata ?? {}) as Record<string, unknown>;
  const changes = (entry.changes ?? {}) as Record<string, { old?: unknown; new?: unknown }>;

  switch (entry.action) {
    case "booking.created":
      return `Se agendó (${ORIGIN_LABELS[meta.origin as keyof typeof ORIGIN_LABELS] ?? meta.origin ?? "origen desconocido"})`;
    case "booking.rescheduled":
      return `${who} cambió la fecha${meta.source === "google" ? " en Google Calendar" : ""}`;
    case "booking.cancelled":
      return `${meta.by === "invitee" ? "El invitado" : who} canceló${meta.source === "google" ? " en Google Calendar" : ""}${meta.reason && meta.source !== "google" ? `: ${meta.reason}` : ""}`;
    case "booking.reopened": {
      const to = changes.status?.new;
      const label = isBookingStatus(to) ? statusLabel(to).toLowerCase() : String(to ?? "");
      return `${who} reabrió la reunión (quedó ${label})${meta.google === "recreated" ? " y se volvió a crear en Google Calendar" : ""}`;
    }
    case "booking.google_move_rejected":
      return "Se movió en Google Calendar a una hora ocupada: acá se mantiene la hora anterior";
    case "booking.status_changed":
      return `${who} cambió el estado a ${String(changes.status?.new ?? "")}`;
    case "booking.updated":
      return `${who} editó la agenda`;
    case "booking.sync_ok":
      return "Google Calendar quedó al día";
    case "booking.sync_failed":
      return `No se pudo sincronizar con Google${meta.error ? `: ${meta.error}` : ""}`;
    case "booking.slot_released":
      return `${who} liberó el espacio: otro lead puede agendar este horario`;
    case "booking.slot_occupied":
      return `${who} volvió a ocupar el espacio`;
    case "booking.host_changed":
      return meta.mode === "recreate" ? `${who} reasignó el anfitrión con una reunión nueva en su calendario` : `${who} reasignó el anfitrión`;
    default:
      return entry.action;
  }
}

/**
 * Lo que de verdad cambia al guardar «Dónde» y las notas. Lo que queda igual a lo que ya está guardado se descarta:
 * con el autoguardado el mismo texto puede llegar varias veces y cada guardado real deja una entrada en el historial,
 * dispara «Se editó una reunión» y, si cambió el lugar, vuelve a sincronizar con Google. Puro.
 */
export function bookingDetailsPatch(
  current: { location_text: string | null; internal_notes: string | null },
  input: { locationText?: string | null; internalNotes?: string | null },
): { location_text?: string | null; internal_notes?: string | null } {
  const patch: { location_text?: string | null; internal_notes?: string | null } = {};
  if (input.locationText !== undefined) {
    const next = input.locationText?.trim() || null;
    if (next !== (current.location_text ?? null)) patch.location_text = next;
  }
  if (input.internalNotes !== undefined) {
    const next = input.internalNotes?.trim() || null;
    if (next !== (current.internal_notes ?? null)) patch.internal_notes = next;
  }
  return patch;
}

export interface ContactChat {
  conversationId: string | null;
  unread: number;
}

/**
 * Los chats de WhatsApp y de email de un contacto, para los botones de sus respuestas: el más reciente de cada canal
 * (las filas llegan ordenadas por último mensaje, el más nuevo primero) y la suma de lo que hay sin leer en todos.
 */
export function contactChatsSummary(rows: Array<{ id: string; platform: string; unread_count: number | null }>): { whatsapp: ContactChat; email: ContactChat } {
  const pick = (platform: string): ContactChat => {
    const own = rows.filter((r) => r.platform === platform);
    return { conversationId: own[0]?.id ?? null, unread: own.reduce((sum, r) => sum + Math.max(0, r.unread_count ?? 0), 0) };
  };
  return { whatsapp: pick("whatsapp"), email: pick("email") };
}

/**
 * El chat de WhatsApp de cada contacto, para la columna «WhatsApp» de la tabla de Agenda: el más reciente de cada uno
 * (las filas llegan con el más nuevo primero) y la suma de lo que hay sin leer en todos sus chats de WhatsApp. Misma
 * regla que `contactChatsSummary`, para muchos contactos a la vez.
 */
export function whatsappChatsByContact(rows: Array<{ id: string; contact_id: string | null; unread_count: number | null }>): Record<string, ContactChat> {
  const out: Record<string, ContactChat> = {};
  for (const row of rows) {
    if (!row.contact_id) continue;
    const current = (out[row.contact_id] ??= { conversationId: row.id, unread: 0 });
    current.unread += Math.max(0, row.unread_count ?? 0);
  }
  return out;
}

/** Lo que necesita la columna «WhatsApp» de la tabla de Agenda (lo carga `booking-chats-load.ts`). */
export interface BookingWhatsappChats {
  byContact: Record<string, ContactChat>;
  /** Hay al menos un WhatsApp conectado (Evolution) donde quien mira puede responder. */
  canStart: boolean;
}
