// @plantilla-quitar(servicios)
/**
 * Las acciones de Servicios en Automatizaciones (F25, bloque SV2):
 *   - «Completar un paso del servicio»  (svc_complete_step)
 *   - «Cambiar de fase»                 (svc_change_phase)
 *   - «Empezar la fase Reto»            (svc_start_challenge)
 *   - «Extender servicio»               (svc_extend_service)
 *   - «Pausar servicio»                 (svc_pause_service)
 *   - «Emitir certificado»              (svc_issue_certificate, bloque CE: con la plantilla del paso Certificado)
 *   - «Dar acceso al portal»            (svc_portal_invite: la invitación al portal del contacto, `portal-invite-core.ts`)
 * Las de accesos, modulos e invitacion las suman los bloques AC y PR.
 *
 * Sobre que servicio: el del evento que disparo el flujo (`service_id` en el payload, que llega como
 * `event_service_id`) o, si el evento no lo trae, el servicio activo mas reciente del contacto (del
 * producto elegido, si se eligio uno). Las funciones de la base corren como sistema (sin sesion) y nunca
 * frenan el flujo: un problema se anota en el paso y el flujo sigue.
 */
import type { NodeDefinition, NodeExecutionArgs } from "../registry/types";
import { interpolateVariables } from "../interpolate";
import { svcRpc, svcSchema } from "@/lib/services/db";
import { SERVICE_ACTION_LABELS as LABELS, SERVICE_ACTION_TYPES, type ServiceActionData, type ServiceActionType } from "./service-action-detail";
export { SERVICE_ACTION_TYPES, serviceActionDetail, type ServiceActionData, type ServiceActionType } from "./service-action-detail";
import { issueCertificateCore } from "@/lib/services/certificate-core";
import { loadModuleDesignExtensions } from "@/lib/designer/module-extensions";
import { sendPortalInvite, type PortalInviteOutcome } from "@/lib/services/portal-invite-core";
import { createNotificationOnce } from "@/lib/notifications/create";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** El servicio sobre el que actua la accion. */
export async function resolveServiceForFlow(
  supabase: unknown,
  workspaceId: string,
  contactId: string | null,
  variables: Record<string, unknown>,
  productId: string | null | undefined,
): Promise<string | null> {
  const fromEvent = variables.event_service_id;
  if (typeof fromEvent === "string" && UUID.test(fromEvent)) return fromEvent;
  if (!contactId) return null;
  let q = svcSchema(supabase)
    .from("services")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("contact_id", contactId)
    .in("status", ["active", "paused"])
    .order("created_at", { ascending: false })
    .limit(1);
  if (productId && UUID.test(productId)) q = q.eq("product_id", productId);
  const { data } = await q.maybeSingle();
  return (data as { id?: string } | null)?.id ?? null;
}

function makeExecute(type: ServiceActionType) {
  return async ({ supabase, data, context, node }: NodeExecutionArgs<ServiceActionData>): Promise<void> => {
    const vars = context.variables ?? {};
    const note = (status: "skipped" | "failed", reason: string) => {
      console.warn(`[flow-engine] el nodo ${node.id} (${type}) ${status === "failed" ? "fallo" : "se saltea"}: ${reason}`);
      context.noteStep?.({ status, reason });
    };
    // La invitación es del CONTACTO (su cuenta del portal), no de un servicio: no hace falta resolver uno.
    if (type === "svc_portal_invite") return portalInvite(supabase, context.workspaceId, context.contactId ?? null, note);
    const serviceId = await resolveServiceForFlow(supabase, context.workspaceId, context.contactId ?? null, vars, data.productId);
    if (!serviceId) return note("skipped", "El contacto no tiene un servicio activo.");
    const reason = interpolateVariables(String(data.reason ?? ""), vars).trim() || "Automatización";

    let res: { ok: boolean; error?: { message: string } };
    switch (type) {
      case "svc_complete_step": {
        if (!data.itemKey) return note("skipped", "Falta elegir el paso.");
        const { data: items } = await svcSchema(supabase)
          .from("service_items")
          .select("id, status, occurrence_index")
          .eq("service_id", serviceId)
          .eq("template_key", data.itemKey)
          .eq("status", "pending")
          .eq("is_recurring_template", false)
          .order("occurrence_index", { ascending: true, nullsFirst: true })
          .limit(1);
        const item = (items as Array<{ id: string }> | null)?.[0];
        if (!item) return note("skipped", "Ese paso no está pendiente en el servicio.");
        res = await svcRpc(supabase, "svc_mark_item", { p_item_id: item.id, p_source: "automation", p_by_kind: "system", p_by: null });
        break;
      }
      case "svc_change_phase": {
        if (!data.phaseKey) return note("skipped", "Falta elegir la fase.");
        const { data: phase } = await svcSchema(supabase).from("service_phases").select("id").eq("service_id", serviceId).eq("template_key", data.phaseKey).maybeSingle();
        if (!phase) return note("skipped", "El servicio no tiene esa fase.");
        res = await svcRpc(supabase, "svc_move_core", { p_service_id: serviceId, p_phase_id: (phase as { id: string }).id, p_reason: reason });
        break;
      }
      case "svc_start_challenge":
        res = await svcRpc(supabase, "svc_start_challenge", { p_service_id: serviceId, p_actor: "automation" });
        break;
      case "svc_extend_service":
        if (!data.n || data.n < 1) return note("skipped", "Falta elegir cuánto se extiende.");
        res = await svcRpc(supabase, "svc_extend", {
          p_service_id: serviceId,
          p: { mode: "period", n: data.n, unit: data.unit === "months" ? "months" : "days", from: data.from ?? null, kind: "bonus", reason },
        });
        break;
      case "svc_pause_service":
        res = await svcRpc(supabase, "svc_pause", {
          p_service_id: serviceId,
          p: { reason, cut_access: data.cutAccess !== false, resume_on: data.resumeOn ?? null },
        });
        break;
      case "svc_issue_certificate": {
        // Uno vigente por servicio: si ya tiene uno, no genera otro. El paso Certificado se completa cuando el Diseñador
        // termina de generarlo (F68), venga de donde venga.
        loadModuleDesignExtensions();
        const out = await issueCertificateCore(supabase as never, { workspaceId: context.workspaceId, serviceId, actorUserId: null });
        res = out.ok ? { ok: true } : { ok: false, error: { message: out.error } };
        break;
      }
    }
    if (!res.ok) note("failed", res.error?.message ?? "No se pudo hacer.");
  };
}



