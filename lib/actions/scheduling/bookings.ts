"use server";

import { revalidatePath } from "next/cache";
import { reclassifyCallsOfBooking } from "@/lib/calls/reclassify"; // @plantilla-quitar(llamadas)
import { getPermissionAction, type PermissionContext } from "@/lib/auth/guards";
import { logAudit } from "@/lib/audit";
import { createServiceClient } from "@/lib/supabase/server";
import type { Database, Json } from "@/lib/types/database";
import type { BookingStatus } from "@/lib/scheduling/types";
import { evaluateTransition, groupOf, isBookingStatus, TRANSITION_REASON_TEXT } from "@/lib/scheduling/booking-status";
import { cancelBooking, type CancelStatus } from "@/lib/scheduling/booking/cancel";
import { reopenBooking } from "@/lib/scheduling/booking/reopen";
import { rescheduleBooking } from "@/lib/scheduling/booking/reschedule";
import { createBooking } from "@/lib/scheduling/booking/create";
import { createManualBooking } from "@/lib/scheduling/booking/manual";
import { planManualBooking, type ManualBookingInput } from "@/lib/scheduling/booking/manual-input";
import { assignSetterIfEmpty } from "@/lib/scheduling/booking/setter";
import { occupyBookingSlot, releaseBookingSlot } from "@/lib/scheduling/booking/release";
import { reassignBookingHost } from "@/lib/scheduling/booking/reassign";
import { getWorkspaceMembers } from "@/lib/workspace-members";
import { getPublicSlots } from "@/lib/scheduling/slots-service";
import { notifyBooking } from "@/lib/scheduling/notifications";
import { BOOKING_GOOGLE_SYNC_JOB } from "@/lib/jobs/handlers/booking-sync";
import { categorySnapshot } from "@/lib/scheduling/categories";
import { bookingDetailsPatch } from "@/lib/scheduling/booking-detail-view";
import { listCategories, toCategoryRow } from "@/lib/scheduling/data/event-types";
import { sanitizeSearch } from "@/lib/url-params";
import { canEditLocation, meetRequestId, planLocationEdit, type LocationKind } from "@/lib/scheduling/booking/edit-rules";
import { canHostCreateMeet } from "@/lib/scheduling/data/meet-availability";

/**
 * Las acciones del anfitrion sobre una agenda (F36, F37).
 *
 * Todas piden `bookings.manage`. El alcance lo aplica RLS: si la agenda no es
 * suya y no tiene alcance total, la fila no aparece y la accion falla con
 * "no encontré esa agenda", que es lo correcto (no se confirma que exista).
 */

const PATH = "/dashboard/agenda";

export type BookingActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  /** cuando el horario se acaba de ocupar, los huecos libres siguientes (UTC) para elegir y confirmar. */
  | { ok: false; error: string; alternatives?: string[] };

/** La agenda, leída con el cliente del usuario: RLS decide si la ve. */
type VisibleBooking =
  | { error: string; ctx?: undefined; booking?: undefined }
  | { error?: undefined; ctx: PermissionContext; booking: Database["public"]["Tables"]["bookings"]["Row"] };

async function visibleBooking(bookingId: string): Promise<VisibleBooking> {
  const ctx = await getPermissionAction("bookings.manage");
  if (!ctx) return { error: "No tenés permiso para tocar agendas." };
  // Filtrado por el negocio activo: el permiso es de ESTE negocio, y quien esta en dos podria ver por RLS una
  // agenda del otro.
  const { data } = await ctx.supabase.from("bookings").select("*").eq("id", bookingId).eq("workspace_id", ctx.workspace.id).maybeSingle();
  if (!data) return { error: "No encontré esa agenda." };
  return { ctx, booking: data };
}

