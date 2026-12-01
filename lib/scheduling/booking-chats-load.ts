/**
 * La columna «WhatsApp» de la tabla de Agenda: el chat de WhatsApp de cada contacto de la PÁGINA visible y cuántos
 * mensajes tiene sin leer, más si quien mira puede iniciar un chat (tiene un número de WhatsApp donde su rol responde).
 *
 * Las conversaciones se leen con la SESIÓN: la RLS decide qué chats ve (y por lo tanto qué cuenta), igual que el panel
 * de la reunión. Los números del negocio, con el cliente de servicio, filtrados por el workspace de la sesión. Nunca
 * lanza: ante un error, sin chats y sin botón de iniciar.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { canReplyChannel } from "@/lib/inbox/channel-access";
import type { RolePermissions } from "@/lib/auth/permissions";
import { whatsappChatsByContact, type BookingWhatsappChats } from "./booking-detail-view";

type Db = SupabaseClient<Database>;

export type { BookingWhatsappChats };

const EMPTY: BookingWhatsappChats = { byContact: {}, canStart: false };
const PER_CALL = 100;

export async function loadBookingWhatsappChats(
  session: Db,
  service: Db,
  workspaceId: string,
  permissions: RolePermissions,
  contactIds: string[],
): Promise<BookingWhatsappChats> {
  const ids = [...new Set(contactIds.filter(Boolean))];
  if (ids.length === 0) return EMPTY;
  try {
    const chatsPromise = (async () => {
      const rows: Array<{ id: string; contact_id: string | null; unread_count: number | null }> = [];
      for (let i = 0; i < ids.length; i += PER_CALL) {
        const { data, error } = await session
          .from("conversations")
          .select("id, contact_id, unread_count, last_message_at")
          .eq("workspace_id", workspaceId)
          .eq("platform", "whatsapp")
          .in("contact_id", ids.slice(i, i + PER_CALL))
          .is("deleted_at", null)
          .order("last_message_at", { ascending: false, nullsFirst: false });
        if (error) return {};
        rows.push(...((data ?? []) as typeof rows));
      }
      return whatsappChatsByContact(rows);
    })();
    const channelsPromise = service
      .from("channels")
      .select("id")
      .eq("workspace_id", workspaceId)
      .eq("platform", "whatsapp")
      .eq("provider", "evolution")
      .eq("is_active", true)
      .then((r) => (r.error ? [] : (r.data ?? [])));
    const [byContact, channels] = await Promise.all([chatsPromise, channelsPromise]);
    return { byContact, canStart: channels.some((c) => canReplyChannel(permissions, c.id)) };
  } catch (err) {
    console.error("[agenda] no pude leer los chats de WhatsApp de la lista:", err instanceof Error ? err.message : "error");
    return EMPTY;
  }
}
