-- @plantilla-quitar(servicios)
-- ============================================================================
-- 00561_portal_home_moved_class
-- ============================================================================
-- Inicio del portal: una clase en vivo movida a un día posterior no aparecía como «próxima clase». Una fecha se
-- identifica por su día ORIGINAL (`occurs_on`) y `portal_home` pedía las fechas desde hoy, así que la movida (con el
-- día original ya pasado) quedaba afuera.
--
-- Cambia SOLO el inicio de ese rango: `v_today` pasa a `v_today - 31`. Las terminadas y las canceladas se siguen
-- descartando igual. Misma firma, mismos permisos. Puede ir antes o después del deploy.
--
-- Volver atrás: la definición anterior de `portal_home` está completa en la 00386.
-- ============================================================================

CREATE OR REPLACE FUNCTION app_servicio_portal.portal_home(p_session text, p_product_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  sess jsonb := app_servicio_portal.session_resolve(p_session);
  pf jsonb := app_servicio_portal.program_for(sess, p_product_id, true);
  v_service uuid := (pf ->> 'service_id')::uuid;
  v_contact uuid := (pf ->> 'contact_id')::uuid;
  v_ws uuid := (pf ->> 'workspace_id')::uuid;
  s app_servicio.services;
  v_today date;
  v_tz text;
  v_live jsonb; v_pending jsonb; v_continue jsonb; v_first jsonb; v_cert jsonb; v_lessons jsonb; v_week integer; v_place integer;
  v_ch jsonb;
BEGIN
  SELECT * INTO s FROM app_servicio.services WHERE id = v_service;
  v_tz := app_servicio.points_tz(v_contact, v_ws);
  v_today := (now() AT TIME ZONE v_tz)::date;

  -- Desde 31 días atrás: una clase movida conserva su día original (00561). Lo que ya terminó lo saca `ends_at > now()`.
  -- La próxima clase en vivo de SU variante (sin el link de la reunión: ese sale solo al «Entrar», F223).
  SELECT jsonb_build_object('session_id', o.live_session_id, 'title', ls.title, 'occurs_on', o.occurs_on, 'starts_at', o.starts_at, 'ends_at', o.ends_at)
    INTO v_live
    FROM app_servicio.live_session_occurrences(p_product_id, v_today - 31, v_today + 45) o
    JOIN app_servicio.live_sessions ls ON ls.id = o.live_session_id
   WHERE o.ends_at > now() AND COALESCE(o.status, 'scheduled') <> 'cancelled'
     AND (ls.variant_ids IS NULL OR cardinality(ls.variant_ids) = 0 OR s.product_variant_id = ANY (ls.variant_ids))
   ORDER BY o.starts_at LIMIT 1;

  -- Lo pendiente más cercano que hace la persona.
  SELECT COALESCE(jsonb_agg(x ORDER BY x ->> 'due_at' NULLS LAST, x ->> 'due_on' NULLS LAST), '[]'::jsonb) INTO v_pending FROM (
    SELECT jsonb_build_object('item_id', i.id, 'title', i.name, 'kind', i.kind, 'due_on', i.due_on, 'due_at', i.due_at,
                              'overdue', i.due_on IS NOT NULL AND i.due_on < v_today) x
      FROM app_servicio.service_items i
     WHERE i.service_id = v_service AND i.visible_to_client AND i.status = 'pending' AND NOT i.is_recurring_template AND i.assignee = 'student'
       AND (i.due_on IS NULL OR i.due_on <= v_today + 14)
     ORDER BY i.due_on NULLS LAST, i.due_at NULLS LAST, i.position LIMIT 3) t;

  -- Dónde seguir: la última clase empezada y sin terminar; si no, la primera clase del programa.
  SELECT jsonb_build_object('item_id', it.id, 'title', it.title, 'module_id', it.parent_id, 'module_title', m.title, 'seconds', pp.last_position_seconds)
    INTO v_continue
    FROM app_servicio_portal.program_progress pp
    JOIN app_servicio.program_items it ON it.id = pp.program_item_id AND it.product_id = p_product_id AND it.kind = 'lesson' AND it.status = 'active'
    LEFT JOIN app_servicio.program_items m ON m.id = it.parent_id
   WHERE pp.contact_id = v_contact AND pp.viewed_at IS NOT NULL AND pp.completed_at IS NULL
   ORDER BY pp.updated_at DESC LIMIT 1;
  SELECT jsonb_build_object('item_id', it.id, 'title', it.title, 'module_id', it.parent_id, 'module_title', m.title)
    INTO v_first
    FROM app_servicio.program_items it LEFT JOIN app_servicio.program_items m ON m.id = it.parent_id
   WHERE it.product_id = p_product_id AND it.kind = 'lesson' AND it.status = 'active'
   ORDER BY m.position NULLS FIRST, it.position LIMIT 1;

  -- El certificado (el vigente primero).
  SELECT jsonb_build_object('code', d.code, 'valid', d.status <> 'void' AND d.voided_at IS NULL, 'issued_at', d.created_at)
    INTO v_cert
    FROM public.designs d JOIN public.design_templates t ON t.id = d.template_id AND t.doc_type = 'certificado'
   WHERE d.workspace_id = v_ws AND d.subject_ref ->> 'module' = 'service' AND d.subject_ref ->> 'id' = v_service::text
   ORDER BY (d.voided_at IS NULL) DESC, d.created_at DESC LIMIT 1;

  v_lessons := app_servicio.service_classroom(v_service);
  IF EXISTS (SELECT 1 FROM app_servicio.service_phases ph WHERE ph.service_id = v_service AND ph.challenge -> 'enabled' = 'true'::jsonb) THEN
    v_ch := app_servicio.svc_challenge_view(v_service);
  END IF;
  SELECT COALESCE(sum(points), 0)::integer INTO v_week FROM app_servicio_portal.points_ledger
   WHERE contact_id = v_contact AND product_id = p_product_id AND local_day > v_today - 7;
  SELECT r.n INTO v_place FROM (
    SELECT contact_id, row_number() OVER (ORDER BY sum(points) DESC) n FROM app_servicio_portal.points_ledger
     WHERE product_id = p_product_id AND local_day > v_today - 30 GROUP BY contact_id) r WHERE r.contact_id = v_contact;

  RETURN jsonb_build_object(
    'service_id', v_service, 'today', v_today, 'timezone', v_tz,
    'progress_pct', COALESCE(s.progress_pct, 0),
    'starts_on', s.starts_on, 'ends_on', s.ends_on, 'status', s.status,
    'phases', COALESCE((SELECT jsonb_agg(jsonb_build_object('name', ph.name, 'status', ph.status, 'started_at', ph.started_at, 'completed_at', ph.completed_at,
                                                            'duration_days', ph.duration_days) ORDER BY ph.position)
                          FROM app_servicio.service_phases ph WHERE ph.service_id = v_service), '[]'::jsonb),
    'live', v_live,
    'pending', v_pending,
    'continue', v_continue,
    'first_lesson', v_first,
    'challenge', v_ch,
    'certificate', v_cert,
    'numbers', jsonb_build_object(
      'lessons_viewed', (SELECT count(*) FROM jsonb_array_elements(COALESCE(v_lessons -> 'items', '[]'::jsonb)) e WHERE e ->> 'kind' = 'lesson' AND (e ->> 'viewed_at') IS NOT NULL),
      'lessons_total', (SELECT count(*) FROM jsonb_array_elements(COALESCE(v_lessons -> 'items', '[]'::jsonb)) e WHERE e ->> 'kind' = 'lesson'),
      'activities_sent', (SELECT count(DISTINCT f.form_id) FROM public.form_submissions f
                           JOIN app_servicio.program_items it ON it.form_id = f.form_id AND it.product_id = p_product_id AND it.lesson_type = 'activity'
                           WHERE f.contact_id = v_contact),
      'activities_total', (SELECT count(*) FROM app_servicio.program_items it WHERE it.product_id = p_product_id AND it.lesson_type = 'activity' AND it.status = 'active')),
    'points', CASE WHEN (SELECT portal_settings #> '{points,enabled}' FROM public.products WHERE id = p_product_id) = 'true'::jsonb
                   THEN jsonb_build_object('week', v_week, 'place30', v_place) END);
END;
$$;