/** Cambiar el estado (F32, F36). */
export async function changeBookingStatus(input: { bookingId: string; status: string; reason?: string | null }): Promise<BookingActionResult> {
  if (!isBookingStatus(input.status)) return { ok: false, error: "Ese estado no existe." };
  const found = await visibleBooking(input.bookingId);
  if (found.error !== undefined) return { ok: false, error: found.error };
  const { ctx, booking } = found;

  const now = new Date();
  const verdict = evaluateTransition(booking.status, input.status, booking, now);
  if (!verdict.ok) return { ok: false, error: verdict.reason ? TRANSITION_REASON_TEXT[verdict.reason] : "Ese cambio de estado no se puede." };

  // Cancelar pasa por la función de cancelar, que además borra el evento de
  // Google y anula los avisos. Un UPDATE pelado dejaría todo eso colgado.
  if (groupOf(input.status) === "cancelled") {
    const result = await cancelBooking(await createServiceClient(), {
      bookingId: booking.id,
      by: "host",
      status: input.status as CancelStatus,
      reason: input.reason ?? null,
      actorUserId: ctx.user.id,
    });
    if (!result.ok) return { ok: false, error: result.message ?? "No pude cancelar." };
    revalidatePath(PATH);
    return { ok: true };
  }

  // `bookings` solo tiene policy de SELECT (escribir es del servidor): el
  // cliente del usuario no puede hacer este UPDATE. `.select("id")` detecta
  // el caso silencioso (0 filas, sin error) en vez de festejar un cambio que
  // nunca se guardó.
  const service = await createServiceClient();
  const { data: updated, error } = await service
    .from("bookings")
    .update({ status: input.status, status_changed_at: now.toISOString(), status_changed_by: ctx.user.id })
    .eq("id", booking.id)
    .select("id");
  if (error) return { ok: false, error: `No pude guardar: ${error.message}` };
  if (!updated?.length) return { ok: false, error: "No pude guardar el cambio de estado." };

  await logAudit({
    supabase: service,
    workspaceId: booking.workspace_id,
    entityType: "booking",
    entityId: booking.id,
    action: "booking.status_changed",
    changes: { status: { old: booking.status, new: input.status } },
    metadata: { reason: input.reason ?? null },
    performedBy: ctx.user.id,
  });

  await service.from("automation_events").insert({
    workspace_id: booking.workspace_id,
    event_type: "booking_status_changed",
    contact_id: booking.contact_id,
    payload: {
      booking_id: booking.id,
      event_type_id: booking.event_type_id,
      host_user_id: booking.host_user_id,
      from_status: booking.status,
      to_status: input.status,
      by_whom: "host",
    } as unknown as Json,
  });

  revalidatePath(PATH);
  return { ok: true };
}

/**
 * Reabrir una agenda cancelada, desde el detalle. Decide qué pasa con Google: con `recreateGoogle` se crea un evento
 * nuevo y Google le manda al invitado otra invitación. No repite «agenda creada».
 */
export async function reopenBookingAsHost(input: { bookingId: string; status: string; recreateGoogle: boolean }): Promise<BookingActionResult> {
  if (!isBookingStatus(input.status)) return { ok: false, error: "Ese estado no existe." };
  const found = await visibleBooking(input.bookingId);
  if (found.error !== undefined) return { ok: false, error: found.error };
  const { ctx, booking } = found;

  const result = await reopenBooking(await createServiceClient(), {
    bookingId: booking.id,
    status: input.status,
    recreateGoogle: input.recreateGoogle === true,
    actorUserId: ctx.user.id,
  });
  if (!result.ok) return { ok: false, error: result.message };
  revalidatePath(PATH);
  return { ok: true };
}

/** Cancelar desde el equipo, con motivo (F36). */
export async function cancelBookingAsHost(input: { bookingId: string; status: string; reason?: string | null }): Promise<BookingActionResult> {
  if (!isBookingStatus(input.status) || groupOf(input.status) !== "cancelled") {
    return { ok: false, error: "Elegí un motivo de cancelación." };
  }
  return changeBookingStatus(input);
}

/** Reagendar desde el equipo (F36). Puede ignorar la disponibilidad. */
export async function rescheduleAsHost(input: {
  bookingId: string;
  startUtc: string;
  ignoreAvailability?: boolean;
  reason?: string | null;
  /** la duración nueva al estirar la reunión en el calendario. */
  durationMinutes?: number;
}): Promise<BookingActionResult<{ startUtc: string; endUtc: string }>> {
  const found = await visibleBooking(input.bookingId);
  if (found.error !== undefined) return { ok: false, error: found.error };
  const { ctx, booking } = found;

  const result = await rescheduleBooking(await createServiceClient(), {
    bookingId: booking.id,
    startUtc: input.startUtc,
    by: "host",
    actorUserId: ctx.user.id,
    ignoreAvailability: input.ignoreAvailability,
    reason: input.reason ?? null,
    durationMinutes: typeof input.durationMinutes === "number" ? input.durationMinutes : undefined,
  });
  if (!result.ok) return { ok: false, error: result.message ?? "No pude reagendar.", alternatives: result.alternatives };
  revalidatePath(PATH);
  return { ok: true, data: { startUtc: result.startUtc, endUtc: result.endUtc } };
}

