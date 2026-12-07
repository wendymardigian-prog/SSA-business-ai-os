-- ============================================================================
-- 00551 — Historial de publicaciones de Social
-- ============================================================================
--
-- Decisión de producto (6/12/2026): Instagram y TikTok solo traían las publicaciones de los últimos 30 días al
-- conectarse (la ventana de la sincronización nocturna), así que lo anterior nunca entraba. Ahora cada cuenta importa
-- UNA vez todo lo que Zernio tiene guardado, por partes, en la cola (`social_history_import`,
-- `lib/metrics/history-import.ts`). Y se guarda lo descriptivo que Zernio manda y antes se descartaba.
--
--   social_accounts.history_import    jsonb NULL. El avance de esa importación:
--                                     {status: running|done|partial, run_id, page, posts, started_at, finished_at,
--                                      last_error}. NULL = nunca se importó.
--   social_posts.provider_details     jsonb NULL. Lo descriptivo del proveedor que no tiene columna: el id de Zernio,
--                                     si se publicó desde afuera, las imágenes de un carrusel y cuántas son.
--                                     Nunca métricas (esas van en social_post_metrics_daily).
--
-- Más un índice para la grilla de Social, que ahora pide las publicaciones DE CADA CUENTA (antes pedía las 120 más
-- nuevas del negocio entero y una cuenta que publica mucho tapaba a la otra).
--
-- Las dos tablas las escribe solo el servidor; la lectura sigue con sus políticas de siempre (sin permisos por
-- columna: los GRANT son por tabla). Aditiva e idempotente. Va ANTES del deploy: la sincronización de cada noche
-- escribe `provider_details` al guardar una publicación, y sin la columna ese guardado falla.
-- ============================================================================

ALTER TABLE public.social_accounts
  ADD COLUMN IF NOT EXISTS history_import jsonb;

ALTER TABLE public.social_posts
  ADD COLUMN IF NOT EXISTS provider_details jsonb;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'social_accounts_history_import_shape') THEN
    ALTER TABLE public.social_accounts
      ADD CONSTRAINT social_accounts_history_import_shape
      CHECK (history_import IS NULL OR jsonb_typeof(history_import) = 'object');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'social_posts_provider_details_shape') THEN
    ALTER TABLE public.social_posts
      ADD CONSTRAINT social_posts_provider_details_shape
      CHECK (provider_details IS NULL OR jsonb_typeof(provider_details) = 'object');
  END IF;
END $$;

COMMENT ON COLUMN public.social_accounts.history_import IS
  'Avance de la importación única del historial de publicaciones (status running|done|partial, run_id, page, posts, last_error). NULL = nunca se importó. Lo escribe solo lib/metrics/history-import.ts.';
COMMENT ON COLUMN public.social_posts.provider_details IS
  'Lo descriptivo del proveedor sin columna propia (id de Zernio, externo o no, imágenes de un carrusel). Nunca métricas.';

-- La grilla de Social: las más nuevas de UNA cuenta, con el id como desempate del cursor.
CREATE INDEX IF NOT EXISTS idx_social_posts_account_published
  ON public.social_posts (social_account_id, published_at DESC, id DESC)
  WHERE deleted_at IS NULL AND published_at IS NOT NULL;
