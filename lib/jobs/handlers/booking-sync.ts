/**
 * Los jobs de agenda (F26, F43): crear, mover y borrar el evento en Google, y
 * avisar cuando la agenda termino.
 *
 * Los reintentos los agenda ESTE handler (1, 5 y 15 minutos), no la cola: la
 * cola reintenta a los 10 segundos, encima del reintento propio. Es la misma
 * decision que tomo el despachador de contenido en la Etapa 2.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/types/database";
import { registerJobHandler, type JobContext } from "@/lib/jobs/registry";
import { createEvent, deleteEvent, updateEvent } from "@/lib/google-calendar/client";
import { GoogleCalendarError } from "@/lib/google-calendar/errors";
import { resolveEventCalendars } from "@/lib/scheduling/resolve-calendars";
import { calendarsForResolve } from "@/lib/scheduling/data/event-context";
import { logAudit } from "@/lib/audit";
import { notifyBooking } from "@/lib/scheduling/notifications";
import { bookingPublicUrl, publicBaseUrl } from "@/lib/scheduling/public-url";
import { formatDateTimeWithZone } from "@/lib/scheduling/booker/format";
import { isValidTimeZone } from "@/lib/timezone";
import { guestEmailsSuppressed } from "@/lib/scheduling/booking/guest-email-limit";
import { getDmLink } from "@/lib/contacts/links";
import { loadBookingFormAnswers } from "@/lib/forms/booking-answers"; // @plantilla-quitar(formularios)

type Db = SupabaseClient<Database>;

export const BOOKING_GOOGLE_SYNC_JOB = "booking_google_sync";
export const BOOKING_ENDED_JOB = "booking_ended";

/** 1, 5 y 15 minutos (F26). Despues del cuarto intento, se da por perdido. */
export const SYNC_RETRY_MINUTES = [1, 5, 15] as const;
export const MAX_SYNC_ATTEMPTS = SYNC_RETRY_MINUTES.length + 1;

export interface SyncPayload {
  booking_id: string;
  /**
   * "release"/"occupy" (Agenda v2): transparency del evento, sin avisar al
   * invitado. "reassign": suma al nuevo anfitrión como invitado confirmado y
   * libera la copia del organizador, también sin avisar. "rehost": reasignar
   * creando una reunión nueva en el calendario del nuevo anfitrión (Meet
   * nuevo) y borrando la anterior con la cuenta de quien la creó; Google le
   * avisa al invitado las dos cosas. "refresh_description": vuelve a escribir
   * solo la descripción (por ejemplo, cuando la reunión quedó unida a su
   * respuesta de formulario), sin avisar al invitado.
   */
  action: "create" | "update" | "delete" | "release" | "occupy" | "reassign" | "rehost" | "refresh_description";
  attempt?: number;
  /** Solo para "reassign". */
  new_host_email?: string | null;
  new_host_name?: string | null;
  /** Solo para "rehost": el evento anterior, el que hay que borrar. */
  old_connection_id?: string | null;
  old_calendar_id?: string | null;
  old_event_id?: string | null;
  /**
   * Solo para "update" (editar la ubicación desde el panel): crear un Meet nuevo en el evento o sacarle el que tiene.
   * `conference_request_id` se arma al encolar (`meetRequestId`), así los reintentos usan el mismo.
   */
  conference?: "create" | "remove";
  conference_request_id?: string | null;
  /** Solo para "update": cambió la ubicación. En una reunión pasada desde Google, sin esto solo se mueve el horario. */
  location_changed?: boolean;
}

export { googleImportOf, type GoogleImportMeta } from "@/lib/google-calendar/import-meta";
import { googleImportOf } from "@/lib/google-calendar/import-meta";

/**
 * La ubicación que se le manda a Google en un "update". Sin cambio de conferencia, lo de siempre: el texto si es un
 * lugar escrito a mano. Al pedir un Meet nuevo se vacía el lugar viejo; al sacarlo, va el texto nuevo. Exportada para
 * los tests.
 */