/**
 * Liberar y volver a ocupar el espacio de una agenda (Agenda v2).
 *
 * La agenda sigue activa; solo su horario deja (o vuelve) a contar como
 * ocupado, para que el equipo pueda ofrecer el mismo lugar a otro lead
 * mientras este no se confirma.
 */
export async function releaseBookingSlotAsHost(input: { bookingId: string }): Promise<BookingActionResult> {
  const found = await visibleBooking(input.bookingId);
  if (found.error !== undefined) return { ok: false, error: found.error };
  const { ctx, booking } = found;

  const result = await releaseBookingSlot(await createServiceClient(), booking.id, ctx.user.id);
  if (!result.ok) return { ok: false, error: result.message };
  revalidatePath(PATH);
  return { ok: true };
}

export async function occupyBookingSlotAsHost(input: { bookingId: string }): Promise<BookingActionResult> {
  const found = await visibleBooking(input.bookingId);
  if (found.error !== undefined) return { ok: false, error: found.error };
  const { ctx, booking } = found;

  const result = await occupyBookingSlot(await createServiceClient(), booking.id, ctx.user.id);
  if (!result.ok) return { ok: false, error: result.message };
  revalidatePath(PATH);
  return { ok: true };
}

/**
 * Reasignar el anfitrión de una agenda (Agenda v2): con el mismo evento y el
 * mismo Meet ("keep", el invitado no se entera) o con una reunión nueva en el
 * calendario del nuevo anfitrión ("recreate").
 *
 * Alcance total nomás (Owner/Admin): reasignar es tocar la agenda de otra
 * persona, no solo la propia.
 */
export async function reassignBookingHostAsHost(input: {
  bookingId: string;
  newHostUserId: string;
  transferAssignment?: boolean;
  mode?: "keep" | "recreate";
}): Promise<BookingActionResult> {
  const found = await visibleBooking(input.bookingId);
  if (found.error !== undefined) return { ok: false, error: found.error };
  const { ctx, booking } = found;
  if (ctx.scope("bookings") !== "all") return { ok: false, error: "No tenés permiso para reasignar agendas." };

  const members = await getWorkspaceMembers(booking.workspace_id);
  const newHost = members.find((m) => m.userId === input.newHostUserId);
  if (!newHost) return { ok: false, error: "No encontré a esa persona en el equipo." };

  const result = await reassignBookingHost(await createServiceClient(), {
    bookingId: booking.id,
    newHostUserId: input.newHostUserId,
    newHostEmail: newHost.email || null,
    newHostName: newHost.name,
    actorUserId: ctx.user.id,
    transferAssignment: input.transferAssignment,
    mode: input.mode === "recreate" ? "recreate" : "keep",
  });
  if (!result.ok) return { ok: false, error: result.message };
  revalidatePath(PATH);
  return { ok: true };
}

/** Editar ubicación y notas internas (F36). */
export async function updateBookingDetails(input: {
  bookingId: string;
  locationText?: string | null;
  internalNotes?: string | null;
}): Promise<BookingActionResult> {
  const found = await visibleBooking(input.bookingId);
  if (found.error !== undefined) return { ok: false, error: found.error };
  const { ctx, booking } = found;

  // Solo lo que cambió: la pantalla autoguarda y puede mandar lo mismo varias veces.
  const patch: Record<string, unknown> = bookingDetailsPatch(booking, input);
  if (Object.keys(patch).length === 0) return { ok: true };

  // Escribir es del servidor: `bookings` no tiene policy de UPDATE para el
  // usuario logueado.
  const service = await createServiceClient();
  const { data: updated, error } = await service.from("bookings").update(patch).eq("id", booking.id).select("id");
  if (error) return { ok: false, error: `No pude guardar: ${error.message}` };
  if (!updated?.length) return { ok: false, error: "No pude guardar los cambios." };

  await logAudit({
    supabase: service,
    workspaceId: booking.workspace_id,
    entityType: "booking",
    entityId: booking.id,
    action: "booking.updated",
    changes: {
      ...("location_text" in patch ? { location_text: { old: booking.location_text, new: patch.location_text as Json } } : {}),
      ...("internal_notes" in patch ? { internal_notes: { old: null, new: null } } : {}),
    },
    performedBy: ctx.user.id,
  });

  await service.from("automation_events").insert({
    workspace_id: booking.workspace_id,
    event_type: "booking_updated",
    contact_id: booking.contact_id,
    payload: { booking_id: booking.id, event_type_id: booking.event_type_id, host_user_id: booking.host_user_id, fields: Object.keys(patch) } as unknown as Json,
  });

  // Si cambió dónde es, el evento de Google tiene que enterarse.
  if ("location_text" in patch && booking.google_event_id) {
    await service.from("scheduled_jobs").insert({
      type: BOOKING_GOOGLE_SYNC_JOB,
      payload: { booking_id: booking.id, action: "update", location_changed: true, attempt: 0 } as unknown as Json,
      run_at: new Date().toISOString(),
      status: "pending",
    });
  }

  revalidatePath(PATH);
  return { ok: true };
}

