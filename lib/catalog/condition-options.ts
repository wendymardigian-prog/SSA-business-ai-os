/**
 * «Producto» y «Variante» para elegir de una lista en «Condiciones» (servicios y ventas).
 *
 * Por qué por id y no por nombre: el nombre del servicio o de la venta es el de la foto del momento
 * (`product_snapshot`). Si alguien renombra una variante, una condición escrita con el nombre deja de cumplirse
 * sin avisar. El id no cambia nunca. Los campos por nombre (`service.variant`, `sale.variant_name`) siguen como están.
 *
 * Van también los productos y variantes archivados: hay servicios y ventas viejos que los tienen.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import type { ConditionFieldSpec, FieldOption } from "@/lib/flow-engine/condition-eval";

export interface ProductOptionRow {
  id: string;
  name: string | null;
}

export interface VariantOptionRow {
  id: string;
  name: string | null;
  product_id: string;
  display_order?: number | null;
}

export interface ProductVariantOptions {
  products: FieldOption[];
  variants: FieldOption[];
}

const byName = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, "es", { sensitivity: "base" });

/** Las opciones de los dos desplegables. PURO. La variante se lee «Producto · Variante». */
export function productVariantOptions(products: ReadonlyArray<ProductOptionRow>, variants: ReadonlyArray<VariantOptionRow>): ProductVariantOptions {
  const productName = new Map(products.map((p) => [p.id, (p.name ?? "").trim() || "Producto sin nombre"]));
  const productOptions = products.map((p) => ({ value: p.id, label: productName.get(p.id) as string })).sort(byName);
  const order = new Map(productOptions.map((p, i) => [p.value, i]));
  const variantOptions = variants
    .filter((v) => productName.has(v.product_id))
    .slice()
    .sort((a, b) => {
      const byProduct = (order.get(a.product_id) ?? 0) - (order.get(b.product_id) ?? 0);
      if (byProduct !== 0) return byProduct;
      const byOrder = (a.display_order ?? 0) - (b.display_order ?? 0);
      if (byOrder !== 0) return byOrder;
      return (a.name ?? "").localeCompare(b.name ?? "", "es", { sensitivity: "base" });
    })
    .map((v) => ({ value: v.id, label: `${productName.get(v.product_id)} · ${(v.name ?? "").trim() || "Variante sin nombre"}` }));
  return { products: productOptions, variants: variantOptions };
}

/** Lee el catálogo del negocio (la RLS deja leer a cualquier miembro). Nunca lanza: si falla, `null`. */
export async function loadProductVariantOptions(supabase: SupabaseClient<Database>, workspaceId: string): Promise<ProductVariantOptions | null> {
  try {
    const [products, variants] = await Promise.all([
      supabase.from("products").select("id, name").eq("workspace_id", workspaceId),
      supabase.from("product_variants").select("id, name, product_id, display_order").eq("workspace_id", workspaceId),
    ]);
    if (products.error || variants.error) {
      console.error("[condiciones] no pude leer productos y variantes:", products.error?.message ?? variants.error?.message);
      return null;
    }
    return productVariantOptions((products.data ?? []) as ProductOptionRow[], (variants.data ?? []) as VariantOptionRow[]);
  } catch (error) {
    console.error("[condiciones] no pude leer productos y variantes:", error instanceof Error ? error.message : "error");
    return null;
  }
}

/** Los dos campos de «Condiciones». Sin opciones (falló la lectura), no se ofrecen. */
export function productVariantConditionFields(
  paths: { product: string; variant: string },
  options: ProductVariantOptions | null,
  group: string,
): ConditionFieldSpec[] {
  if (!options) return [];
  return [
    { path: paths.product, label: "Producto (de la lista)", type: "single_select", options: options.products, group },
    { path: paths.variant, label: "Variante (de la lista)", type: "single_select", options: options.variants, group },
  ];
}