export function locationUpdateFor(
  booking: { location_type: string | null; location_text: string | null },
  payload: Pick<SyncPayload, "conference" | "conference_request_id">,
): { locationText?: string | null; conference?: { kind: "create"; requestId: string } | { kind: "remove" } } {
  if (payload.conference === "create" && payload.conference_request_id) {
    return { locationText: null, conference: { kind: "create", requestId: payload.conference_request_id } };
  }
  if (payload.conference === "remove") return { locationText: booking.location_text ?? null, conference: { kind: "remove" } };
  return { locationText: booking.location_type === "manual" ? booking.location_text : undefined };
}

/** Cuando reintentar, o null si ya no hay que reintentar. */
export function nextSyncRunAt(attempt: number, now: Date = new Date()): Date | null {
  const minutes = SYNC_RETRY_MINUTES[attempt];
  return minutes === undefined ? null : new Date(now.getTime() + minutes * 60_000);
}

/** Un bloque extra de la descripción (hoy: las respuestas del formulario del que viene la reunión). */
export interface DescriptionSection {
  title: string;
  lines: Array<{ key?: string; label: string; value: string }>;
}

/** Escapa un texto para la descripción en HTML de Google (acepta `<a>`, `<b>` y `<br>`). */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function link(href: string, text: string): string {
  return `<a href="${escapeHtml(href)}">${escapeHtml(text)}</a>`;
}

/** Para no repetir un dato: minúsculas, sin espacios de más; un teléfono, solo sus dígitos. */
function sameValueKey(value: string): string {
  const trimmed = value.trim().toLowerCase();
  return /^[+\d\s().-]{7,}$/.test(trimmed) ? trimmed.replace(/\D/g, "") : trimmed;
}

/**
 * La descripcion del evento de Google: lo que el anfitrion ya puede ver. En HTML (Google la muestra con links): todo
 * valor va escapado, el teléfono abre WhatsApp (`wa.me`) y cada respuesta lleva el texto de su pregunta.
 *
 * OJO: la ve también la persona invitada (es su invitación).
 */
export function buildDescription(input: {
  bookerName: string | null;
  bookerEmail: string | null;
  bookerPhone: string | null;
  responses: Record<string, unknown>;
  manageUrl: string;
  /** "martes 6 de octubre, 14:00 (hora de Ciudad de México)", si el invitado esta en otra zona. */
  inviteeTime?: string | null;
  /** El texto de cada pregunta de la agenda (`booking_fields`: identifier → label). Sin él, la clave. */
  fieldLabels?: Record<string, string>;
  /** Bloques extra, después de las respuestas de la agenda. */
  sections?: DescriptionSection[];
}): string {
  const phoneLink = input.bookerPhone ? getDmLink("whatsapp", input.bookerPhone).url : null;
  const lines = [
    input.inviteeTime ? `Hora del invitado: ${escapeHtml(input.inviteeTime)}` : null,
    input.bookerName ? `Contacto: ${escapeHtml(input.bookerName)}` : null,
    input.bookerEmail ? `Email: ${link(`mailto:${input.bookerEmail}`, input.bookerEmail)}` : null,
    input.bookerPhone ? `Teléfono: ${phoneLink ? link(phoneLink, input.bookerPhone) : escapeHtml(input.bookerPhone)}` : null,
  ].filter(Boolean) as string[];

  // Lo que ya se mostró no se repite en los bloques extra (el formulario suele precargar nombre, email y teléfono).
  const shownKeys = new Set<string>(["name", "email", "phone"]);
  const shownValues = new Set<string>([input.bookerName, input.bookerEmail, input.bookerPhone].filter((v): v is string => Boolean(v)).map(sameValueKey));

  const answers = Object.entries(input.responses)
    .filter(([key]) => !["name", "email", "phone"].includes(key))
    .map(([key, value]) => [key, Array.isArray(value) ? value.join(", ") : String(value ?? "")] as const)
    .filter(([, value]) => value.trim() !== "");
  if (answers.length > 0) {
    lines.push("", "<b>Respuestas:</b>");
    for (const [key, value] of answers) {
      shownKeys.add(key);
      const label = input.fieldLabels?.[key]?.trim() || key;
      lines.push(`· ${escapeHtml(label)}: ${escapeHtml(value)}`);
    }
  }

  for (const section of input.sections ?? []) {
    const rows = section.lines.filter((l) => !(l.key && shownKeys.has(l.key)) && !shownValues.has(sameValueKey(l.value)));
    if (rows.length === 0) continue;
    lines.push("", `<b>${escapeHtml(section.title)}:</b>`);
    for (const row of rows) lines.push(`· ${escapeHtml(row.label)}: ${escapeHtml(row.value)}`);
  }

  const reschedule = `${input.manageUrl}/reagendar`;
  lines.push("", `Reagendar: ${link(reschedule, reschedule)}`, `Cancelar: ${link(input.manageUrl, input.manageUrl)}`);
  return lines.join("<br>");
}