/**
 * Cambiar dónde es la reunión desde el panel (diciembre 2026): Google Meet automático u otro link o lugar, en los
 * dos sentidos. Pasar a un link propio le saca el Meet al evento de Google; volver a Meet le pide uno nuevo. Las
 * reglas son puras (`planLocationEdit`); acá se comprueba el permiso, si quien atiende puede crear un Meet, y se
 * escribe y encola. Un cambio solo del texto de un lugar sigue yendo por `updateBookingDetails` (autoguardado).
 */
export async function updateBookingLocation(input: { bookingId: string; kind: LocationKind; text?: string | null }): Promise<BookingActionResult> {
  if (input?.kind !== "google_meet" && input?.kind !== "manual") return { ok: false, error: "Elegí dónde es la reunión." };
  const found = await visibleBooking(input.bookingId);
  if (found.error !== undefined) return { ok: false, error: found.error };
  const { ctx, booking } = found;
  if (!isBookingStatus(booking.status) || !canEditLocation(booking.status)) return { ok: false, error: "Una reunión cancelada no se edita." };

  const service = await createServiceClient();
  let meetAllowed = false;
  if (input.kind === "google_meet" && booking.location_type !== "google_meet") {
    const { data: event } = await service.from("event_types").select("destination_calendar_id").eq("id", booking.event_type_id).maybeSingle();
    meetAllowed = await canHostCreateMeet(service, booking.workspace_id, booking.host_user_id, event?.destination_calendar_id ?? null);
  }
  const gi = (booking.metadata as { google_import?: { organizer_self?: boolean } } | null)?.google_import;
  const plan = planLocationEdit(
    {
      locationType: booking.location_type,
      locationText: booking.location_text,
      hasGoogleEvent: Boolean(booking.google_event_id),
      googleImport: gi ? { organizerSelf: gi.organizer_self !== false } : null,
    },
    { kind: input.kind, text: input.text ?? null },
    { meetAllowed },
  );
  if (!plan.ok) return { ok: false, error: plan.error };
  if (plan.change === "none") return { ok: true };

  const now = new Date();
  const patch: Record<string, unknown> = { ...plan.patch };
  if (plan.sync) Object.assign(patch, { google_sync_status: "pending", google_sync_error: null });
  const { data: updated, error } = await service.from("bookings").update(patch as never).eq("id", booking.id).neq("status_group", "cancelled").select("id");
  if (error) return { ok: false, error: `No pude guardar: ${error.message}` };
  if (!updated?.length) return { ok: false, error: "No pude guardar la ubicación." };

  await logAudit({
    supabase: service,
    workspaceId: booking.workspace_id,
    entityType: "booking",
    entityId: booking.id,
    action: "booking.updated",
    changes: {
      ...("location_type" in plan.patch && plan.patch.location_type !== booking.location_type
        ? { location_type: { old: booking.location_type, new: plan.patch.location_type ?? null } }
        : {}),
      ...("location_text" in plan.patch && plan.patch.location_text !== booking.location_text
        ? { location_text: { old: booking.location_text, new: plan.patch.location_text ?? null } }
        : {}),
    },
    performedBy: ctx.user.id,
  });

  await service.from("automation_events").insert({
    workspace_id: booking.workspace_id,
    event_type: "booking_updated",
    contact_id: booking.contact_id,
    payload: {
      booking_id: booking.id,
      event_type_id: booking.event_type_id,
      host_user_id: booking.host_user_id,
      fields: Object.keys(plan.patch).filter((k) => k !== "meet_url"),
    } as unknown as Json,
  });

  if (plan.sync) {
    const payload =
      plan.sync.action === "create"
        ? { booking_id: booking.id, action: "create", attempt: 0 }
        : {
            booking_id: booking.id,
            action: "update",
            location_changed: true,
            attempt: 0,
            ...(plan.sync.conference ? { conference: plan.sync.conference } : {}),
            ...(plan.sync.conference === "create" ? { conference_request_id: meetRequestId(booking.uid, now) } : {}),
          };
    await service.from("scheduled_jobs").insert({
      type: BOOKING_GOOGLE_SYNC_JOB,
      payload: payload as unknown as Json,
      run_at: now.toISOString(),
      status: "pending",
    });
  }

  revalidatePath(PATH);
  return { ok: true };
}

