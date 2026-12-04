-- ============================================================================
-- 00546 — Etiquetas de las variantes de producto
-- ============================================================================
--
-- Decisión de producto (4/12/2026): cada variante puede llevar etiquetas libres (varias), como las categorías de
-- automatizaciones (00254) y formularios (00406), para agrupar las métricas de Ventas y Pagos por etiqueta. Sin tabla
-- nueva: viven en una columna de `product_variants`.
--
--   product_variants.labels   text[] NOT NULL DEFAULT '{}' (hasta 10; la app normaliza: `lib/categories.ts`).
--
-- Una venta se agrupa con las etiquetas que su variante tiene HOY (no se copian al snapshot de la venta).
-- El historial lo escribe solo el trigger `catalog_audit` (00170), que compara la fila entera.
-- La escritura sigue siendo la de `products.manage` (00211): sin cambios de RLS ni de permisos.
--
-- Aditiva e idempotente: puede ir antes o después del deploy (sin la columna, el diálogo de variante falla al guardar,
-- así que conviene ANTES).
-- ============================================================================

ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS labels text[] NOT NULL DEFAULT '{}';

-- Hasta 10 etiquetas por variante (la app normaliza y recorta; esto es la red).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'product_variants_labels_max'
  ) THEN
    ALTER TABLE public.product_variants
      ADD CONSTRAINT product_variants_labels_max CHECK (cardinality(labels) <= 10);
  END IF;
END $$;

-- «Variantes con esta etiqueta» (`labels @> array[...]`).
CREATE INDEX IF NOT EXISTS idx_product_variants_labels
  ON public.product_variants USING gin (labels);

COMMENT ON COLUMN public.product_variants.labels IS
  'Etiquetas libres de la variante, hasta 10, para agrupar métricas de Ventas y Pagos. Las normaliza lib/categories.ts.';