/** El texto de cada pregunta de la agenda, por su clave de respuesta. */
export function bookingFieldLabels(fields: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!Array.isArray(fields)) return out;
  for (const f of fields) {
    if (!f || typeof f !== "object") continue;
    const { identifier, id, label } = f as { identifier?: unknown; id?: unknown; label?: unknown };
    const key = typeof identifier === "string" ? identifier : typeof id === "string" ? id : null;
    if (key && typeof label === "string" && label.trim()) out[key] = label.trim();
  }
  return out;
}

/**
 * Lo que la descripción necesita además de la reunión: los textos de las preguntas de la agenda y las respuestas del
 * formulario del que viene. Nunca lanza: sin esto, la descripción sale igual, con las claves.
 */
async function descriptionExtras(service: Db, booking: BookingRow): Promise<{ fieldLabels: Record<string, string>; sections: DescriptionSection[] }> {
  const sections: DescriptionSection[] = [];
  let fieldLabels: Record<string, string> = {};
  try {
    const { data: event } = await service.from("event_types").select("booking_fields").eq("id", booking.event_type_id).maybeSingle();
    fieldLabels = bookingFieldLabels((event as { booking_fields?: unknown } | null)?.booking_fields);
  } catch {
    fieldLabels = {};
  }
  const form = await loadBookingFormAnswers(service, booking.form_submission_id); // @plantilla-quitar(formularios)
  if (form && form.lines.length > 0) sections.push({ title: `Formulario «${form.formName}»`, lines: form.lines }); // @plantilla-quitar(formularios)
  return { fieldLabels, sections };
}

async function descriptionFor(service: Db, booking: BookingRow, manageUrl: string): Promise<string> {
  const extras = await descriptionExtras(service, booking);
  return buildDescription({
    bookerName: booking.booker_name,
    bookerEmail: booking.booker_email,
    bookerPhone: booking.booker_phone,
    responses: (booking.responses as Record<string, unknown>) ?? {},
    manageUrl,
    inviteeTime: inviteeTimeLine(booking),
    ...extras,
  });
}

/**
 * Con que zona se marca el evento en Google: la del invitado, que es quien recibe
 * la invitacion. El instante no cambia, y cada calendario lo muestra en la zona de
 * su dueño: lo unico que cambia es en que zona lo cuenta Google a quien no tiene
 * una cuenta de Google.
 */
export function googleEventTimezone(booking: { booker_timezone?: string | null; host_timezone?: string | null }): string {
  if (booking.booker_timezone && isValidTimeZone(booking.booker_timezone)) return booking.booker_timezone;
  return booking.host_timezone ?? "UTC";
}