/**
 * Corregir la categoría de una agenda (F36).
 *
 * Cambia el snapshot: es la única vez que se toca, y a mano. El resto del
 * tiempo queda congelado a propósito.
 */
export async function fixBookingCategory(input: { bookingId: string; categoryId: string }): Promise<BookingActionResult> {
  const found = await visibleBooking(input.bookingId);
  if (found.error !== undefined) return { ok: false, error: found.error };
  const { ctx, booking } = found;

  const categories = (await listCategories(ctx.supabase, booking.workspace_id)).map(toCategoryRow);
  const snapshot = categorySnapshot(input.categoryId, categories);
  // `categorySnapshot` siempre devuelve el objeto: si el id no resuelve, sus
  // cuatro campos vienen en null. Eso es lo que hay que rechazar.
  if (!snapshot.area_id && !snapshot.type_id) return { ok: false, error: "Esa categoría no existe." };

  // Escribir es del servidor: `bookings` no tiene policy de UPDATE para el
  // usuario logueado.
  const service = await createServiceClient();
  const { data: updated, error } = await service
    .from("bookings")
    .update({ category_id: input.categoryId, category_snapshot: snapshot as unknown as Json })
    .eq("id", booking.id)
    .select("id");
  if (error) return { ok: false, error: `No pude guardar: ${error.message}` };
  if (!updated?.length) return { ok: false, error: "No pude guardar la categoría." };

  // Las grabaciones de esta reunion heredan su area y su tipo. Nunca tumba el cambio.
  await reclassifyCallsOfBooking(service, booking.id); // @plantilla-quitar(llamadas)

  await logAudit({
    supabase: service,
    workspaceId: booking.workspace_id,
    entityType: "booking",
    entityId: booking.id,
    action: "booking.updated",
    changes: { category_id: { old: booking.category_id, new: input.categoryId } },
    performedBy: ctx.user.id,
  });
  revalidatePath(PATH);
  return { ok: true };
}

/**
 * El link de Meet de una agenda recien creada. El evento de Google (y su link)
 * lo crea un job unos segundos despues, asi que el panel pregunta por aca hasta
 * que llega. Solo lectura, con la sesion: la RLS decide si la ve.
 */
export async function getBookingMeetState(input: { bookingId: string }): Promise<BookingActionResult<{ meetUrl: string | null; syncStatus: string }>> {
  const ctx = await getPermissionAction("bookings.view");
  if (!ctx) return { ok: false, error: "No tenés permiso para ver agendas." };
  const { data } = await ctx.supabase.from("bookings").select("meet_url, google_sync_status").eq("id", input.bookingId).maybeSingle();
  if (!data) return { ok: false, error: "No encontré esa agenda." };
  return { ok: true, data: { meetUrl: data.meet_url, syncStatus: data.google_sync_status } };
}

/** Volver a mandar la agenda a Google después de un fallo (F36). */
export async function retryBookingSync(input: { bookingId: string }): Promise<BookingActionResult> {
  const found = await visibleBooking(input.bookingId);
  if (found.error !== undefined) return { ok: false, error: found.error };
  const { booking } = found;

  const service = await createServiceClient();
  await service.from("bookings").update({ google_sync_status: "pending", google_sync_error: null }).eq("id", booking.id);
  await service.from("scheduled_jobs").insert({
    type: BOOKING_GOOGLE_SYNC_JOB,
    payload: { booking_id: booking.id, action: booking.google_event_id ? "update" : "create", attempt: 0 } as unknown as Json,
    run_at: new Date().toISOString(),
    status: "pending",
  });
  revalidatePath(PATH);
  return { ok: true };
}

