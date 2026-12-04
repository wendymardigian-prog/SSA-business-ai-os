/**
 * Las variables `booking.*` en el contexto de un flow (F47). Solo servidor.
 *
 * Se arman una vez por evento y valen para todos los flujos que ese evento
 * dispare. Se guardan en `variables` de la sesión, que es lo ÚNICO que
 * sobrevive a un Delay: si el flujo espera dos horas y después manda el
 * mensaje, las variables tienen que seguir ahí.
 *
 * `trigger_scope: "booking"` es la marca de "este flujo arrancó por la
 * agenda". La usa `send_email` para mandar igual aunque el contacto esté
 * marcado "no contactar": una confirmación de una reunión que la persona
 * pidió no es una comunicación comercial.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import type { Booking } from "../types";
import { bookingVariables, emptyBookingVariables } from "./variables";
import { eventPublicUrl, publicBaseUrl } from "../public-url";
import { eventOwnerUsername } from "../data/public-booking";
import { guestEmailsSuppressed } from "../booking/guest-email-limit";
import { profileWhatsapp } from "@/lib/account/whatsapp";
import { firstNameOf } from "@/lib/flow-engine/variable-catalog";

type Db = SupabaseClient<Database>;

export const BOOKING_TRIGGER_SCOPE = "booking";

/**
 * Las variables de una agenda, listas para el contexto del flow.
 *
 * Devuelve `{}` si la fila no alcanza para armarlas: mejor que el mensaje
 * muestre el texto sin la variable a que muestre `{{booking.start_invitee}}`.
 */
export async function bookingContextVariables(supabase: Db, booking: Record<string, unknown>): Promise<Record<string, unknown>> {
  const workspaceId = String(booking.workspace_id ?? "");
  const eventTypeId = String(booking.event_type_id ?? "");
  const hostUserId = String(booking.host_user_id ?? "");
  if (!workspaceId || !eventTypeId) return {};

  const [{ data: event }, { data: profile }, { data: workspace }, hostWhatsapp] = await Promise.all([
    supabase.from("event_types").select("title, duration_minutes, slug, is_internal, owner_user_id").eq("id", eventTypeId).maybeSingle(),
    supabase.from("scheduling_profiles").select("display_name, timezone").eq("workspace_id", workspaceId).eq("user_id", hostUserId).maybeSingle(),
    supabase.from("workspaces").select("scheduling_public_base_url, timezone").eq("id", workspaceId).maybeSingle(),
    hostWhatsappOf(supabase, hostUserId),
  ]);
  if (!event) return {};

  const baseUrl = publicBaseUrl(workspace as { scheduling_public_base_url?: string | null } | null);
  const vars = bookingVariables(
    booking as unknown as Booking,
    { title: event.title, duration_minutes: event.duration_minutes },
    {
      name: profile?.display_name ?? "El equipo",
      firstName: firstNameOf(profile?.display_name),
      timezone: profile?.timezone ?? (workspace as { timezone?: string } | null)?.timezone ?? "UTC",
      whatsapp: hostWhatsapp,
    },
    { baseUrl },
  );

  // `{{scheduling.link}}`, el link para volver a agendar que usa la plantilla de cancelacion. Sin esto, el
  // texto llegaba tal cual al invitado. Una reunion sin evento no tiene pagina publica. El usuario es el del dueño
  // del evento, no el del anfitrion: en una reunion reasignada no son la misma persona.
  const ownerUsername = event.is_internal ? null : await eventOwnerUsername(supabase, workspaceId, event.owner_user_id);
  const link = ownerUsername ? eventPublicUrl(baseUrl, ownerUsername, event.slug) : "";

  return {
    booking: vars,
    scheduling: { link },
    trigger_scope: BOOKING_TRIGGER_SCOPE,
    // Una reserva publica pasada del tope por direccion (lib/scheduling/booking/guest-email-limit.ts): `send_email`
    // no le manda nada al contacto.
    ...(guestEmailsSuppressed(booking.metadata) ? { booking_guest_emails_suppressed: true } : {}),
  };
}

/**
 * `{{booking.host_whatsapp}}`: el WhatsApp que quien atiende cargó en Mi cuenta → Perfil. Lo lee el cliente de servicio
 * de la cola de eventos (la RLS de `user_profiles` deja ver solo la fila propia: con otra sesión queda vacío). Un error o
 * una persona sin número dejan `null`: el paso que le escribe se saltea con su motivo, y nunca tumba el flujo.
 */
async function hostWhatsappOf(supabase: Db, hostUserId: string): Promise<string | null> {
  if (!hostUserId) return null;
  try {
    const { data, error } = await supabase
      .from("user_profiles")
      .select("phone, whatsapp_phone, whatsapp_same_as_phone")
      .eq("user_id", hostUserId)
      .maybeSingle();
    if (error) {
      console.error("[booking-context] no pude leer el WhatsApp de quien atiende:", error.message);
      return null;
    }
    return profileWhatsapp(data);
  } catch (err) {
    console.error("[booking-context] no pude leer el WhatsApp de quien atiende:", err instanceof Error ? err.message : String(err));
    return null;
  }
}

/** Las variables vacías, para que un flujo sin agenda no muestre `{{…}}`. */
export function emptyBookingContext(): Record<string, unknown> {
  return { booking: emptyBookingVariables() };
}