/** La hora escrita para el invitado, solo si esta en otra zona que quien atiende. */
export function inviteeTimeLine(booking: { start_at: string; booker_timezone?: string | null; host_timezone?: string | null }): string | null {
  const invitee = booking.booker_timezone;
  if (!invitee || invitee === booking.host_timezone || !isValidTimeZone(invitee)) return null;
  return formatDateTimeWithZone(booking.start_at, invitee);
}

/**
 * El calendario destino efectivo de la agenda, con su conexion.
 *
 * `ownEventDestinationOnly` (reasignar con reunión nueva): el destino propio
 * del evento es un calendario de quien es dueño del evento; si no es uno de
 * los del anfitrión de la agenda, se usa el destino por defecto de su perfil.
 */
export async function destinationFor(
  service: Db,
  booking: { workspace_id: string; host_user_id: string; event_type_id: string },
  opts: { ownEventDestinationOnly?: boolean } = {},
) {
  const [{ data: event }, { data: profile }, calendars] = await Promise.all([
    service.from("event_types").select("destination_calendar_id, conflict_calendar_ids, location_type").eq("id", booking.event_type_id).maybeSingle(),
    service.from("scheduling_profiles").select("default_destination_calendar_id").eq("workspace_id", booking.workspace_id).eq("user_id", booking.host_user_id).maybeSingle(),
    calendarsForResolve(service, booking.workspace_id, booking.host_user_id),
  ]);
  if (!event) return null;
  const eventDestination =
    opts.ownEventDestinationOnly && event.destination_calendar_id && !calendars.some((c) => c.id === event.destination_calendar_id)
      ? null
      : event.destination_calendar_id;
  const resolved = resolveEventCalendars(
    { destination_calendar_id: eventDestination, conflict_calendar_ids: event.conflict_calendar_ids },
    profile ? { default_destination_calendar_id: profile.default_destination_calendar_id } : null,
    calendars,
  );
  if (!resolved.destination) return null;
  const { data: row } = await service
    .from("calendars")
    .select("id, connection_id, external_calendar_id")
    .eq("id", resolved.destination.id)
    .maybeSingle();
  if (!row) return null;
  return { calendarRowId: row.id, connectionId: row.connection_id, externalId: row.external_calendar_id, locationType: event.location_type };
}

type BookingRow = Database["public"]["Tables"]["bookings"]["Row"];
type Destination = NonNullable<Awaited<ReturnType<typeof destinationFor>>>;

/** Crea el evento de la agenda en `destination` y guarda en la agenda lo que devolvió Google. */
async function createBookingEvent(service: Db, booking: BookingRow, destination: Destination, manageUrl: string) {
  const created = await createEvent({ supabase: service }, destination.connectionId, destination.externalId, {
    bookingUid: booking.uid,
    summary: booking.title,
    description: await descriptionFor(service, booking, manageUrl),
    startUtc: booking.start_at,
    endUtc: booking.end_at,
    timeZone: googleEventTimezone(booking),
    // Una reserva publica pasada del tope de emails por direccion: Google no invita (y no le manda un correo) al
    // invitado (lib/scheduling/booking/guest-email-limit.ts).
    attendeeEmail: guestEmailsSuppressed(booking.metadata) ? null : booking.booker_email,
    attendeeName: booking.booker_name,
    location: booking.location_type === "google_meet" ? { kind: "google_meet" } : { kind: "manual", text: booking.location_text },
  });
  await service
    .from("bookings")
    .update({
      google_connection_id: destination.connectionId,
      google_calendar_id: destination.calendarRowId,
      google_event_id: created.eventId,
      ical_uid: created.iCalUID,
      meet_url: created.meetUrl,
      google_sync_status: "synced",
      google_sync_error: null,
    })
    .eq("id", booking.id);
  return created;
}