/**
 * Agendar a mano (F37).
 *
 * Pasa por la misma función que la página pública, así la agenda queda igual
 * de completa: contacto, asignación, historial, automatizaciones y jobs.
 */
export async function bookManually(input: {
  eventTypeId: string;
  startUtc: string;
  timezone: string;
  responses: Record<string, unknown>;
  contactId?: string | null;
  ignoreMinimumNotice?: boolean;
}): Promise<BookingActionResult<{ uid: string; bookingId: string }>> {
  const ctx = await getPermissionAction("bookings.manage");
  if (!ctx) return { ok: false, error: "No tenés permiso para agendar." };

  const service = await createServiceClient();
  const { data: event } = await ctx.supabase.from("event_types").select("id, owner_user_id").eq("id", input.eventTypeId).eq("workspace_id", ctx.workspace.id).maybeSingle();
  if (!event) return { ok: false, error: "No encontré ese evento." };

  // Un contacto elegido tiene que ser uno que quien agenda VE (RLS: alcance de leads) y de este negocio. Sin esto,
  // con el id de un contacto ajeno se agendaba sobre el y quedaba como setter (y `create_booking` no mira el
  // workspace del contacto). Mismo control que `bookManuallyQuick`.
  if (input.contactId) {
    const { data: contact } = await ctx.supabase
      .from("contacts")
      .select("id")
      .eq("id", input.contactId)
      .eq("workspace_id", ctx.workspace.id)
      .is("deleted_at", null)
      .maybeSingle();
    if (!contact) return { ok: false, error: "No encontré ese contacto." };
  }

  const result = await createBooking(service, {
    eventTypeId: input.eventTypeId,
    startUtc: input.startUtc,
    inviteeTz: input.timezone,
    responses: input.responses,
    contactId: input.contactId ?? null,
    origin: "manual",
    createdBy: ctx.user.id,
    ignoreMinimumNotice: input.ignoreMinimumNotice,
  });

  if (!result.ok) return { ok: false, error: result.message ?? messageFor(result.reason), alternatives: result.alternatives };
  if (!result.uid) return { ok: false, error: "No pude agendar." };

  // Agendar en el evento de OTRA persona (un setter que le pone la llamada al
  // closer): si el contacto no tiene setter, queda quien agendó. Así la sigue
  // viendo (\`can_see_booking\`, 00241: el setter del contacto ve sus reuniones).
  // Nunca pisa un setter que ya estaba, y un fallo no tumba la reunión.
  if (event.owner_user_id !== ctx.user.id) {
    try {
      await assignSetterIfEmpty(service, ctx.workspace.id, result.contactId, ctx.user.id);
    } catch (err) {
      console.error("[bookManually] no pude asignar el setter", err instanceof Error ? err.message : "error");
    }
  }

  // El anfitrión se entera, salvo que sea quien agendó.
  await notifyBooking(service, result.bookingId, "booking_created", { actorUserId: ctx.user.id });
  revalidatePath(PATH);
  return { ok: true, data: { uid: result.uid, bookingId: result.bookingId } };
}

/**
 * Agendar a mano en un solo paso (octubre 2026): titulo (o un evento), invitado,
 * dia, hora, duracion y notas, como en Google Calendar. El horario es libre; la
 * base solo impide que el anfitrion tenga dos reuniones a la vez. Ver
 * `lib/scheduling/booking/manual.ts`.
 */
