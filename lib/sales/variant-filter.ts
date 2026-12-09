/**
 * El filtro «Variante» de Ventas cuando se pueden elegir varios productos (8/12/2026). Puro.
 *
 * Las opciones son las variantes de los productos elegidos (todas si no hay ninguno). Con más de un producto posible,
 * el nombre lleva el producto adelante («Mentoría · Estándar»): dos productos pueden tener una variante con el mismo nombre.
 */
import type { MultiFilterOption } from "@/lib/ui/multi-filter";

interface ProductLite {
  id: string;
  name: string;
}
interface VariantLite {
  id: string;
  product_id: string;
  name: string;
}

export function variantFilterOptions(products: readonly ProductLite[], variants: readonly VariantLite[], productIds: readonly string[]): MultiFilterOption[] {
  const chosen = new Set(productIds);
  const visible = chosen.size > 0 ? variants.filter((v) => chosen.has(v.product_id)) : variants;
  const withProduct = chosen.size !== 1;
  const productName = new Map(products.map((p) => [p.id, p.name]));
  return visible.map((v) => ({
    value: v.id,
    label: withProduct && productName.has(v.product_id) ? `${productName.get(v.product_id)} · ${v.name}` : v.name,
  }));
}

/** Al cambiar los productos, se sueltan las variantes que ya no son de ninguno de ellos (sin productos, quedan todas). */
export function keepVariantsOf(variantIds: readonly string[], productIds: readonly string[], variants: readonly VariantLite[]): string[] {
  if (productIds.length === 0) return [...variantIds];
  const chosen = new Set(productIds);
  const productOf = new Map(variants.map((v) => [v.id, v.product_id]));
  return variantIds.filter((id) => chosen.has(productOf.get(id) ?? ""));
}
