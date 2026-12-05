/**
 * El servicio de una venta (`app_servicio.services.sale_id`), para mostrar su fecha de inicio. SOLO servidor.
 *
 * Lo llama quien ya comprobó la venta con la sesión de la persona, con el cliente de servicio y SIEMPRE filtrando por
 * el workspace de esa sesión. Cuenta el servicio vivo más reciente (no cancelado). Nunca lanza: si el módulo de
 * Servicios no existe en esta instalación (la plantilla) o la base no contesta, devuelve null y la venta se comporta
 * como sin servicio.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SaleServiceRef } from "./service-start-effective";

type Db = SupabaseClient<any, any, any>;

export async function loadSaleService(db: Db, workspaceId: string, saleId: string): Promise<SaleServiceRef | null> {
  try {
    const { data, error } = await db
      .schema("app_servicio")
      .from("services")
      .select("id, starts_on, status")
      .eq("workspace_id", workspaceId)
      .eq("sale_id", saleId)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(1);
    if (error) return null;
    const row = (Array.isArray(data) ? data[0] : null) as { id: string; starts_on: string | null; status: string } | undefined;
    return row ? { id: row.id, startsOn: row.starts_on ?? null, status: row.status } : null;
  } catch (err) {
    console.error("[sales] loadSaleService:", err instanceof Error ? err.message : "error");
    return null;
  }
}