export async function bookManuallyQuick(input: ManualBookingInput): Promise<BookingActionResult<{ bookingId: string }>> {
  const ctx = await getPermissionAction("bookings.manage");
  if (!ctx) return { ok: false, error: "No tenés permiso para agendar." };

  const checked = planManualBooking(input ?? {});
  if (!checked.ok) return { ok: false, error: checked.error };
  // Elegir a mano quién atiende un rotatorio (RR-10) es de quien configura agendas ajenas o los rotatorios.
  if (checked.plan.roundRobinHostUserId && !ctx.can("scheduling.manage_others") && !ctx.can("scheduling.team_events")) {
    return { ok: false, error: "No tenés permiso para elegir quién atiende: dejá que decida el reparto." };
  }

  const service = await createServiceClient();
  const members = await getWorkspaceMembers(ctx.workspace.id);
  const hostId = checked.plan.eventTypeId ? null : (checked.plan.hostUserId ?? ctx.user.id);
  const result = await createManualBooking(service, {
    workspaceId: ctx.workspace.id,
    workspaceTimezone: (ctx.workspace as { timezone?: string }).timezone ?? "UTC",
    actorUserId: ctx.user.id,
    plan: checked.plan,
    hostName: hostId && hostId !== ctx.user.id ? (members.find((m) => m.userId === hostId)?.name ?? null) : null,
    hostNameOf: (userId) => members.find((m) => m.userId === userId)?.name ?? null,
  });
  if (!result.ok) return { ok: false, error: result.error, alternatives: result.alternatives };

  // Igual que `bookManually`: si la reunion es de OTRA persona y el contacto no
  // tiene setter, queda quien agendo. Nunca pisa un setter ni tumba la reunion.
  if (result.hostUserId !== ctx.user.id) {
    try {
      await assignSetterIfEmpty(service, ctx.workspace.id, result.contactId, ctx.user.id);
    } catch (err) {
      console.error("[bookManuallyQuick] no pude asignar el setter", err instanceof Error ? err.message : "error");
    }
  }

  await notifyBooking(service, result.bookingId, "booking_created", { actorUserId: ctx.user.id });
  revalidatePath(PATH);
  return { ok: true, data: { bookingId: result.bookingId } };
}

function messageFor(reason: string): string {
  switch (reason) {
    case "not_found":
      return "No encontré ese evento.";
    case "slot_taken":
      return "Ese horario se acaba de ocupar.";
    case "slot_unavailable":
      return "Ese horario no está disponible. Probá con 'ignorar el aviso mínimo' o elegí otro.";
    case "temporarily_unavailable":
      return "No pude confirmar con Google. Probá de nuevo en un momento.";
    default:
      return "Revisá los datos e intentá de nuevo.";
  }
}

/** Buscar contactos para el paso 2 del agendar manual (F37). */
export async function searchContactsForBooking(term: string): Promise<Array<{ id: string; name: string; detail: string; timezone: string | null; email: string | null; phone: string | null }>> {
  const ctx = await getPermissionAction("bookings.manage");
  if (!ctx) return [];

  let query = ctx.supabase
    .from("contacts")
    .select("id, display_name, email, phone, timezone")
    .eq("workspace_id", ctx.workspace.id)
    .is("deleted_at", null)
    .order("last_interaction_at", { ascending: false, nullsFirst: false })
    .limit(10);

  // `sanitizeSearch` saca lo que rompe el filtro `or` (comas, parentesis) y los comodines; el `_` tambien.
  const needle = sanitizeSearch(term).replace(/_/g, "");
  if (needle) {
    const like = `%${needle}%`;
    query = query.or(`display_name.ilike.${like},email.ilike.${like},phone.ilike.${like}`);
  }

  const { data } = await query;
  return (data ?? []).map((c) => ({
    id: c.id,
    name: c.display_name ?? "Sin nombre",
    detail: [c.email, c.phone].filter(Boolean).join(" · ") || "Sin datos de contacto",
    timezone: c.timezone,
    email: c.email,
    phone: c.phone,
  }));
}

/**
 * Los horarios libres de un evento para el agendar manual (F37).
 *
 * Es la misma función que usa la página pública: el equipo no puede agendar
 * en un hueco que el invitado no vería.
 */
export async function slotsForManualBooking(input: {
  eventTypeId: string;
  from: string;
  to: string;
  timezone: string;
  ignoreMinimumNotice?: boolean;
}): Promise<Record<string, Array<{ startUtc: string; endUtc: string }>>> {
  const ctx = await getPermissionAction("bookings.manage");
  if (!ctx) return {};

  // El evento tiene que ser del negocio de la sesión (y verse con ella): el resto lo lee el cliente de servicio.
  const { data: event } = await ctx.supabase.from("event_types").select("id").eq("id", input.eventTypeId).eq("workspace_id", ctx.workspace.id).maybeSingle();
  if (!event) return {};

  const result = await getPublicSlots(await createServiceClient(), {
    eventTypeId: input.eventTypeId,
    from: input.from,
    to: input.to,
    timezone: input.timezone,
    ignoreMinimumNotice: input.ignoreMinimumNotice,
  });
  return result.ok ? result.slots : {};
}
