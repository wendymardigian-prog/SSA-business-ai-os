/**
 * Los datos de un link firmado YA verificado para las variables del contrato (`{{contacto.*}}`, `{{venta.*}}`). SOLO
 * servidor: lee con el cliente de servicio, filtrando SIEMPRE por el workspace del formulario. La venta solo cuenta si
 * es de ese mismo contacto (la misma regla que `submit_form_response` usa para el `sale_id`).
 *
 * Los pagos (`{{venta.plan_pagos}}`) y las descripciones de hoy del producto y la variante
 * (`{{venta.descripcion_*}}`, 00549) se leen solo si la venta es válida. Un error al leerlos deja la variable en «—»:
 * nunca frena la firma.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { loadSaleService } from "@/lib/sales/sale-service";
import { effectiveServiceStart } from "@/lib/sales/service-start-effective";
import { contractLinkValues, type ContractPayment } from "@/lib/sales/contract";
import { loadCatalogDescriptions } from "@/lib/catalog/descriptions";
import type { ContractLinkContext } from "./variables";
import { loadContractServiceValues } from "@/lib/services/contract-values"; // @plantilla-quitar(servicios)

type Db = SupabaseClient<Database>;

async function loadSalePayments(service: Db, workspaceId: string, saleId: string): Promise<ContractPayment[] | null> {
  try {
    const { data, error } = await service
      .from("payments")
      .select("type, status, amount, due_date, paid_on, paid_at, created_at")
      .eq("workspace_id", workspaceId)
      .eq("sale_id", saleId);
    if (error) {
      console.error("[contract] no se pudieron leer los pagos de la venta");
      return null;
    }
    return (data ?? []) as ContractPayment[];
  } catch {
    console.error("[contract] no se pudieron leer los pagos de la venta");
    return null;
  }
}

export async function loadContractLinkContext(
  service: Db,
  workspaceId: string,
  link: { contactId: string; saleId: string | null; serviceId?: string | null },
): Promise<ContractLinkContext> {
  const [{ data: contact }, { data: sale }, { data: workspace }] = await Promise.all([
    service.from("contacts").select("display_name, email, phone").eq("id", link.contactId).eq("workspace_id", workspaceId).is("deleted_at", null).maybeSingle(),
    link.saleId
      ? service
          .from("sales")
          .select("product_snapshot, product_variant_id, final_amount, service_starts_at")
          .eq("id", link.saleId)
          .eq("workspace_id", workspaceId)
          .eq("contact_id", link.contactId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    service.from("workspaces").select("timezone").eq("id", workspaceId).maybeSingle(),
  ]);
  const [payments, linkedService, descriptions] = sale && link.saleId
    ? await Promise.all([
        loadSalePayments(service, workspaceId, link.saleId),
        loadSaleService(service, workspaceId, link.saleId),
        loadCatalogDescriptions(service, workspaceId, sale.product_variant_id),
      ])
    : [undefined, null, null];
  // Si la venta ya tiene su servicio, `{{venta.inicio_servicio}}` es la fecha del servicio, no la prevista de la venta.
  const serviceStart = sale ? effectiveServiceStart(sale.service_starts_at, linkedService).date : null;
  const values = contractLinkValues(sale ? { ...sale, service_starts_at: serviceStart, payments, descriptions } : null, contact ?? null, workspace?.timezone || "UTC");
  // `{{servicio.*}}`: el servicio de la venta (o el del link), o lo que se sabe con la venta si todavía no existe.
  // @plantilla-desde(servicios)
  if (sale && link.saleId) {
    values.servicio = await loadContractServiceValues(service, workspaceId, {
      serviceId: linkedService?.id ?? link.serviceId ?? null,
      saleId: link.saleId,
      serviceStart,
      productSnapshot: sale.product_snapshot,
    });
  }
  // @plantilla-hasta(servicios)
  return values;
}
