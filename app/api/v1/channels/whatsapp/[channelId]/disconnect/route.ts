import { NextRequest, NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { getPermissionAction } from "@/lib/auth/guards";
import { createServiceClient } from "@/lib/supabase/server";
import { EvolutionError, logoutInstance } from "@/lib/evolution-client";
import { getEvolutionConfig } from "@/lib/evolution-config";

/**
 * POST /api/v1/channels/whatsapp/[channelId]/disconnect
 *
 * Cierra la sesion de WhatsApp de este numero pero CONSERVA todo: el canal, sus
 * conversaciones, sus mensajes y la instancia de Evolution. Despues se vuelve con
 * «Reconectar» (otro QR) y lo que falto mientras tanto se recupera solo
 * (`lib/whatsapp-history/gap-sync.ts`). Es lo que hay que usar para volver a
 * escanear el QR; «Eliminar» borra el historial para siempre.
 *
 * No manda el aviso de «se cayo tu WhatsApp»: la caida es a proposito.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ channelId: string }> },
) {
  const { channelId } = await params;
  const ctx = await getPermissionAction("channels.manage");
  if (!ctx) {
    return NextResponse.json({ error: "No tenés permiso para administrar los canales" }, { status: 403 });
  }

  const { data: channel } = await ctx.supabase
    .from("channels")
    .select("id, evolution_instance, connection_status")
    .eq("id", channelId)
    .eq("workspace_id", ctx.workspace.id)
    .eq("provider", "evolution")
    .maybeSingle();

  if (!channel?.evolution_instance) {
    return NextResponse.json({ error: "Canal de WhatsApp no encontrado" }, { status: 404 });
  }

  // Con el de servicio: desde la 00143 `read_secret` solo la ejecuta el servidor.
  // El workspace sale del guard, no del pedido.
  const config = await getEvolutionConfig(await createServiceClient(), ctx.workspace.id);
  if (!config) {
    return NextResponse.json({ error: "WhatsApp no esta configurado" }, { status: 400 });
  }

  try {
    await logoutInstance(config, channel.evolution_instance);
  } catch (err) {
    const message = err instanceof EvolutionError ? err.message : String(err);
    console.error("[whatsapp] no pude cerrar la sesion:", message);
    return NextResponse.json({ error: `No pude desconectar WhatsApp en Evolution: ${message}` }, { status: 502 });
  }

  const now = new Date().toISOString();
  const { data: updated, error } = await ctx.supabase
    .from("channels")
    .update({
      connection_status: "disconnected",
      last_error: "Desconectado a mano. Tocá Reconectar para volver a escanear el QR.",
      // Asi el control de salud no avisa una caida que fue a proposito.
      disconnected_notified_at: now,
    })
    .eq("id", channel.id)
    .eq("workspace_id", ctx.workspace.id)
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message ?? "No pude guardar el estado" }, { status: 500 });
  }

  await logAudit({
    supabase: ctx.supabase,
    workspaceId: ctx.workspace.id,
    entityType: "channel",
    entityId: channel.id,
    action: "update",
    changes: { connection_status: { old: channel.connection_status, new: "disconnected" } },
    metadata: { via: "manual_disconnect" },
    performedBy: ctx.user.id,
  });

  return NextResponse.json({ ok: true, channel: updated });
}
