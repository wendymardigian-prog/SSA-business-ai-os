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
  serviceSaleMatches,
} from "@/lib/services/automation";
import { loadServiceVariables } from "@/lib/services/variables-load";
import { loadSaleFlowVariables } from "@/lib/sales/automation/load-variables";
import { salesVariableSchema } from "@/lib/sales/automation/variable-schema";
import { loadProductVariantOptions, productVariantConditionFields } from "@/lib/catalog/condition-options";
import type { TriggerEventArgs } from "./types";
import { nameInTemplate, nameMatches, readKeyFilter, type KeyFilterKind } from "@/lib/services/key-filter";
import { AutomationEventRetryableError } from "../event-retry";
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

/**
 * «Contiene» en «qué paso» o «qué fase» (`lib/services/key-filter.ts`): el evento trae la clave, no el nombre, así que
 * se lee el camino de la variante del servicio y se compara el nombre de HOY. Solo lee la base si la regla lo usa.
 * Sin variante o sin esa clave en el camino, no pasa. Si la base no contesta, el evento se reintenta (nunca dispara a
 * ciegas ni se pierde): lo ya disparado no se repite, lo frena `trigger_fires`.
 */
async function nameFiltersMatch(args: TriggerEventArgs): Promise<boolean> {
  const kinds = (["phase", "item"] as KeyFilterKind[]).filter((k) => readKeyFilter(args.config, k).mode === "contains");
  if (kinds.length === 0) return true;
  const payload = (args.event.payload ?? {}) as Record<string, unknown>;
  const variantId = payload.variant_id;
  if (typeof variantId !== "string" || !variantId) return false;
  const { data, error } = await args.supabase
    .from("product_variants")
    .select("journey_template")
    .eq("id", variantId)
    .eq("workspace_id", args.event.workspace_id)
    .maybeSingle();
  if (error) throw new AutomationEventRetryableError(`no pude leer el camino de la variante: ${error.message}`);
  const template = (data as { journey_template?: unknown } | null)?.journey_template ?? null;
  return kinds.every((k) => nameMatches(nameInTemplate(template, k, payload[`${k}_key`]), readKeyFilter(args.config, k).texts));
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

    eventMatches: async (args) => serviceEventMatches(args.config, args.event.payload, args.trigger.id, args.trigger.flow_id) && (await saleFiltersMatch(args)) &&
      (await nameFiltersMatch(args)),

    dedupeKeyFor: (args) => serviceDedupeKey(type, args.event.id),

    variableSchema: async (_config, ctx) => [
      ...SERVICE_VARIABLE_FIELDS.map((f) => ({ path: f.path, label: f.label, type: "text" as const, group: "Del servicio" })),
      // Producto y variante para elegir de la lista (por id: no se rompen si se renombran).
      ...productVariantConditionFields(
        { product: "service.product_id", variant: "service.variant_id" },
        await loadProductVariantOptions(ctx.supabase, ctx.workspaceId),
        "Del servicio",
      ),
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
        // El mismo armado que el resto de los mensajes (`lib/services/variables-load.ts`): fechas legibles, duración,
        // responsable, días que faltan, fase y descripciones. Anidado y con la venta: asi `{{form_link.*}}` firma el
        // link con el servicio y la venta (contrato con variante y monto).
        const vars = await loadServiceVariables(args.supabase, { workspaceId: args.event.workspace_id, serviceId });
        if (!vars) return metric;
        const saleRef = (vars.sale as { id?: unknown } | undefined)?.id;
        const row = { sale_id: typeof saleRef === "string" && saleRef ? saleRef : null };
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
