// @plantilla-quitar(servicios)
/**
 * Las variables `{{servicio.*}}` del texto de un contrato (`lib/forms/contract/variables.ts`). SOLO servidor: lo llama
 * `loadContractLinkContext` con el cliente de servicio, después de validar la venta del link firmado contra el contacto
 * y el workspace del formulario.
 *
 * - Si la venta (o el link) ya tiene su servicio, salen de ese servicio, con el mismo armado que el resto de los
 *   mensajes (`lib/services/variables-load.ts`).
 * - Si todavía no lo tiene (el contrato se firma antes de que exista), inicio, fin y duración se calculan con la venta:
 *   el inicio que ya muestra `{{venta.inicio_servicio}}` y la duración de la variante, con la misma regla que usa la
 *   base al crear el servicio (`serviceEndFromDuration`). Responsable, estado y días que faltan quedan en «—».
 *
 * Nunca lanza.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { ContractLinkContext } from "@/lib/forms/contract/variables";
import { loadServiceVariables } from "./variables-load";
import { serviceDateText, serviceDurationText, serviceEndFromDuration } from "./variables";

type Db = SupabaseClient<any, any, any>;
type ContractService = NonNullable<ContractLinkContext["servicio"]>;

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

/** Del objeto anidado `service: {...}` a las claves del contrato. Pura. */
export function contractServiceFromVariables(service: Readonly<Record<string, unknown>>): ContractService {
  return {
    inicio: text(service.start),
    fin: text(service.end),
    duracion: text(service.duration),
    responsable: text(service.owner),
    estado: text(service.status_label),
    dias_restantes: text(service.days_left),
  };
}

/** Sin servicio todavía: lo que se puede saber con la venta. Pura. */
export function contractServiceFromSale(start: string | null, snapshot: unknown): ContractService {
  const s = (snapshot ?? {}) as { duration_type?: unknown; duration_value?: unknown };
  const type = typeof s.duration_type === "string" ? s.duration_type : null;
  const value = typeof s.duration_value === "number" ? s.duration_value : null;
  return {
    inicio: text(serviceDateText(start)),
    fin: text(serviceDateText(serviceEndFromDuration(start, type, value))),
    duracion: text(serviceDurationText(type, value)),
    responsable: null,
    estado: null,
    dias_restantes: null,
  };
}

export async function loadContractServiceValues(
  db: Db,
  workspaceId: string,
  input: { serviceId: string | null; saleId: string; serviceStart: string | null; productSnapshot: unknown },
): Promise<ContractService> {
  const fromSale = contractServiceFromSale(input.serviceStart, input.productSnapshot);
  try {
    if (input.serviceId) {
      const loaded = await loadServiceVariables(db, { workspaceId, serviceId: input.serviceId, saleId: input.saleId });
      const nested = (loaded as { service?: unknown } | null)?.service;
      if (nested && typeof nested === "object") return mergeKnown(fromSale, contractServiceFromVariables(nested as Record<string, unknown>));
    }
  } catch (error) {
    console.error("[contract] no se pudo leer el servicio de la venta:", error instanceof Error ? error.message : "error");
  }
  return fromSale;
}

/**
 * Lo del servicio gana; lo que el servicio todavía no tiene (uno por confirmar puede no tener fechas) queda con lo que
 * se calculó con la venta. Pura.
 */
export function mergeKnown(base: ContractService, over: ContractService): ContractService {
  const out = { ...base };
  for (const key of Object.keys(over) as Array<keyof ContractService>) if (over[key]) out[key] = over[key];
  return out;
}

/**
 * Las `{{service.*}}` del correo de la copia firmada (`lib/forms/contract/copy-email.ts`), sin el id (el id lo pone la
 * firma). El servicio de la firma, si no el de su venta, si no el vigente del contacto. Si la venta todavía no tiene
 * servicio, inicio, fin y duración salen de la venta, como en el texto del contrato. Nunca lanza: sin nada, null.
 */
export async function loadCopyEmailServiceVariables(
  db: Db,
  workspaceId: string,
  ref: { serviceId: string | null; saleId: string | null; contactId: string | null },
): Promise<Record<string, unknown> | null> {
  try {
    const loaded = await loadServiceVariables(db, { workspaceId, serviceId: ref.serviceId, saleId: ref.saleId, contactId: ref.contactId });
    const nested = (loaded as { service?: unknown } | null)?.service;
    if (nested && typeof nested === "object") {
      const { id: _id, ...rest } = nested as Record<string, unknown>;
      void _id;
      return rest;
    }
    if (!ref.saleId) return null;
    const { data: sale } = await db.from("sales").select("product_snapshot, service_starts_at").eq("id", ref.saleId).eq("workspace_id", workspaceId).maybeSingle();
    if (!sale) return null;
    const row = sale as { product_snapshot: unknown; service_starts_at: string | null };
    const fromSale = contractServiceFromSale(row.service_starts_at, row.product_snapshot);
    const snap = (row.product_snapshot ?? {}) as { product_name?: unknown; variant_name?: unknown };
    return {
      product: typeof snap.product_name === "string" ? snap.product_name : "",
      variant: typeof snap.variant_name === "string" ? snap.variant_name : "",
      start: fromSale.inicio ?? "",
      end: fromSale.fin ?? "",
      duration: fromSale.duracion ?? "",
    };
  } catch (error) {
    console.error("[contract] no se pudo leer el servicio para el correo:", error instanceof Error ? error.message : "error");
    return null;
  }
}
