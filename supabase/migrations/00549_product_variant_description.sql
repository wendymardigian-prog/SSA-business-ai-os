-- ============================================================================
-- 00549 — Descripción de las variantes de producto
-- ============================================================================
--
-- Decisión de producto (5/12/2026): cada variante puede llevar una descripción (texto con párrafos), como ya la tiene
-- el producto (`products.description`, 00159). Se usa como variable en los contratos (`{{venta.descripcion_variante}}`)
-- y en las automatizaciones de ventas y servicios (`{{sale.variant_description}}`, `{{service.variant_description}}`).
--
--   product_variants.description   text NULL (hasta 2000 caracteres; la app normaliza: `lib/catalog/variants.ts`).
--
-- Se lee SIEMPRE la de hoy (no se copia al snapshot de la venta): corregirla le llega a lo que se mande o firme después.
-- Un contrato ya firmado no cambia (su texto quedó guardado en `contract_signatures`).
-- El historial lo escribe solo el trigger `catalog_audit` (00170), que compara la fila entera.
-- La escritura sigue siendo la de `products.manage` (00211): sin cambios de RLS ni de permisos (los GRANT de la tabla
-- son por tabla, no por columna).
--
-- Aditiva e idempotente. Va ANTES del deploy: sin la columna, el diálogo de variante falla al guardar.
-- ============================================================================

ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS description text;

-- Hasta 2000 caracteres (la app normaliza y valida; esto es la red).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'product_variants_description_length'
  ) THEN
    ALTER TABLE public.product_variants
      ADD CONSTRAINT product_variants_description_length CHECK (description IS NULL OR char_length(description) <= 2000);
  END IF;
END $$;

COMMENT ON COLUMN public.product_variants.description IS
  'Descripción de la variante (texto con párrafos, hasta 2000). Variable de contratos y automatizaciones; se lee la de hoy.';
