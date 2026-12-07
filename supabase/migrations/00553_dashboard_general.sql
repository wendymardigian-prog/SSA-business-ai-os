-- 00553_dashboard_general
--
-- El dashboard General (panel general) cuenta los contactos nuevos por día,
-- semana o mes y por su PRIMERA fuente. Es la única cifra del dashboard que
-- puede tener miles de filas por período, así que se agrupa en la base en vez
-- de traer cada contacto a la app.
--
-- Aditiva: una función de solo lectura, ninguna tabla, ningún dato cambia.
-- Puede ir antes o después de desplegar el código; sin ella, el dashboard
-- muestra el resto de los bloques y avisa que no pudo contar los contactos.
--
-- SECURITY INVOKER a propósito: la RLS de `contacts` de quien mira decide qué
-- cuenta (un rol con alcance «lo asignado» ve solo lo suyo), igual que
-- `ads_crm_metrics`. No devuelve ningún dato de una persona: solo cantidades
-- agrupadas por los campos de la primera fuente que necesita
-- `touchChannel` (lib/attribution/channel.ts) para nombrarla.
--
-- p_grain: 'day' | 'week' (lunes a domingo) | 'month' | 'all' (sin cubos: el
-- total del período). Los cubos se arman en la zona horaria que se pasa (la de
-- quien mira, la misma con la que la app resolvió el período).
-- p_from / p_to: null = sin límite de ese lado.

CREATE OR REPLACE FUNCTION public.dashboard_general_contacts(
  p_workspace_id uuid,
  p_from         timestamptz,
  p_to           timestamptz,
  p_tz           text,
  p_grain        text
)
RETURNS TABLE (
  bucket      date,
  source      text,
  medium      text,
  origin      text,
  has_ad      boolean,
  has_content boolean,
  contacts    bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    CASE p_grain
      WHEN 'day'   THEN (c.created_at AT TIME ZONE p_tz)::date
      WHEN 'week'  THEN date_trunc('week',  c.created_at AT TIME ZONE p_tz)::date
      WHEN 'month' THEN date_trunc('month', c.created_at AT TIME ZONE p_tz)::date
      ELSE NULL
    END AS bucket,
    lower(nullif(btrim(ft.j->>'source'), '')) AS source,
    lower(nullif(btrim(ft.j->>'medium'), '')) AS medium,
    lower(nullif(btrim(ft.j->>'origin'), '')) AS origin,
    coalesce(ft.j ?| array['ad_id', 'adset_id', 'campaign_id', 'gclid', 'ttclid', 'li_fat_id', 'ctwa_clid'], false) AS has_ad,
    coalesce(ft.j ?| array['social_post_id', 'content_post_id'], false) AS has_content,
    count(*)::bigint AS contacts
  FROM public.contacts c
  CROSS JOIN LATERAL (
    SELECT CASE WHEN jsonb_typeof(c.attribution->'first_touch') = 'object' THEN c.attribution->'first_touch' END AS j
  ) ft
  WHERE c.workspace_id = p_workspace_id
    AND c.deleted_at IS NULL
    AND NOT coalesce(c.is_anonymous, false)
    AND (p_from IS NULL OR c.created_at >= p_from)
    AND (p_to   IS NULL OR c.created_at <= p_to)
    AND p_grain IN ('day', 'week', 'month', 'all')
  GROUP BY 1, 2, 3, 4, 5, 6
$$;

COMMENT ON FUNCTION public.dashboard_general_contacts(uuid, timestamptz, timestamptz, text, text) IS
  'Dashboard General: contactos nuevos por cubo de tiempo y primera fuente. SECURITY INVOKER: la RLS de quien mira decide. Solo cantidades.';

REVOKE ALL ON FUNCTION public.dashboard_general_contacts(uuid, timestamptz, timestamptz, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dashboard_general_contacts(uuid, timestamptz, timestamptz, text, text) TO authenticated, service_role;
