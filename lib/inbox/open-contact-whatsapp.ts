/**
 * El chat de WhatsApp de un contacto en un número del negocio, para ir a la bandeja: el que ya hay o, si
 * todavía no escribió, uno nuevo y vacío (`ensureWhatsappChat`, no manda nada). Lo usan el botón del teléfono
 * en una reunión y el link `{{contact.inbox_link}}` (`/dashboard/inbox/abrir/<contacto>`).
 *
 * Solo servidor y con el cliente de SERVICIO: quien llama ya leyó el contacto con la sesión (la RLS decidió
 * que lo ve) y pasa los permisos y el workspace de la sesión. Los números que se usan son solo los de
 * WhatsApp (Evolution) donde el rol puede responder. Con más de uno y sin `channelId`, si ya hay chat en uno
 * se usa ese; si no, devuelve la lista para que la pantalla pregunte desde cuál.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import type { RolePermissions } from "@/lib/auth/permissions";
import { canReplyChannel } from "@/lib/inbox/channel-access";
import { accountLabel } from "@/lib/inbox/accounts";
import { ensureWhatsappChat } from "@/lib/inbox/start-whatsapp";

type Client = SupabaseClient<Database>;

export type OpenContactWhatsappResult =
  | { ok: true; conversationId: string }
  | { ok: true; pickChannel: Array<{ id: string; label: string }> }
  | { ok: false; error: string };

export async function openContactWhatsappChat(
  service: Client,
  input: {
    workspaceId: string;
    permissions: Pick<RolePermissions, "channels">;
    contactId: string;
    /** El teléfono a usar si hay que abrir el chat (por ejemplo, el que dejó en la reunión). Si no, el del contacto. */
    phone?: string | null;
    channelId?: string | null;
  },
): Promise<OpenContactWhatsappResult> {
  const [{ data: channels }, { data: contact }] = await Promise.all([
    service
      .from("channels")
      .select("id, platform, provider, display_name, username, evolution_instance")
      .eq("workspace_id", input.workspaceId)
      .eq("platform", "whatsapp")
      .eq("provider", "evolution")
      .eq("is_active", true)
      .order("created_at", { ascending: true }),
    service.from("contacts").select("id, phone, whatsapp_phone, deleted_at").eq("id", input.contactId).eq("workspace_id", input.workspaceId).maybeSingle(),
  ]);
  if (!contact || contact.deleted_at) return { ok: false, error: "No encontré el contacto." };

  const usable = (channels ?? []).filter((c) => canReplyChannel(input.permissions, c.id));
  if (usable.length === 0) {
    return { ok: false, error: (channels ?? []).length === 0 ? "No hay un WhatsApp conectado." : "Tu rol no puede escribir por WhatsApp." };
  }

  let channel = input.channelId ? usable.find((c) => c.id === input.channelId) : usable.length === 1 ? usable[0] : undefined;
  if (input.channelId && !channel) return { ok: false, error: "No podés escribir desde ese número." };
  if (!channel) {
    // Si ya hay chat en uno de sus números, se usa ese: no hace falta preguntar.
    const { data: existing } = await service
      .from("conversations")
      .select("channel_id")
      .eq("contact_id", contact.id)
      .in(
        "channel_id",
        usable.map((c) => c.id),
      )
      .is("deleted_at", null)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(1)
      .maybeSingle();
    channel = existing ? usable.find((c) => c.id === existing.channel_id) : undefined;
    if (!channel) return { ok: true, pickChannel: usable.map((c) => ({ id: c.id, label: accountLabel(c) })) };
  }

  const { data: conv } = await service.from("conversations").select("id, deleted_at").eq("channel_id", channel.id).eq("contact_id", contact.id).maybeSingle();
  if (conv?.deleted_at) return { ok: false, error: "El chat con este contacto en ese número se eliminó de la bandeja." };
  if (conv) return { ok: true, conversationId: conv.id };

  const result = await ensureWhatsappChat(service, {
    workspaceId: input.workspaceId,
    channel: { id: channel.id, evolutionInstance: channel.evolution_instance },
    contactId: contact.id,
    phone: input.phone || contact.phone || contact.whatsapp_phone,
    preview: "",
  });
  if (!result.ok) return { ok: false, error: result.message };
  return { ok: true, conversationId: result.conversationId };
}