/** Lo que dice el historial de ejecuciones de cada resultado de la invitación, y si es un fallo (avisa) o se saltea. */
export const PORTAL_INVITE_NOTES: Record<Exclude<PortalInviteOutcome, "sent">, { status: "skipped" | "failed"; reason: string }> = {
  already_active: { status: "skipped", reason: "Ya tiene su cuenta del portal activa: no se le mandó otra invitación." },
  no_host: { status: "skipped", reason: "Falta cargar la dirección del portal (Ajustes del portal)." },
  suspended: { status: "skipped", reason: "Su cuenta del portal está suspendida: no se la invitó." },
  rate_limited: { status: "skipped", reason: "Se le mandó una invitación hace muy poco: no se mandó otra." },
  no_email: { status: "failed", reason: "El contacto no tiene email: no se le pudo dar el acceso al portal." },
  email_conflict: { status: "failed", reason: "Su email ya es de otra cuenta del portal: no se le pudo dar el acceso." },
  email_failed: { status: "failed", reason: "No salió el email de la invitación al portal." },
  email_not_configured: { status: "failed", reason: "El email del negocio no está configurado: no salió la invitación al portal." },
};

async function portalInvite(
  supabase: unknown,
  workspaceId: string,
  contactId: string | null,
  note: (status: "skipped" | "failed", reason: string) => void,
): Promise<void> {
  if (!contactId || !UUID.test(contactId)) return note("skipped", "Esta ejecución no tiene un contacto.");
  const db = supabase as { from: (t: string) => any };
  try {
    const { data: workspace } = await db.from("workspaces").select("id, name, brand_name, brand_logo_path, brand_color").eq("id", workspaceId).maybeSingle();
    if (!workspace) return note("failed", "No encontré el negocio.");
    const res = await sendPortalInvite({ service: supabase as never, workspace, contactId, actorUserId: null, skipIfActive: true });
    const outcome: PortalInviteOutcome = res.ok ? res.data.outcome : "email_failed";
    if (!res.ok) console.error("[flow-engine] la invitación al portal falló en la base:", res.error.code ?? "?");
    if (outcome === "sent") return;
    const n = PORTAL_INVITE_NOTES[outcome];
    note(n.status, n.reason);
    if (n.status === "failed") {
      await createNotificationOnce({
        supabase: supabase as never,
        workspaceId,
        type: "svc_hook_failed",
        title: "No se pudo dar el acceso al portal",
        body: `${n.reason} Revisalo en la ficha del cliente y mandale la invitación a mano.`,
        entityType: "contact",
        entityId: contactId,
        metadata: { reason: outcome },
        withinMinutes: 60,
      });
    }
  } catch (err) {
    console.error("[flow-engine] la invitación al portal falló:", err instanceof Error ? err.message.slice(0, 200) : "error");
    note("failed", "Algo falló al dar el acceso al portal.");
  }
}

export const serviceActionNodes: Array<NodeDefinition<ServiceActionData>> = SERVICE_ACTION_TYPES.map((type) => ({
  needsContact: true,
  type,
  label: LABELS[type],
  aliases: [{ nodeType: "action", actionType: type }],
  execute: makeExecute(type),
}));

export { SERVICE_ACTION_LABELS } from "./service-action-detail";
