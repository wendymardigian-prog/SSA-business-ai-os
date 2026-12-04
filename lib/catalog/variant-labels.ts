/**
 * Etiquetas de las variantes de producto (00546, `product_variants.labels`): para agrupar las métricas de Ventas y
 * Pagos de varias variantes bajo un mismo rótulo. PURO: lo usan las páginas y las pantallas.
 *
 * Reglas:
 *  - Se escriben y comparan como las categorías (`lib/categories.ts`): sin tildes ni mayúsculas, hasta 10 por variante.
 *  - Una venta usa las etiquetas que su variante tiene HOY (nada se copia al snapshot de la venta).
 *  - Una variante puede tener varias: al agrupar, una venta cuenta en CADA una de sus etiquetas, así que la suma de los
 *    grupos puede pasar el total. Lo que no tiene etiqueta (o no tiene variante) va a «Sin etiqueta».
 */
import { categoryKey, categorySuggestions, normalizeCategories, normalizeCategory } from "@/lib/categories";

export const NO_LABEL_KEY = "__none";
export const NO_LABEL_NAME = "Sin etiqueta";
/** El parámetro de la URL del agrupado (`?agrupar=etiqueta`). */
export const GROUP_BY_LABEL = "etiqueta";

export interface VariantLabelRow {
  id: string;
  labels?: string[] | null;
}

/** Las etiquetas que existen en el negocio, de la más usada a la menos (para sugerir y para el filtro). */
export function variantLabelOptions(variants: ReadonlyArray<VariantLabelRow>): Array<{ name: string; count: number }> {
  return categorySuggestions(variants.map((v) => ({ categories: v.labels ?? [] })));
}

/** Las variantes que tienen esa etiqueta (sin tildes ni mayúsculas). Una etiqueta vacía no filtra nada: devuelve null. */
export function variantIdsWithLabel(variants: ReadonlyArray<VariantLabelRow>, label: string | null): string[] | null {
  const clean = normalizeCategory(label);
  if (!clean) return null;
  const key = categoryKey(clean);
  return variants.filter((v) => normalizeCategories(v.labels ?? []).some((l) => categoryKey(l) === key)).map((v) => v.id);
}

export interface LabelGroup<T> {
  /** La etiqueta comparable (`categoryKey`), o `__none`. Va a la URL como el nombre visible. */
  key: string;
  name: string;
  /** Cuántos elementos (ventas o pagos) caen en el grupo. */
  count: number;
  totals: T;
}

/**
 * Agrupa por etiqueta. `variantOf` dice la variante de cada elemento; `summarize` arma los totales de cada grupo (la
 * plata se suma en céntimos dentro de `summarize`). Orden: por `order` (de mayor a menor) y después por nombre;
 * «Sin etiqueta» siempre al final y solo si tiene algo.
 */
export function groupByLabel<I, T>(
  items: ReadonlyArray<I>,
  variantOf: (item: I) => string | null | undefined,
  variants: ReadonlyArray<VariantLabelRow>,
  summarize: (items: I[]) => T,
  order: (totals: T, count: number) => number = (_t, count) => count,
): Array<LabelGroup<T>> {
  const names = new Map(variantLabelOptions(variants).map((o) => [categoryKey(o.name), o.name]));
  const keysByVariant = new Map(variants.map((v) => [v.id, [...new Set(normalizeCategories(v.labels ?? []).map(categoryKey))]]));

  const buckets = new Map<string, I[]>();
  const none: I[] = [];
  for (const item of items) {
    const variantId = variantOf(item);
    const keys = variantId ? keysByVariant.get(variantId) ?? [] : [];
    if (keys.length === 0) {
      none.push(item);
      continue;
    }
    for (const key of keys) buckets.set(key, [...(buckets.get(key) ?? []), item]);
  }

  const groups = [...buckets.entries()].map(([key, list]) => ({ key, name: names.get(key) ?? key, count: list.length, totals: summarize(list) }));
  groups.sort((a, b) => order(b.totals, b.count) - order(a.totals, a.count) || a.name.localeCompare(b.name, "es"));
  if (none.length > 0) groups.push({ key: NO_LABEL_KEY, name: NO_LABEL_NAME, count: none.length, totals: summarize(none) });
  return groups;
}

/** Si algún elemento cayó en más de un grupo (entonces la suma de los grupos pasa el total). */
export function groupsOverlap(groups: ReadonlyArray<{ count: number }>, total: number): boolean {
  return groups.reduce((sum, g) => sum + g.count, 0) > total;
}
