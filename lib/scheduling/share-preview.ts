/**
 * La tarjeta de un link de agenda (ver `lib/og/share.ts`). SOLO servidor. Recibe un evento que
 * `findPublicEvent` ya dio por público: uno inactivo nunca llega acá. Si no se puede leer la
 * marca devuelve null: mejor sin tarjeta que con el logo de otro negocio.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { SHARE_WORKSPACE_COLUMNS, buildShareData, type ShareData } from "@/lib/og/share";
import { eventShareText } from "@/lib/og/text";
import { targetLinkOwner, type PublicEventTarget } from "@/lib/scheduling/data/slots-input";

export async function loadEventShare(service: SupabaseClient<Database>, target: PublicEventTarget): Promise<ShareData | null> {
  const { event } = target;
  // Un evento rotatorio (00557) se comparte con el usuario y el nombre del negocio.
  const owner = targetLinkOwner(target);
  try {
    const { data: workspace, error } = await service.from("workspaces").select(SHARE_WORKSPACE_COLUMNS).eq("id", event.workspace_id).maybeSingle();
    if (error || !workspace) return null;
    return buildShareData(
      workspace,
      `/calendario/${encodeURIComponent(owner.username)}/${encodeURIComponent(event.slug)}`,
      eventShareText({ title: event.title, hostName: owner.displayName, durationMinutes: event.duration_minutes, description: event.description_md }),
    );
  } catch (error) {
    console.error("[vista previa] no pude leer la marca del evento:", error instanceof Error ? error.message : String(error));
    return null;
  }
}
