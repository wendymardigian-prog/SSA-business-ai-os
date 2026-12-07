/**
 * Registra los avisos de entrega y lectura (00558).
 *
 * La unica puerta es `record_message_receipts` (solo service_role): busca los
 * mensajes por su id de la plataforma dentro del canal, solo avanza y no
 * escribe si no cambia nada.
 *
 * Nunca lanza: un aviso que no se pudo guardar no puede tumbar un webhook.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import type { ReceiptKind } from "@/lib/messages/receipts";

type Db = SupabaseClient<Database>;

export async function recordMessageReceipts(
  service: Db,
  args: {
    workspaceId: string;
    channelId: string;
    platformIds: string[];
    kind: ReceiptKind;
    at?: string | null;
  },
): Promise<number> {
  const ids = args.platformIds.filter((id) => typeof id === "string" && id.trim());
  if (ids.length === 0) return 0;
  try {
    const { data, error } = await service.rpc("record_message_receipts", {
      p_workspace_id: args.workspaceId,
      p_channel_id: args.channelId,
      p_platform_ids: ids,
      p_kind: args.kind,
      ...(args.at ? { p_at: args.at } : {}),
    });
    if (error) {
      console.error("[receipts] no pude guardar el aviso:", error.message);
      return 0;
    }
    return typeof data === "number" ? data : 0;
  } catch (err) {
    console.error("[receipts] no pude guardar el aviso:", err instanceof Error ? err.message : "error");
    return 0;
  }
}
