// @plantilla-quitar(servicios)
/**
 * Los disparadores del modulo de Servicios en el registro (F25). Todos son de CONTACTO (el estudiante
 * o cliente del servicio) y viajan por la cola `automation_events`: los emite la base
 * (`app_servicio.emit`) y nunca hacen fallar lo que los origina. Con el modulo apagado en el negocio no
 * se emiten.
 *
 * Aca solo se declaran: que evento atiende cada uno, como se filtra (producto, variante, fase, paso) y su
 * clave de idempotencia. Las reglas viven puras en `lib/services/automation.ts`. Los eventos llevan solo
 * escalares y nunca `booking_id`.
 */
import { registerTrigger } from "./registry";
import { svcSchema } from "@/lib/services/db";
import {
  SERVICE_TRIGGER_LABELS,
  SERVICE_TRIGGER_TYPES,
  SERVICE_VARIABLE_FIELDS,
  hasServiceSaleFilters,
  serviceDedupeKey,
  serviceEventMatches,
  serviceFlowVariables,
  serviceSaleMatches,
  type ServiceForVariables,
} from "@/lib/services/automation";
import { loadSaleFlowVariables } from "@/lib/sales/automation/load-variables";
import { loadCatalogDescriptions } from "@/lib/catalog/descriptions";
import { salesVariableSchema } from "@/lib/sales/automation/variable-schema";
import type { TriggerEventArgs } from "./types";
import { METRIC_TRIGGER, METRIC_VARIABLE_FIELDS, metricFlowVariables } from "@/lib/services/metric-trigger";

/**
 * «Estado de pago de la venta» y «Financiamiento» (filtros de la venta del servicio). Solo lee la base si la regla los
 * usa. Ante cualquier error, o sin venta, no pasa: con un filtro de venta elegido, la duda no dispara.
 */
async function saleFiltersMatch(args: TriggerEventArgs): Promise<boolean> {
  if (!hasServiceSaleFilters(args.config)) return true;
  const serviceId = (args.event.payload as { service_id?: unknown } | null)?.service_id;
  if (typeof serviceId !== "string") return false;
  try {
    const { data: service, error: serviceError } = await svcSchema(args.supabase)
      .from("services")
      .select("sale_id")
      .eq("id", serviceId)
      .eq("workspace_id", args.event.workspace_id)
      .maybeSingle();
    if (serviceError) throw serviceError;
    const saleId = (service as { sale_id?: string | null } | null)?.sale_id;
    if (!saleId) return serviceSaleMatches(args.config, null);
    const { data: sale, error: saleError } = await args.supabase
      .from("sales")
      .select("status, financing_type")
      .eq("id", saleId)
      .eq("workspace_id", args.event.workspace_id)
      .maybeSingle();
    if (saleError) throw saleError;
    return serviceSaleMatches(args.config, sale ?? null);
  } catch (error) {
    console.error("[servicios] no pude leer la venta para los filtros del disparador:", error instanceof Error ? error.message : "error");
    return false;
  }
}

for (const type of SERVICE_TRIGGER_TYPES) {
  registerTrigger({
    type,
    label: SERVICE_TRIGGER_LABELS[type].label,
    scope: "event",
    // Debajo de `crm_event` (50), igual que agenda, formularios, ventas y tareas.
    priority: 45,
    sourceType: "contact",
    eventTypes: [type],

    eventMatches: async (args) => serviceEventMatches(args.config, args.event.payload, args.trigger.id, args.trigger.flow_id) && (await saleFiltersMatch(args)),

    dedupeKeyFor: (args) => serviceDedupeKey(type, args.event.id),

    variableSchema: () => [
      ...SERVICE_VARIABLE_FIELDS.map((f) => ({ path: f.path, label: f.label, type: "text" as const, group: "Del servicio" })),
      // La venta de la que nació el servicio (estado, financiamiento, vendedor, origen…): solo los `sale.*`.
      // Sin «Estado anterior de la venta»: en un servicio siempre está vacío.
      ...salesVariableSchema("sale_created").filter((f) => f.path !== "sale.from_status"),
      // «Una cifra llega a…» (00460): qué cifra, el número y cuánto tenía al llegar.
      ...(type === METRIC_TRIGGER ? METRIC_VARIABLE_FIELDS.map((f) => ({ path: f.path, label: f.label, type: "text" as const, group: "De la cifra" })) : []),
    ],

    variablesFor: async (args) => {
      const metric = type === METRIC_TRIGGER ? metricFlowVariables(args.event.payload) : {};
      const serviceId = (args.event.payload as { service_id?: unknown } | null)?.service_id;
      if (typeof serviceId !== "string") return metric;
      try {
        const { data } = await svcSchema(args.supabase)
          .from("services")
          .select("id, status, product_snapshot, product_variant_id, starts_on, ends_on, light, sale_id")
          .eq("id", serviceId)
          .maybeSingle();
        if (!data) return metric;
        const { data: phase } = await svcSchema(args.supabase)
          .from("service_phases")
          .select("name")
          .eq("service_id", serviceId)
          .eq("status", "in_progress")
          .maybeSingle();
        const row = data as ServiceForVariables & { sale_id?: string | null; product_variant_id?: string | null };
        // La descripción de HOY del producto y de la variante del servicio (00549). Nunca lanza.
        const descriptions = await loadCatalogDescriptions(args.supabase, args.event.workspace_id, row.product_variant_id);
        // Anidado y con la venta: asi `{{form_link.*}}` firma el link con el servicio y la venta (contrato con variante y monto).
        const vars = serviceFlowVariables({ ...row, descriptions, phase_name: (phase as { name?: string } | null)?.name ?? null }, row.sale_id);
        // Los datos de la venta (`{{sale.*}}`), sin pisar el `sale.id` que firma los links. Un fallo deja solo el id.
        if (row.sale_id) {
          try {
            const sale = await loadSaleFlowVariables(args.supabase, { workspaceId: args.event.workspace_id, saleId: row.sale_id });
            const saleVars = "sale" in sale ? sale.sale : null;
            if (saleVars) vars.sale = { ...saleVars, id: row.sale_id };
          } catch (error) {
            console.error("[servicios] no pude leer la venta para las variables:", error instanceof Error ? error.message : "error");
          }
        }
        return { ...metric, ...vars };
      } catch (error) {
        console.error("[servicios] no pude leer el servicio para las variables:", error instanceof Error ? error.message : "error");
        return metric;
      }
    },
  });
}
