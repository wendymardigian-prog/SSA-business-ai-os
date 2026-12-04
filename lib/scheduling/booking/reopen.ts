/**
 * Reabrir una agenda cancelada. Solo lo hace una persona del equipo, desde el detalle de la reunión.
 *
 * Cancelar borra el evento de Google (o ya lo borraron ahí, si la canceló la ida y vuelta de 00430), así que reabrir
 * decide qué pasa con Google: con `recreateGoogle` se crea un evento nuevo (Google le manda al invitado una invitación
 * nueva, con otro link de Meet); sin eso, la reunión queda activa solo en la plataforma.
 *
 * No se repite «agenda creada» (no sale `booking_created`): solo `booking_status_changed`. Sí se vuelven a programar
 * el fin de la reunión y los avisos relativos a la hora. Una reunión de una serie de Servicios no se reabre: al
 * cancelarse, su vuelta ya volvió a «por agendar».
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/types/database";
import { logAudit } from "@/lib/audit";
import { evaluateTransition, isActive, TRANSITION_REASON_TEXT } from "@/lib/scheduling/booking-status";
import type { BookingStatus } from "@/lib/scheduling/types";
import { syncRelativeJobs } from "@/lib/scheduling/automation/relative";
import { googleImportOf } from "@/lib/google-calendar/import-meta";
import { BOOKING_ENDED_JOB, BOOKING_GOOGLE_SYNC_JOB } from "@/lib/jobs/handlers/booking-sync";

type Db = SupabaseClient<Database>;

export interface ReopenInput {
  bookingId: string;
  status: BookingStatus;
  /** Volver a crear el evento en Google (y que Google le mande la invitación al invitado). */
  recreateGoogle: boolean;
  actorUserId: string | null;
  now?: Date;
}

export type ReopenResult =
  | { ok: true; bookingId: string; google: "recreated" | "not_recreated" }
  | { ok: false; status: number; message: string };

export const REOPEN_SERIES_MESSAGE =
  "Esta reunión es parte de una serie: al cancelarse, su vuelta volvió a «por agendar». Agendala de nuevo desde la ficha del servicio.";
export const REOPEN_OVERLAP_MESSAGE =
  "Ese horario ya lo ocupa otra reunión de quien atiende: no se puede reabrir. Mové o cancelá la otra primero.";

export async function reopenBooking(service: Db, input: ReopenInput): Promise<ReopenResult> {
  const now = input.now ?? new Date();

  const { data: booking } = await service.from("bookings").select("*").eq("id", input.bookingId).maybeSingle();
  if (!booking) return { ok: false, status: 404, message: "No encontré la reunión." };
  if (booking.status_group !== "cancelled") return { ok: false, status: 409, message: "La reunión no está cancelada." };
  if (typeof (booking.metadata as { series_id?: unknown } | null)?.series_id === "string") {
    return { ok: false, status: 409, message: REOPEN_SERIES_MESSAGE };
  }

  const verdict = evaluateTransition(booking.status as BookingStatus, input.status, booking, now, { allowReopen: true });
  if (!verdict.ok) {
    return { ok: false, status: 409, message: verdict.reason ? TRANSITION_REASON_TEXT[verdict.reason] : "Ese cambio de estado no se puede." };
  }

  // Una reunión que vino de Google (00510) apunta a su evento importado, que ya no existe: no se recrea. Tampoco
  // tiene sentido crear un evento para una reunión que ya terminó.
  const recreate = input.recreateGoogle && !googleImportOf(booking.metadata) && Date.parse(booking.end_at) > now.getTime();

  const { data: updated, error } = await service
    .from("bookings")
    .update({
      status: input.status,
      status_changed_at: now.toISOString(),
      status_changed_by: input.actorUserId,
      cancelled_at: null,
      cancelled_by_type: null,
      cancelled_by_user_id: null,
      cancellation_reason: null,
      // El evento viejo está borrado en Google: si quedara apuntado, una lectura completa de Google la volvería a
      // cancelar. El job de crear guarda el nuevo.
      google_event_id: null,
      google_sync_status: recreate ? "pending" : "not_applicable",
      google_sync_error: null,
    })
    .eq("id", booking.id)
    // Solo si sigue cancelada: dos personas reabriendo a la vez no se pisan.
    .eq("status_group", "cancelled")
    .select("id");
  if (error) {
    // 23P01: la exclusión de la base (dos reuniones activas a la vez del mismo anfitrión).
    if ((error as { code?: string }).code === "23P01") return { ok: false, status: 409, message: REOPEN_OVERLAP_MESSAGE };
    console.error("[agenda] no pude reabrir:", error.message);
    return { ok: false, status: 500, message: "No pude reabrir la reunión." };
  }
  if (!updated?.length) return { ok: false, status: 409, message: "Alguien la cambió recién: actualizá la página." };

  const google = recreate ? "recreated" : "not_recreated";

  await logAudit({
    supabase: service,
    workspaceId: booking.workspace_id,
    entityType: "booking",
    entityId: booking.id,
    action: "booking.reopened",
    changes: { status: { old: booking.status, new: input.status } },
    metadata: { google, previous_reason: booking.cancellation_reason ?? null },
    performedBy: input.actorUserId,
  });

  const endsLater = Date.parse(booking.end_at) > now.getTime();
  const jobs: Database["public"]["Tables"]["scheduled_jobs"]["Insert"][] = [];
  if (recreate) {
    jobs.push({
      type: BOOKING_GOOGLE_SYNC_JOB,
      payload: { booking_id: booking.id, action: "create", attempt: 0 } as unknown as Json,
      run_at: now.toISOString(),
      status: "pending",
    });
  }
  if (isActive(input.status) && endsLater) {
    jobs.push({
      type: BOOKING_ENDED_JOB,
      payload: { booking_id: booking.id } as unknown as Json,
      run_at: booking.end_at,
      status: "pending",
    });
  }
  if (jobs.length > 0) {
    const { error: jobsError } = await service.from("scheduled_jobs").insert(jobs);
    if (jobsError) console.error("[agenda] no pude programar los jobs de la reunión reabierta:", jobsError.message);
  }

  if (isActive(input.status) && endsLater) {
    try {
      await syncRelativeJobs(
        service,
        {
          id: booking.id,
          workspace_id: booking.workspace_id,
          event_type_id: booking.event_type_id,
          host_user_id: booking.host_user_id,
          origin: booking.origin,
          status: input.status,
          category_snapshot: booking.category_snapshot as never,
          metadata: booking.metadata as never,
          start_at: booking.start_at,
          end_at: booking.end_at,
          created_at: booking.created_at,
          reschedule_count: booking.reschedule_count ?? 0,
        },
        now,
      );
    } catch (err) {
      console.error("[agenda] no pude reprogramar los avisos de la reunión reabierta:", err instanceof Error ? err.message : err);
    }
  }

  // «Agenda creada» no se repite: solo el cambio de estado.
  const { error: eventError } = await service.from("automation_events").insert({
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
      reopened: true,
    } as unknown as Json,
  });
  if (eventError) console.error("[agenda] no pude emitir el cambio de estado:", eventError.message);

  return { ok: true, bookingId: booking.id, google };
}