export async function handleBookingGoogleSync(ctx: JobContext): Promise<void> {
  const service = ctx.supabase as Db;
  const payload = ctx.job.payload as unknown as SyncPayload;
  const attempt = payload.attempt ?? 0;

  const { data: booking } = await service
    .from("bookings")
    .select("*")
    .eq("id", payload.booking_id)
    .maybeSingle();
  if (!booking) return;

  // Una agenda cancelada no se crea ni se mueve: solo se borra.
  if (payload.action !== "delete" && booking.status_group === "cancelled") return;

  const { data: workspace } = await service.from("workspaces").select("scheduling_public_base_url").eq("id", booking.workspace_id).maybeSingle();
  const manageUrl = bookingPublicUrl(publicBaseUrl(workspace as { scheduling_public_base_url?: string | null }), booking.uid);

  // 00510: una reunión pasada al sistema desde Google ya tiene su evento. Nunca se crea otro: se vincula. Si el evento
  // lo organiza otra persona, lo que cambia acá no se escribe en Google (moverlo solo cambiaría la copia propia).
  const imported = googleImportOf(booking.metadata);
  if (imported) {
    if (!booking.google_event_id) {
      await service
        .from("bookings")
        .update({
          google_connection_id: imported.connection_id,
          google_calendar_id: imported.calendar_id,
          google_event_id: imported.event_id,
          ical_uid: imported.ical_uid,
          google_sync_status: "synced",
          google_sync_error: null,
        })
        .eq("id", booking.id);
      Object.assign(booking, { google_connection_id: imported.connection_id, google_calendar_id: imported.calendar_id, google_event_id: imported.event_id });
    }
    if (payload.action === "create" || payload.action === "refresh_description") return;
    if (!imported.organizer_self) return;
  }

  try {
    if (imported && payload.action === "update" && booking.google_event_id && booking.google_connection_id && booking.google_calendar_id) {
      // Solo el horario: la descripción y el lugar son los que la persona escribió en Google.
      const { data: cal } = await service.from("calendars").select("external_calendar_id").eq("id", booking.google_calendar_id).maybeSingle();
      if (!cal) throw new GoogleCalendarError("El calendario ya no existe", "permanent", null, "no_calendar");
      const location = locationUpdateFor(booking, payload);
      const updated = await updateEvent({ supabase: service }, booking.google_connection_id, cal.external_calendar_id, booking.google_event_id, {
        startUtc: booking.start_at,
        endUtc: booking.end_at,
        timeZone: googleEventTimezone(booking),
        ...(payload.location_changed ? location : {}),
      });
      await service
        .from("bookings")
        .update({ google_sync_status: "synced", google_sync_error: null, ...(payload.conference ? { meet_url: updated.meetUrl } : {}) })
        .eq("id", booking.id);
    } else if (payload.action === "delete") {
      if (booking.google_event_id && booking.google_connection_id && booking.google_calendar_id) {
        const { data: cal } = await service.from("calendars").select("external_calendar_id").eq("id", booking.google_calendar_id).maybeSingle();
        if (cal) {
          await deleteEvent({ supabase: service }, booking.google_connection_id, cal.external_calendar_id, booking.google_event_id);
        }
      }
      await service
        .from("bookings")
        .update({ google_event_deleted_at: new Date().toISOString(), google_sync_status: "synced", google_sync_error: null })
        .eq("id", booking.id);
    } else if (payload.action === "update" && booking.google_event_id && booking.google_connection_id && booking.google_calendar_id) {
      const { data: cal } = await service.from("calendars").select("external_calendar_id").eq("id", booking.google_calendar_id).maybeSingle();
      if (!cal) throw new GoogleCalendarError("El calendario ya no existe", "permanent", null, "no_calendar");
      const updated = await updateEvent({ supabase: service }, booking.google_connection_id, cal.external_calendar_id, booking.google_event_id, {
        startUtc: booking.start_at,
        endUtc: booking.end_at,
        timeZone: googleEventTimezone(booking),
        description: await descriptionFor(service, booking, manageUrl),
        ...locationUpdateFor(booking, payload),
      });
      await service
        .from("bookings")
        .update({ google_sync_status: "synced", google_sync_error: null, meet_url: payload.conference ? updated.meetUrl : (updated.meetUrl ?? booking.meet_url) })
        .eq("id", booking.id);
    } else if (payload.action === "refresh_description") {
      // Solo la descripción, sin avisar al invitado. Si el evento todavía no existe, el create ya la escribe completa.
      if (booking.google_event_id && booking.google_connection_id && booking.google_calendar_id) {
        const { data: cal } = await service.from("calendars").select("external_calendar_id").eq("id", booking.google_calendar_id).maybeSingle();
        if (!cal) throw new GoogleCalendarError("El calendario ya no existe", "permanent", null, "no_calendar");
        await updateEvent({ supabase: service }, booking.google_connection_id, cal.external_calendar_id, booking.google_event_id, {
          description: await descriptionFor(service, booking, manageUrl),
          sendUpdates: "none",
        });
        await service.from("bookings").update({ google_sync_status: "synced", google_sync_error: null }).eq("id", booking.id);
      }
    } else if (payload.action === "release" || payload.action === "occupy") {
      // Liberar espacio (Agenda v2): "Disponible" en Google, sin avisar al
      // invitado. Si todavía no hay evento sincronizado no hay nada que
      // tocar allá — el efecto de verdad ya lo tiene la base.
      if (booking.google_event_id && booking.google_connection_id && booking.google_calendar_id) {
        const { data: cal } = await service.from("calendars").select("external_calendar_id").eq("id", booking.google_calendar_id).maybeSingle();
        if (!cal) throw new GoogleCalendarError("El calendario ya no existe", "permanent", null, "no_calendar");
        await updateEvent({ supabase: service }, booking.google_connection_id, cal.external_calendar_id, booking.google_event_id, {
          transparency: payload.action === "release" ? "transparent" : "opaque",
          sendUpdates: "none",
        });
      }
      await service.from("bookings").update({ google_sync_status: "synced", google_sync_error: null }).eq("id", booking.id);
    } else if (payload.action === "reassign") {
      // Reasignar (Agenda v2): el organizador en Google sigue siendo el de
      // siempre. Se suma al nuevo anfitrión como invitado confirmado (eso
      // alcanza para que el evento le aparezca "Ocupado") y el organizador
      // pasa a "Disponible" en su propia copia. Todo con sendUpdates=none.
      if (booking.google_event_id && booking.google_connection_id && booking.google_calendar_id) {
        const { data: cal } = await service.from("calendars").select("external_calendar_id").eq("id", booking.google_calendar_id).maybeSingle();
        if (!cal) throw new GoogleCalendarError("El calendario ya no existe", "permanent", null, "no_calendar");
        const attendees: Array<{ email: string; displayName?: string; responseStatus?: "accepted" }> = [];
        if (booking.booker_email) attendees.push({ email: booking.booker_email, ...(booking.booker_name ? { displayName: booking.booker_name } : {}) });
        if (payload.new_host_email) attendees.push({ email: payload.new_host_email, ...(payload.new_host_name ? { displayName: payload.new_host_name } : {}), responseStatus: "accepted" });
        await updateEvent({ supabase: service }, booking.google_connection_id, cal.external_calendar_id, booking.google_event_id, {
          attendees,
          guestsCanModify: true,
          transparency: "transparent",
          sendUpdates: "none",
        });
      }
      await service.from("bookings").update({ google_sync_status: "synced", google_sync_error: null }).eq("id", booking.id);
    } else if (payload.action === "rehost") {
      // Reasignar con reunión nueva. Primero se crea la nueva (así el invitado
      // nunca se queda sin reunión) y recién después se borra la anterior con
      // la cuenta de quien la creó. Un reintento que encuentra la agenda ya
      // apuntando a otro evento no vuelve a crear: solo termina de borrar.
      const alreadyCreated = Boolean(booking.google_event_id) && booking.google_event_id !== payload.old_event_id;
      if (!alreadyCreated) {
        const destination = await destinationFor(service, booking, { ownEventDestinationOnly: true });
        if (!destination) {
          // Sin calendario del nuevo anfitrión no se borra la anterior: mejor
          // una reunión a nombre del anterior que ninguna.
          throw new GoogleCalendarError("El nuevo anfitrión no tiene un calendario de Google donde crear la reunión", "permanent", null, "no_calendar");
        }
        const created = await createBookingEvent(service, booking, destination, manageUrl);
        if (booking.slot_released_at) {
          await updateEvent({ supabase: service }, destination.connectionId, destination.externalId, created.eventId, { transparency: "transparent", sendUpdates: "none" });
        }
      }
      if (payload.old_event_id && payload.old_connection_id && payload.old_calendar_id) {
        const { data: oldCal } = await service.from("calendars").select("external_calendar_id").eq("id", payload.old_calendar_id).maybeSingle();
        if (oldCal) await deleteEvent({ supabase: service }, payload.old_connection_id, oldCal.external_calendar_id, payload.old_event_id);
      }
    } else {
      const destination = await destinationFor(service, booking);
      if (!destination) {
        // Sin calendario destino no hay nada que crear: no es un error que se
        // reintente, es una configuracion incompleta.
        await service.from("bookings").update({ google_sync_status: "not_applicable" }).eq("id", booking.id);
        return;
      }
      await createBookingEvent(service, booking, destination, manageUrl);
    }

    await logAudit({
      supabase: service,
      workspaceId: booking.workspace_id,
      entityType: "booking",
      entityId: booking.id,
      action: "booking.sync_ok",
      metadata: { action: payload.action, attempt },
    });
  } catch (err) {
    const temporary = err instanceof GoogleCalendarError && err.kind === "temporary";
    const message = err instanceof Error ? err.message : "Google no respondió";
    const runAt = temporary ? nextSyncRunAt(attempt) : null;

    if (runAt) {
      // El reintento lo agenda este handler, no la cola.
      await service.from("scheduled_jobs").insert({
        type: BOOKING_GOOGLE_SYNC_JOB,
        payload: { ...payload, attempt: attempt + 1 } as unknown as Json,
        run_at: runAt.toISOString(),
        status: "pending",
      });
      await service.from("bookings").update({ google_sync_error: message }).eq("id", booking.id);
      return;
    }

    await service.from("bookings").update({ google_sync_status: "failed", google_sync_error: message }).eq("id", booking.id);
    await logAudit({
      supabase: service,
      workspaceId: booking.workspace_id,
      entityType: "booking",
      entityId: booking.id,
      action: "booking.sync_failed",
      metadata: { action: payload.action, attempt, error: message },
    });
    await notifyBooking(service, booking.id, "booking_sync_failed");
  }
}

/** La hora de la agenda paso: se emite `booking_ended` (F43). */
export async function handleBookingEnded(ctx: JobContext): Promise<void> {
  const service = ctx.supabase as Db;
  const payload = ctx.job.payload as unknown as { booking_id: string };

  const { data: booking } = await service
    .from("bookings")
    .select("id, workspace_id, contact_id, event_type_id, host_user_id, origin, status_group")
    .eq("id", payload.booking_id)
    .maybeSingle();
  if (!booking || booking.status_group === "cancelled") return;

  await service.from("automation_events").insert({
    workspace_id: booking.workspace_id,
    event_type: "booking_ended",
    contact_id: booking.contact_id,
    payload: {
      booking_id: booking.id,
      event_type_id: booking.event_type_id,
      host_user_id: booking.host_user_id,
      origin: booking.origin,
    } as unknown as Json,
  });
}

export function registerBookingJobHandlers(): void {
  registerJobHandler(BOOKING_GOOGLE_SYNC_JOB, handleBookingGoogleSync);
  registerJobHandler(BOOKING_ENDED_JOB, handleBookingEnded);
}
