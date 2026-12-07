/**
 * La configuración del asistente de venta, leída en el servidor con el cliente de QUIEN MIRA
 * (el catálogo lo puede leer cualquier miembro). La usan la lista de Ventas, la ficha del
 * contacto y el panel de la Agenda: un solo lugar, para que ofrezcan lo mismo.
 */
import type { PermissionContext } from "@/lib/auth/guards";
import { getWorkspaceMembers } from "@/lib/workspace-members";
import { resolveViewerTimezone } from "@/lib/user-timezone";
import { workspaceMethods } from "@/lib/sales/workspace-methods";
import { localToday } from "@/lib/shared/dates";
import { buildWizardCatalog } from "./catalog";
import { createServiceClient } from "@/lib/supabase/server";
import { TRIGGER_ONLY_IF_KEY } from "@/lib/flow-engine/trigger-only-if";
import type { SaleCreatedFlow } from "./matching-flows";
import type { WizardConfig } from "@/components/sales/wizard/types";

export function hasSalesAllScope(ctx: Pick<PermissionContext, "role" | "scope">): boolean {
  return ctx.role === "owner" || ctx.role === "admin" || ctx.scope("sales") === "all";
}

export async function loadWizardConfig(ctx: PermissionContext): Promise<WizardConfig> {
  const { supabase, workspace, user } = ctx;
  const w = workspace as unknown as { timezone?: string; max_discount_percent?: number | null };
  const methods = workspaceMethods(workspace);

  const [products, variants, members, viewerTz, saleFlows] = await Promise.all([
    supabase.from("products").select("id, name, product_type, status").eq("workspace_id", workspace.id),
    supabase.from("product_variants").select("id, product_id, name, duration_type, duration_value, event_date, billing_type, billing_interval, display_order, price, archived_at").eq("workspace_id", workspace.id),
    getWorkspaceMembers(workspace.id),
    resolveViewerTimezone(workspace.timezone),
    loadSaleCreatedFlows(workspace.id),
  ]);

  return {
    catalog: buildWizardCatalog(products.data ?? [], variants.data ?? []),
    members: members.map((m) => ({ id: m.userId, name: m.name })),
    enabledMethods: methods.enabledKeys,
    methods: methods.defs,
    maxDiscountPercent: w.max_discount_percent == null ? null : Number(w.max_discount_percent),
    hasAllScope: hasSalesAllScope(ctx),
    today: localToday(new Date(), w.timezone ?? "UTC"),
    // La zona con la que MIRA la persona (fechas de las agendas); la de las reglas es la del workspace.
    timeZone: viewerTz,
    currentUserId: user.id,
    canManageCatalog: ctx.can("products.manage"),
    canAssignAffiliate: ctx.can("affiliates.assign"),
    saleCreatedFlows: saleFlows,
  };
}

/**
 * Los disparadores «Venta creada» activos de las automatizaciones publicadas, para el «Qué va a pasar» del paso 3.
 * Con el cliente de servicio (quien carga una venta puede no ver Automatizaciones), filtrado por el workspace de la
 * sesión y solo con nombre y filtros. `null` = no se pudo leer: el resumen no afirma «ninguna».
 */
async function loadSaleCreatedFlows(workspaceId: string): Promise<SaleCreatedFlow[] | null> {
  try {
    const service = await createServiceClient();
    const { data, error } = await service
      .from("triggers")
      .select("flow_id, config, flows!inner(name, status)")
      .eq("workspace_id", workspaceId)
      .eq("type", "sale_created")
      .eq("is_active", true)
      .eq("flows.status", "published");
    if (error) {
      console.error("[sales] no pude leer las automatizaciones de venta:", error.message);
      return null;
    }
    return (data ?? []).map((row) => {
      const config = (row.config && typeof row.config === "object" ? row.config : {}) as Record<string, unknown>;
      const flow = row.flows as unknown as { name: string | null } | null;
      return { flowId: row.flow_id, name: flow?.name?.trim() || "Automatización sin nombre", config, hasOnlyIf: Boolean(config[TRIGGER_ONLY_IF_KEY]) };
    });
  } catch (err) {
    console.error("[sales] no pude leer las automatizaciones de venta:", err instanceof Error ? err.message : "error");
    return null;
  }
}
