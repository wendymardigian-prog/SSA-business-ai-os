import { NextRequest, NextResponse } from "next/server";
import { refreshWhatsappIdentity } from "@/lib/whatsapp-identity";
import { scheduleWhatsappGapSync } from "@/lib/whatsapp-history/gap-sync";
import { logAudit } from "@/lib/audit";
import { getPermissionAction } from "@/lib/auth/guards";
import { createServiceClient } from "@/lib/supabase/server";
import {
  EvolutionError,
  getConnectionState,
  getQrCode,
} from "@/lib/evolution-client";
import { getEvolutionConfig } from "@/lib/evolution-config";

/**
 * GET /api/v1/channels/whatsapp/[channelId]/qr
 *
 * QR para vincular el telefono. La UI lo consulta cada pocos segundos mientras
 * el modal esta abierto, porque el QR de WhatsApp caduca y Evolution genera uno
 * nuevo. Si la instancia ya esta conectada devuelve state 'open' sin QR, que es
 * la señal para que el modal se cierre.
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
    .select("id, workspace_id, evolution_instance, display_name, connection_status")
    .eq("id", channelId)
    .eq("workspace_id", ctx.workspace.id)
    .eq("provider", "evolution")
    .maybeSingle();

  if (!channel?.evolution_instance) {
    return NextResponse.json({ error: "Canal de WhatsApp no encontrado" }, { status: 404 });
  }

  try {
    const state = await getConnectionState(config, channel.evolution_instance);
    if (state === "open") {
      // Volvio despues de estar caido: se busca lo que falto mientras tanto (00544).
      // Antes de marcarlo conectado, asi el webhook y esta pantalla no dependen de
      // quien llega primero (la cola descarta la pasada repetida).
      if (channel.connection_status !== "connected") {
        await scheduleWhatsappGapSync(await createServiceClient(), channel);
      }
      await ctx.supabase
        .from("channels")
        .update({
          connection_status: "connected",
          last_connected_at: new Date().toISOString(),
          last_error: null,
          disconnected_notified_at: null,
        })
        .eq("id", channel.id);

      // F20: quedo conectado escaneando el QR desde la pantalla, asi que la
      // reconexion tiene nombre y apellido.
      await logAudit({
        supabase: ctx.supabase,
        workspaceId: ctx.workspace.id,
        entityType: "channel",
        entityId: channel.id,
        action: "update",
        metadata: { connection_status: "connected", via: "qr" },
        performedBy: ctx.user.id,
      });

      // Varios numeros: el canal pasa a llamarse por su numero. Nunca lanza.
      const displayName = await refreshWhatsappIdentity(ctx.supabase, config, channel);

      return NextResponse.json({ state, qr: null, displayName });
    }

    const qr = await getQrCode(config, channel.evolution_instance);
    await ctx.supabase
      .from("channels")
      .update({ connection_status: "connecting" })
      .eq("id", channel.id);

    return NextResponse.json({ state, qr });
  } catch (err) {
    const message = err instanceof EvolutionError ? err.message : String(err);
    console.error("[whatsapp] no pude traer el QR:", message);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
