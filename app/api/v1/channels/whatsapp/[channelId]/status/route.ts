import { NextRequest, NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { getPermissionAction } from "@/lib/auth/guards";
import { createServiceClient } from "@/lib/supabase/server";
import { getConnectionState } from "@/lib/evolution-client";
import { getEvolutionConfig } from "@/lib/evolution-config";
import { refreshWhatsappIdentity } from "@/lib/whatsapp-identity";
import { scheduleWhatsappGapSync } from "@/lib/whatsapp-history/gap-sync";

/**
 * GET /api/v1/channels/whatsapp/[channelId]/status
 *
 * Estado real, preguntandole a Evolution. El webhook connection.update ya
 * mantiene la columna al dia, pero esto sirve para el boton "Actualizar" y para
 * cuando el webhook no llego (por ejemplo si la instancia se creo antes de que
 * el webhook estuviera configurado).
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ channelId: string }> },
) {
  const { channelId } = await params;
  const ctx = await getPermissionAction("channels.manage");
  if (!ctx) {
    return NextResponse.json({ error: "No tenés permiso para administrar los canales" }, { status: 403 });
  }

  // Con el de servicio: desde la 00143 `read_secret` solo la ejecuta el
  // servidor. El workspace sale del guard de Admin, no del pedido.
  const config = await getEvolutionConfig(await createServiceClient(), ctx.workspace.id);
  if (!config) {
    return NextResponse.json({ error: "WhatsApp no esta configurado" }, { status: 400 });
  }

  const { data: channel } = await ctx.supabase
    .from("channels")
    .select("id, workspace_id, evolution_instance, connection_status, display_name")
    .eq("id", channelId)
    .eq("workspace_id", ctx.workspace.id)
    .eq("provider", "evolution")
    .maybeSingle();

  if (!channel?.evolution_instance) {
    return NextResponse.json({ error: "Canal de WhatsApp no encontrado" }, { status: 404 });
  }

  try {
    const state = await getConnectionState(config, channel.evolution_instance);
    const connectionStatus =
      state === "open" ? "connected" : state === "connecting" ? "connecting" : "disconnected";

    if (connectionStatus !== channel.connection_status) {
      // Volvio despues de estar caido: se busca lo que falto mientras tanto (00544).
      if (connectionStatus === "connected") {
        await scheduleWhatsappGapSync(await createServiceClient(), channel);
      }
      await ctx.supabase
        .from("channels")
        .update({
          connection_status: connectionStatus,
          ...(connectionStatus === "connected"
            ? {
                last_connected_at: new Date().toISOString(),
                last_error: null,
                disconnected_notified_at: null,
              }
            : {}),
        })
        .eq("id", channel.id);

      // F20: el historial de caidas y reconexiones del canal. Solo cuando
      // cambia de verdad: esta consulta se hace cada vez que alguien mira la
      // pantalla, y auditar cada vistazo llenaria el log de nada.
      await logAudit({
        supabase: ctx.supabase,
        workspaceId: ctx.workspace.id,
        entityType: "channel",
        entityId: channel.id,
        action: "update",
        changes: { connection_status: { old: channel.connection_status, new: connectionStatus } },
        performedBy: ctx.user.id,
      });
    }

    // Varios numeros: el canal pasa a llamarse por su numero. Nunca lanza.
    if (connectionStatus === "connected") await refreshWhatsappIdentity(ctx.supabase, config, channel);

    return NextResponse.json({ state, connectionStatus });
  } catch (err) {
    console.error("[whatsapp] no pude consultar el estado:", err);
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }
}
