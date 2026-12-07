"use server";

import { getAnyPermissionAction } from "@/lib/auth/guards";
import { createServiceClient } from "@/lib/supabase/server";
import { openContactWhatsappChat, type OpenContactWhatsappResult } from "@/lib/inbox/open-contact-whatsapp";

/**
 * El botón del teléfono en el panel de una reunión, cuando todavía no hay chat
 * de WhatsApp con ese contacto: comprueba en Evolution que el número tiene
 * WhatsApp, abre la conversación (vacía, no manda nada) y devuelve su id para
 * ir a la bandeja.
 *
 * Mismos permisos que ver el detalle (`scheduling.use` o `bookings.view`); la
 * reunión se lee con la sesión, así que la RLS decide si la ve. El número del
 * negocio tiene que ser uno donde su rol pueda responder. Con más de uno y sin
 * `channelId`, devuelve la lista para que la pantalla pregunte desde cuál.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type StartBookingWhatsappResult = OpenContactWhatsappResult;

export async function startBookingWhatsappChat(input: { bookingId: string; channelId?: string | null }): Promise<StartBookingWhatsappResult> {
  if (!UUID.test(input?.bookingId ?? "") || (input.channelId != null && !UUID.test(input.channelId))) return { ok: false, error: "Pedido inválido." };
  const ctx = await getAnyPermissionAction(["scheduling.use", "bookings.view"]);
  if (!ctx) return { ok: false, error: "No tenés permiso para ver esta agenda." };

  const { data: booking } = await ctx.supabase
    .from("bookings")
    .select("id, contact_id, booker_phone")
    .eq("id", input.bookingId)
    .eq("workspace_id", ctx.workspace.id)
    .maybeSingle();
  if (!booking) return { ok: false, error: "No encontré esa agenda." };

  const service = await createServiceClient();
  return openContactWhatsappChat(service, {
    workspaceId: ctx.workspace.id,
    permissions: ctx.permissions,
    contactId: booking.contact_id,
    phone: booking.booker_phone,
    channelId: input.channelId ?? null,
  });
}
