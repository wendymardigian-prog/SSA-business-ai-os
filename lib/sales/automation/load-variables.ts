/**
 * Lee de la base la venta (y el pago, si hay) de un evento y arma sus variables `{{sale.*}}`, `{{payment.*}}` y
 * `{{contact.*}}` con `salesVariables`. La usan los disparadores de Ventas y los de Servicios (un servicio nace de una
 * venta: sus flujos ven los mismos datos).
 *
 * Nunca lanza por los nombres del equipo ni por el WhatsApp del vendedor: si no se pueden leer, quedan vacíos.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { salesVariables, type SalesVariables } from "./variables";
import { loadCatalogDescriptions } from "@/lib/catalog/descriptions";
import { profileWhatsapp } from "@/lib/account/whatsapp";

type Db = SupabaseClient<Database>;

export const SALE_VARIABLE_COLUMNS =
  "id, status, final_amount, product_snapshot, product_variant_id, attribution, attribution_type, financing_type, vendedor_id, setter_id";

export async function loadSaleFlowVariables(
  db: Db,
  input: {
    workspaceId: string;
    saleId?: string | null;
    paymentId?: string | null;
    contactId?: string | null;
    /** El payload del evento: de ahí salen los estados «desde» y «hacia», el atraso y los días de mora. */
    payload?: Record<string, unknown>;
  },
): Promise<SalesVariables | Record<string, never>> {
  const saleId = input.saleId || "";
  const paymentId = input.paymentId || "";
  if (!saleId && !paymentId) return {};

  const [{ data: payment }] = paymentId
    ? [await db.from("payments").select("id, sale_id, amount, due_date, payment_method, status, delay_days").eq("id", paymentId).maybeSingle()]
    : [{ data: null }];
  const resolvedSaleId = saleId || payment?.sale_id || "";
  const [{ data: sale }, { data: salePayments }] = resolvedSaleId
    ? await Promise.all([
        db.from("sales").select(SALE_VARIABLE_COLUMNS).eq("id", resolvedSaleId).eq("workspace_id", input.workspaceId).maybeSingle(),
        db.from("payments").select("amount, status").eq("sale_id", resolvedSaleId),
      ])
    : [{ data: null }, { data: null }];

  // Los nombres del equipo, solo si hace falta (import dinámico: usa el cliente de servicio).
  let names: Record<string, string> = {};
  if (sale?.vendedor_id || sale?.setter_id) {
    try {
      const { getWorkspaceMembers } = await import("@/lib/workspace-members");
      names = Object.fromEntries((await getWorkspaceMembers(input.workspaceId)).map((m) => [m.userId, m.name]));
    } catch (error) {
      console.error("[ventas] no pude leer los nombres del equipo:", error instanceof Error ? error.message : "error");
    }
  }
  // El contacto de la venta, para `{{contact.first_name}}` (R3).
  let contact: { display_name: string | null } | null = null;
  if (input.contactId) {
    const { data } = await db.from("contacts").select("display_name").eq("id", input.contactId).eq("workspace_id", input.workspaceId).maybeSingle();
    contact = (data as { display_name: string | null } | null) ?? null;
  }
  // La descripción de HOY del producto y de la variante (00549). Nunca lanza.
  const [descriptions, vendedorWhatsapp] = await Promise.all([
    sale ? loadCatalogDescriptions(db, input.workspaceId, sale.product_variant_id) : Promise.resolve(null),
    vendedorWhatsappOf(db, sale?.vendedor_id ?? null),
  ]);
  return salesVariables({
    sale: sale ?? null,
    salePayments: salePayments ?? undefined,
    payment: payment ?? null,
    event: input.payload ?? {},
    names,
    vendedorWhatsapp,
    contact,
    descriptions,
  });
}

/**
 * `{{sale.vendedor_whatsapp}}`: el WhatsApp que el vendedor cargó en Mi cuenta → Perfil (misma regla que
 * `{{booking.host_whatsapp}}` y los avisos). Lo lee el cliente de servicio de la cola (la RLS de `user_profiles` deja ver
 * solo la fila propia). Un error o una persona sin número dejan `null`: el paso que le escribe se saltea con su motivo.
 */
async function vendedorWhatsappOf(db: Db, vendedorId: string | null): Promise<string | null> {
  if (!vendedorId) return null;
  try {
    const { data, error } = await db
      .from("user_profiles")
      .select("phone, whatsapp_phone, whatsapp_same_as_phone")
      .eq("user_id", vendedorId)
      .maybeSingle();
    if (error) {
      console.error("[ventas] no pude leer el WhatsApp del vendedor:", error.message);
      return null;
    }
    return profileWhatsapp(data);
  } catch (err) {
    console.error("[ventas] no pude leer el WhatsApp del vendedor:", err instanceof Error ? err.message : "error");
    return null;
  }
}
