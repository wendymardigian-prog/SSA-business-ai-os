/**
 * La reunión que viene de una respuesta de formulario (00540): el link a la agenda lleva `rid` = número de
 * respuesta y, al reservar, la reunión queda unida a esa respuesta (`bookings.form_submission_id`).
 *
 * El número es correlativo y se puede adivinar, así que SOLO se une si la respuesta es del MISMO contacto que la
 * reunión (la agenda resolvió el contacto por el email o el teléfono que llegaron precargados: es el mismo, sin crear
 * otro). Una respuesta sin contacto, de otro contacto o de otro negocio no se une. Una reunión que ya tiene respuesta
 * no se cambia. `create_booking` no se toca: esto corre después, con el cliente de servicio, y nunca lanza.
 *
 * Al unirla se encola `refresh_description` para el evento de Google: el `create` lo encoló `create_booking` antes de
 * esta unión y puede haber corrido sin las respuestas. Si el evento todavía no existe, ese job no hace nada (el create
 * ya las lee). La clave de dedupe evita dos iguales pendientes.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { scheduleJob } from "@/lib/scheduler";

type Db = SupabaseClient<Database>;

export type BookingLinkResult = "linked" | "no_rid" | "no_booking" | "already_linked" | "no_submission" | "other_contact" | "error";

/** ¿Se puede unir? PURO. */
export function bookingLinkDecision(
  booking: { workspace_id: string; contact_id: string | null; form_submission_id?: string | null } | null,
  submission: { workspace_id: string; contact_id: string | null } | null,
): Exclude<BookingLinkResult, "no_rid" | "error"> | "ok" {
  if (!booking) return "no_booking";
  if (booking.form_submission_id) return "already_linked";
  if (!submission || submission.workspace_id !== booking.workspace_id) return "no_submission";
  if (!submission.contact_id || !booking.contact_id || submission.contact_id !== booking.contact_id) return "other_contact";
  return "ok";
}

export async function linkBookingToSubmission(service: Db, input: { bookingId: string; rid: string | null | undefined }): Promise<BookingLinkResult> {
  const rid = typeof input.rid === "string" && /^[1-9][0-9]{0,17}$/.test(input.rid) ? input.rid : null;
  if (!rid) return "no_rid";
  try {
    const { data: booking } = await service.from("bookings").select("workspace_id, contact_id, form_submission_id").eq("id", input.bookingId).maybeSingle();
    if (!booking) return "no_booking";
    const { data: submission } = await service
      .from("form_submissions")
      .select("id, workspace_id, contact_id")
      .eq("workspace_id", booking.workspace_id)
      .eq("number", Number(rid))
      .maybeSingle();
    const decision = bookingLinkDecision(booking as { workspace_id: string; contact_id: string | null; form_submission_id?: string | null }, submission ?? null);
    if (decision !== "ok") return decision;
    const { error } = await service
      .from("bookings")
      .update({ form_submission_id: submission!.id } as never)
      .eq("id", input.bookingId)
      .is("form_submission_id", null);
    if (error) {
      console.error(`[forms] no pude unir la reunión con la respuesta (booking=${input.bookingId}, code=${error.code ?? "?"})`);
      return "error";
    }
    try {
      await scheduleJob(service, "booking_google_sync", { booking_id: input.bookingId, action: "refresh_description" }, new Date(), `booking-desc:${input.bookingId}`);
    } catch (err) {
      // Un 23505 es un refresco igual ya pendiente; cualquier otro error no frena la unión.
      const code = (err as { code?: string } | null)?.code;
      if (code !== "23505") console.error(`[forms] no pude encolar la descripción de la reunión (booking=${input.bookingId}, code=${code ?? "?"})`);
    }
    return "linked";
  } catch (err) {
    console.error(`[forms] fallo al unir la reunión con la respuesta (booking=${input.bookingId}):`, err instanceof Error ? err.message : "error");
    return "error";
  }
}
