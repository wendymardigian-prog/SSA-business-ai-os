-- @plantilla-quitar(servicios)
-- 00556_program_item_stats
-- Portal › un programa › Contenido en tarjetas: los numeros de cada clase y actividad, en una sola consulta.
--
-- `app_servicio.program_item_stats(producto)` devuelve
--   { students: N, by_item: { <program_item_id>: { viewed, comments, submissions, pending } } }
-- y la pantalla arma con eso los contadores de cada modulo (lib/program/content-stats.ts).
--
-- Que cuenta cada numero:
--   * students    = personas distintas con acceso al programa HOY (portal_access de la seccion 'program', sin revocar,
--                   ya empezado y sin vencer), sin servicios de prueba. Mismo criterio que `inactive_14d` de
--                   program_card_metrics.
--   * viewed      = personas distintas que marcaron la clase como vista (program_progress.completed_at), sin servicios
--                   de prueba. Sin limite de fecha.
--   * comments    = comentarios de la clase (posts y respuestas) sin borrar ni ocultar.
--   * submissions = personas distintas que entregaron la actividad o evaluacion (context 'portal', status 'received'):
--                   si alguien reentrega, cuenta 1.
--   * pending     = entregas de una ACTIVIDAD esperando revision (review_status vacio o 'pending'): la misma regla que
--                   countPendingSubmissions y el filtro «Pendientes» de Por revisar. Una evaluacion se corrige sola.
--
-- Solo lectura. Permiso: el de la pantalla (program.manage, program.activate o portal.view); si no, '{}'.
-- Aditiva: puede ir antes o despues del codigo (sin ella, la pantalla se ve sin numeros).

CREATE OR REPLACE FUNCTION app_servicio.program_item_stats(p_product_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_ws uuid;
BEGIN
  SELECT workspace_id INTO v_ws FROM public.products WHERE id = p_product_id;
  IF v_ws IS NULL THEN RETURN '{}'::jsonb; END IF;
  IF NOT app_servicio.is_system() AND NOT (public.is_workspace_member(v_ws) AND (
       public.has_permission(v_ws, 'program.manage') OR public.has_permission(v_ws, 'program.activate') OR public.has_permission(v_ws, 'portal.view'))) THEN
    RETURN '{}'::jsonb;
  END IF;
  RETURN jsonb_build_object(
    'students', (
      SELECT count(DISTINCT a.contact_id)::int
        FROM app_servicio_portal.portal_access a
        JOIN app_servicio.services sv ON sv.id = a.service_id
       WHERE a.product_id = p_product_id AND a.section = 'program' AND a.revoked_at IS NULL
         AND a.starts_at <= now() AND (a.ends_at IS NULL OR a.ends_at > now()) AND NOT sv.is_test),
    'by_item', COALESCE((
      SELECT jsonb_object_agg(x.id, jsonb_strip_nulls(jsonb_build_object(
               'viewed', NULLIF(x.viewed, 0), 'comments', NULLIF(x.comments, 0),
               'submissions', NULLIF(x.submissions, 0), 'pending', NULLIF(x.pending, 0))))
        FROM (
          SELECT i.id,
                 (SELECT count(DISTINCT g.contact_id)::int FROM app_servicio_portal.program_progress g
                   WHERE g.program_item_id = i.id AND g.completed_at IS NOT NULL
                     AND NOT EXISTS (SELECT 1 FROM app_servicio.services sv
                                      WHERE sv.contact_id = g.contact_id AND sv.product_id = p_product_id AND sv.is_test)) AS viewed,
                 (SELECT count(*)::int FROM app_servicio_portal.community_posts c
                   WHERE c.program_item_id = i.id AND c.deleted_at IS NULL AND c.hidden_at IS NULL) AS comments,
                 CASE WHEN i.form_id IS NULL THEN 0 ELSE
                   (SELECT count(DISTINCT fs.contact_id)::int FROM public.form_submissions fs
                     WHERE fs.form_id = i.form_id AND fs.workspace_id = v_ws AND fs.context = 'portal' AND fs.status = 'received') END AS submissions,
                 CASE WHEN i.form_id IS NULL THEN 0 ELSE
                   (SELECT count(*)::int FROM public.form_submissions fs JOIN public.forms f ON f.id = fs.form_id
                     WHERE fs.form_id = i.form_id AND fs.workspace_id = v_ws AND fs.context = 'portal' AND fs.status = 'received'
                       AND f.type = 'activity' AND (fs.review_status IS NULL OR fs.review_status = 'pending')) END AS pending
            FROM app_servicio.program_items i
           WHERE i.product_id = p_product_id AND i.kind = 'lesson' AND i.status <> 'archived'
        ) x
       WHERE x.viewed + x.comments + x.submissions + x.pending > 0), '{}'::jsonb));
END;
$$;
COMMENT ON FUNCTION app_servicio.program_item_stats(uuid) IS
  'Portal › Contenido en tarjetas (00556): personas con acceso al programa y, por clase, cuantos la vieron, comentarios, personas que entregaron y entregas por revisar. Solo lectura.';
REVOKE ALL ON FUNCTION app_servicio.program_item_stats(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app_servicio.program_item_stats(uuid) TO authenticated, service_role;
