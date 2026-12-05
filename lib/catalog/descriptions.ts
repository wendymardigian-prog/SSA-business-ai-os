/**
 * La descripción de HOY de un producto y de su variante (00549), para las variables de contratos y automatizaciones
 * (`{{venta.descripcion_*}}`, `{{sale.*_description}}`, `{{service.*_description}}`). SOLO servidor: quien llama ya
 * decidió que puede usar la venta o el servicio, y pasa el cliente de servicio con el workspace de la venta.
 *
 * Nunca lanza: ante cualquier error, las dos en null (el contrato muestra «—» y el mensaje sale con el hueco vacío).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";

type Db = SupabaseClient<Database>;

export interface CatalogDescriptions {
  product: string | null;
  variant: string | null;
}

export const NO_DESCRIPTIONS: CatalogDescriptions = { product: null, variant: null };

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

/** La variante con su producto. Sin variante (una venta vieja sin `product_variant_id`), ninguna. */
export async function loadCatalogDescriptions(service: Db, workspaceId: string, variantId: string | null | undefined): Promise<CatalogDescriptions> {
  if (!variantId) return NO_DESCRIPTIONS;
  try {
    const { data: variant, error } = await service
      .from("product_variants")
      .select("description, product_id")
      .eq("id", variantId)
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (error || !variant) {
      if (error) console.error("[catalog] no se pudo leer la descripción de la variante");
      return NO_DESCRIPTIONS;
    }
    const { data: product, error: productError } = await service
      .from("products")
      .select("description")
      .eq("id", variant.product_id)
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (productError) console.error("[catalog] no se pudo leer la descripción del producto");
    return { product: text(product?.description), variant: text(variant.description) };
  } catch {
    console.error("[catalog] no se pudieron leer las descripciones");
    return NO_DESCRIPTIONS;
  }
}
