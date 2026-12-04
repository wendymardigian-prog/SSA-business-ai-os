-- ============================================================================
-- 00547 — El servicio de un Evento empieza en la fecha del evento
-- ============================================================================
--
-- Decisión de producto (4/12/2026): una variante de un producto tipo Evento con `event_date` cargada arranca su
-- servicio SIEMPRE ese día, se cree como se cree. Antes, la regla «Fecha de inicio» de la variante (`payment_date` por
-- defecto) le ganaba: un pago cobrado creaba el servicio el día del pago. Si el evento ya pasó, igual su fecha.
--
--   svc_create_service:  la fecha del evento gana a `starts_on` (cubre automático, manual, respaldo y renovación).
--   svc_confirm_service: la fecha del evento gana a `p_start_on` al confirmar uno pendiente.
--
-- El fin se calcula desde ahí con la duración de la variante (igual que antes). Un Evento SIN fecha y los demás
-- tipos no cambian. «Editar fechas» (`svc_set_dates`) sigue pudiendo corregir a mano un servicio puntual.
-- Gemela de pantalla: `lib/services/service-start.ts`.
--
-- Diagnóstico (solo lee): los servicios de eventos que ya arrancaron en otra fecha.
--   SELECT s.id, s.status, s.starts_on, v.event_date FROM app_servicio.services s
--     JOIN public.products p ON p.id = s.product_id JOIN public.product_variants v ON v.id = s.product_variant_id
--    WHERE p.product_type = 'evento' AND v.event_date IS NOT NULL AND s.status <> 'cancelled'
--      AND s.starts_on IS DISTINCT FROM v.event_date;
--
-- Idempotente (CREATE OR REPLACE, misma firma). Puede ir antes o después del deploy.
--
-- ─── Definiciones anteriores (leídas de la base el 4/12/2026), para volver atrás ───
--
-- CREATE OR REPLACE FUNCTION app_servicio.svc_create_service(p jsonb)
--  RETURNS uuid
--  LANGUAGE plpgsql
--  SECURITY DEFINER
--  SET search_path TO ''
-- AS $function$
-- DECLARE
--   v_contact public.contacts;
--   v_var public.product_variants;
--   v_product public.products;
--   v_sale public.sales;
--   v_existing uuid;
--   v_origin text := COALESCE(p ->> 'origin', 'manual');
--   v_status text := COALESCE(p ->> 'status', 'active');
--   v_reason text := nullif(btrim(p ->> 'origin_reason'), '');
--   v_start date; v_end date; v_owner uuid; v_pick jsonb;
--   v_id uuid;
--   s app_servicio.services;
-- BEGIN
--   SELECT * INTO v_contact FROM public.contacts WHERE id = (p ->> 'contact_id')::uuid;
--   IF v_contact.id IS NULL THEN RAISE EXCEPTION 'No existe el contacto' USING ERRCODE = 'SV002'; END IF;
--   IF p ? 'workspace_id' AND (p ->> 'workspace_id')::uuid <> v_contact.workspace_id THEN RAISE EXCEPTION 'El contacto es de otro negocio' USING ERRCODE = 'SV002'; END IF;
--   IF NOT app_servicio.is_system() THEN
--     IF NOT public.is_workspace_member(v_contact.workspace_id) OR NOT public.has_permission(v_contact.workspace_id, 'services.create') THEN
--       RAISE EXCEPTION 'No tenés permiso para hacer esto' USING ERRCODE = 'SV004';
--     END IF;
--   END IF;
--   IF NOT COALESCE(v_origin = ANY (ARRAY['sale','courtesy','test','manual','recovery']), false) THEN
--     RAISE EXCEPTION 'Origen desconocido' USING ERRCODE = 'SV012';
--   END IF;
--   SELECT * INTO v_var FROM public.product_variants WHERE id = (p ->> 'variant_id')::uuid AND workspace_id = v_contact.workspace_id;
--   IF v_var.id IS NULL THEN RAISE EXCEPTION 'Elegí la variante' USING ERRCODE = 'SV012'; END IF;
--   SELECT * INTO v_product FROM public.products WHERE id = v_var.product_id;
--   IF p ? 'sale_id' AND (p ->> 'sale_id') IS NOT NULL THEN
--     SELECT * INTO v_sale FROM public.sales WHERE id = (p ->> 'sale_id')::uuid AND workspace_id = v_contact.workspace_id;
--     IF v_sale.id IS NULL OR v_sale.contact_id <> v_contact.id THEN RAISE EXCEPTION 'La venta no es de este contacto' USING ERRCODE = 'SV002'; END IF;
--     SELECT id INTO v_existing FROM app_servicio.services WHERE sale_id = v_sale.id;
--     IF v_existing IS NOT NULL THEN
--       RAISE EXCEPTION 'Esta venta ya tiene su servicio' USING ERRCODE = 'SV013', DETAIL = v_existing::text;
--     END IF;
--   ELSIF v_reason IS NULL THEN
--     RAISE EXCEPTION 'Sin venta, escribí el motivo' USING ERRCODE = 'SV012';
--   END IF;
--   -- Crear desde una venta que no cumple la regla pide su clave y motivo (F95).
--   IF COALESCE((p ->> 'off_rule')::boolean, false) AND NOT app_servicio.is_system() THEN
--     IF NOT public.has_permission(v_contact.workspace_id, 'services.create_off_rule') THEN
--       RAISE EXCEPTION 'No tenés permiso para crear un servicio fuera de la regla' USING ERRCODE = 'SV004';
--     END IF;
--     IF v_reason IS NULL THEN RAISE EXCEPTION 'Escribí el motivo' USING ERRCODE = 'SV014'; END IF;
--   END IF;
--
--   -- Fechas (F9): un Evento empieza en su fecha; si no, la que llega o hoy.
--   v_start := COALESCE((p ->> 'starts_on')::date,
--                       CASE WHEN v_product.product_type = 'evento' THEN v_var.event_date END,
--                       app_servicio.today_in(v_contact.workspace_id));
--   v_end := COALESCE((p ->> 'ends_on')::date, CASE v_var.duration_type
--              WHEN 'days' THEN v_start + v_var.duration_value - 1
--              WHEN 'weeks' THEN v_start + v_var.duration_value * 7 - 1
--              WHEN 'months' THEN (v_start + make_interval(months => v_var.duration_value))::date - 1
--              ELSE NULL END);
--   v_owner := (p ->> 'owner_user_id')::uuid;
--   IF v_owner IS NULL AND v_status <> 'pending_confirmation' THEN
--     v_pick := app_servicio.svc_pick_owner(v_var.id, v_contact.id,
--       (SELECT owner_user_id FROM app_servicio.services WHERE id = (p ->> 'previous_service_id')::uuid));
--     v_owner := (v_pick ->> 'userId')::uuid;
--     IF v_owner IS NULL THEN RAISE EXCEPTION 'Elegí el responsable' USING ERRCODE = 'SV015'; END IF;
--   ELSIF v_owner IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = v_contact.workspace_id AND m.user_id = v_owner) THEN
--     RAISE EXCEPTION 'El responsable no es del equipo' USING ERRCODE = 'SV015';
--   END IF;
--
--   BEGIN
--     INSERT INTO app_servicio.services (workspace_id, contact_id, product_id, product_variant_id, sale_id, origin, origin_reason, previous_service_id,
--       status, starts_on, ends_on, owner_user_id, product_snapshot, price_cents, currency, is_test, flags, created_by)
--     VALUES (v_contact.workspace_id, v_contact.id, v_var.product_id, v_var.id, v_sale.id, v_origin, v_reason, (p ->> 'previous_service_id')::uuid,
--       v_status, v_start, v_end, v_owner,
--       jsonb_build_object('product_name', v_product.name, 'product_type', v_product.product_type, 'variant_name', v_var.name,
--                          'duration_type', v_var.duration_type, 'duration_value', v_var.duration_value, 'event_date', v_var.event_date),
--       CASE WHEN v_sale.id IS NOT NULL THEN round(v_sale.final_amount * 100)::bigint ELSE round(v_var.price * 100)::bigint END,
--       COALESCE(v_sale.currency, 'USD'), v_origin = 'test',
--       COALESCE(p -> 'flags', '{}'::jsonb) || CASE WHEN v_pick IS NOT NULL AND (v_pick ->> 'usedFallback')::boolean THEN '{"owner_fallback": true}'::jsonb ELSE '{}'::jsonb END,
--       auth.uid())
--     RETURNING id INTO v_id;
--   EXCEPTION WHEN unique_violation THEN
--     SELECT id INTO v_existing FROM app_servicio.services WHERE sale_id = v_sale.id;
--     RAISE EXCEPTION 'Esta venta ya tiene su servicio' USING ERRCODE = 'SV013', DETAIL = COALESCE(v_existing::text, '');
--   END;
--   SELECT * INTO s FROM app_servicio.services WHERE id = v_id;
--   PERFORM app_servicio.audit(s.workspace_id, 'service', s.id, 'svc.created',
--     jsonb_build_object('origin', v_origin, 'status', v_status, 'sale_id', v_sale.id, 'variant_id', v_var.id, 'reason', v_reason));
--   IF v_pick IS NOT NULL AND (v_pick ->> 'usedFallback')::boolean THEN
--     PERFORM app_servicio.notify_admins(s.workspace_id, 'svc_owner_fallback', 'Servicio a nombre del respaldo',
--       'La regla del responsable no encontró a nadie activo: el servicio quedó a nombre de la persona de respaldo.', 'service', s.id);
--   END IF;
--   IF v_status = 'active' THEN
--     PERFORM app_servicio.svc_activate(s.id);
--     -- Carga inicial (F99): empieza en la fase indicada; las anteriores quedan "movidas a mano".
--     IF nullif(btrim(p ->> 'start_phase_name'), '') IS NOT NULL THEN
--       PERFORM app_servicio.svc_move_core(s.id, ph.id, 'Carga inicial')
--         FROM app_servicio.service_phases ph
--        WHERE ph.service_id = s.id AND lower(btrim(ph.name)) = lower(btrim(p ->> 'start_phase_name')) AND ph.status = 'pending'
--        LIMIT 1;
--     END IF;
--   END IF;
--   SELECT * INTO s FROM app_servicio.services WHERE id = v_id;
--   PERFORM app_servicio.emit(s, 'service_created', jsonb_build_object('origin', v_origin));
--   RETURN v_id;
-- END;
-- $function$;
--
-- CREATE OR REPLACE FUNCTION app_servicio.svc_confirm_service(p_service_id uuid, p_start_on date, p_owner_id uuid)
--  RETURNS void
--  LANGUAGE plpgsql
--  SECURITY DEFINER
--  SET search_path TO ''
-- AS $function$
-- DECLARE
--   s app_servicio.services;
--   v_var public.product_variants;
--   v_start date; v_end date; v_owner uuid;
-- BEGIN
--   s := app_servicio.svc_get(p_service_id, true);
--   PERFORM app_servicio.require_service(s, 'services.confirm');
--   IF s.status <> 'pending_confirmation' THEN RAISE EXCEPTION 'Este servicio no está por confirmar' USING ERRCODE = 'SV010'; END IF;
--   SELECT * INTO v_var FROM public.product_variants WHERE id = s.product_variant_id;
--   v_start := COALESCE(p_start_on, s.starts_on, app_servicio.today_in(s.workspace_id));
--   v_end := CASE WHEN s.ends_on IS NOT NULL AND s.starts_on IS NOT NULL THEN v_start + (s.ends_on - s.starts_on) ELSE CASE v_var.duration_type
--              WHEN 'days' THEN v_start + v_var.duration_value - 1
--              WHEN 'weeks' THEN v_start + v_var.duration_value * 7 - 1
--              WHEN 'months' THEN (v_start + make_interval(months => v_var.duration_value))::date - 1
--              ELSE NULL END END;
--   v_owner := COALESCE(p_owner_id, s.owner_user_id, (app_servicio.svc_pick_owner(s.product_variant_id, s.contact_id) ->> 'userId')::uuid);
--   IF v_owner IS NULL THEN RAISE EXCEPTION 'Elegí el responsable' USING ERRCODE = 'SV015'; END IF;
--   UPDATE app_servicio.services SET status = 'active', starts_on = v_start, ends_on = v_end, owner_user_id = v_owner,
--     flags = flags - 'renewal_choice_pending' WHERE id = s.id;
--   PERFORM app_servicio.audit(s.workspace_id, 'service', s.id, 'svc.confirmed', jsonb_build_object('starts_on', v_start, 'owner_user_id', v_owner));
--   PERFORM app_servicio.svc_activate(s.id);
--   SELECT * INTO s FROM app_servicio.services WHERE id = s.id;
--   PERFORM app_servicio.emit(s, 'service_status_changed', jsonb_build_object('previous_status', 'pending_confirmation'));
-- END;
-- $function$;
-- ============================================================================

CREATE OR REPLACE FUNCTION app_servicio.svc_create_service(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_contact public.contacts;
  v_var public.product_variants;
  v_product public.products;
  v_sale public.sales;
  v_existing uuid;
  v_origin text := COALESCE(p ->> 'origin', 'manual');
  v_status text := COALESCE(p ->> 'status', 'active');
  v_reason text := nullif(btrim(p ->> 'origin_reason'), '');
  v_start date; v_end date; v_owner uuid; v_pick jsonb;
  v_id uuid;
  s app_servicio.services;
BEGIN
  SELECT * INTO v_contact FROM public.contacts WHERE id = (p ->> 'contact_id')::uuid;
  IF v_contact.id IS NULL THEN RAISE EXCEPTION 'No existe el contacto' USING ERRCODE = 'SV002'; END IF;
  IF p ? 'workspace_id' AND (p ->> 'workspace_id')::uuid <> v_contact.workspace_id THEN RAISE EXCEPTION 'El contacto es de otro negocio' USING ERRCODE = 'SV002'; END IF;
  IF NOT app_servicio.is_system() THEN
    IF NOT public.is_workspace_member(v_contact.workspace_id) OR NOT public.has_permission(v_contact.workspace_id, 'services.create') THEN
      RAISE EXCEPTION 'No tenés permiso para hacer esto' USING ERRCODE = 'SV004';
    END IF;
  END IF;
  IF NOT COALESCE(v_origin = ANY (ARRAY['sale','courtesy','test','manual','recovery']), false) THEN
    RAISE EXCEPTION 'Origen desconocido' USING ERRCODE = 'SV012';
  END IF;
  SELECT * INTO v_var FROM public.product_variants WHERE id = (p ->> 'variant_id')::uuid AND workspace_id = v_contact.workspace_id;
  IF v_var.id IS NULL THEN RAISE EXCEPTION 'Elegí la variante' USING ERRCODE = 'SV012'; END IF;
  SELECT * INTO v_product FROM public.products WHERE id = v_var.product_id;
  IF p ? 'sale_id' AND (p ->> 'sale_id') IS NOT NULL THEN
    SELECT * INTO v_sale FROM public.sales WHERE id = (p ->> 'sale_id')::uuid AND workspace_id = v_contact.workspace_id;
    IF v_sale.id IS NULL OR v_sale.contact_id <> v_contact.id THEN RAISE EXCEPTION 'La venta no es de este contacto' USING ERRCODE = 'SV002'; END IF;
    SELECT id INTO v_existing FROM app_servicio.services WHERE sale_id = v_sale.id;
    IF v_existing IS NOT NULL THEN
      RAISE EXCEPTION 'Esta venta ya tiene su servicio' USING ERRCODE = 'SV013', DETAIL = v_existing::text;
    END IF;
  ELSIF v_reason IS NULL THEN
    RAISE EXCEPTION 'Sin venta, escribí el motivo' USING ERRCODE = 'SV012';
  END IF;
  -- Crear desde una venta que no cumple la regla pide su clave y motivo (F95).
  IF COALESCE((p ->> 'off_rule')::boolean, false) AND NOT app_servicio.is_system() THEN
    IF NOT public.has_permission(v_contact.workspace_id, 'services.create_off_rule') THEN
      RAISE EXCEPTION 'No tenés permiso para crear un servicio fuera de la regla' USING ERRCODE = 'SV004';
    END IF;
    IF v_reason IS NULL THEN RAISE EXCEPTION 'Escribí el motivo' USING ERRCODE = 'SV014'; END IF;
  END IF;

  -- Fechas (F9, 00547): un Evento con fecha cargada empieza SIEMPRE en su fecha (se cree como se cree: al cobrarse,
  -- a mano, por respaldo o renovación), aunque llegue otra; si no, la que llega o hoy.
  v_start := COALESCE(CASE WHEN v_product.product_type = 'evento' THEN v_var.event_date END,
                      (p ->> 'starts_on')::date,
                      app_servicio.today_in(v_contact.workspace_id));
  v_end := COALESCE((p ->> 'ends_on')::date, CASE v_var.duration_type
             WHEN 'days' THEN v_start + v_var.duration_value - 1
             WHEN 'weeks' THEN v_start + v_var.duration_value * 7 - 1
             WHEN 'months' THEN (v_start + make_interval(months => v_var.duration_value))::date - 1
             ELSE NULL END);
  v_owner := (p ->> 'owner_user_id')::uuid;
  IF v_owner IS NULL AND v_status <> 'pending_confirmation' THEN
    v_pick := app_servicio.svc_pick_owner(v_var.id, v_contact.id,
      (SELECT owner_user_id FROM app_servicio.services WHERE id = (p ->> 'previous_service_id')::uuid));
    v_owner := (v_pick ->> 'userId')::uuid;
    IF v_owner IS NULL THEN RAISE EXCEPTION 'Elegí el responsable' USING ERRCODE = 'SV015'; END IF;
  ELSIF v_owner IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = v_contact.workspace_id AND m.user_id = v_owner) THEN
    RAISE EXCEPTION 'El responsable no es del equipo' USING ERRCODE = 'SV015';
  END IF;

  BEGIN
    INSERT INTO app_servicio.services (workspace_id, contact_id, product_id, product_variant_id, sale_id, origin, origin_reason, previous_service_id,
      status, starts_on, ends_on, owner_user_id, product_snapshot, price_cents, currency, is_test, flags, created_by)
    VALUES (v_contact.workspace_id, v_contact.id, v_var.product_id, v_var.id, v_sale.id, v_origin, v_reason, (p ->> 'previous_service_id')::uuid,
      v_status, v_start, v_end, v_owner,
      jsonb_build_object('product_name', v_product.name, 'product_type', v_product.product_type, 'variant_name', v_var.name,
                         'duration_type', v_var.duration_type, 'duration_value', v_var.duration_value, 'event_date', v_var.event_date),
      CASE WHEN v_sale.id IS NOT NULL THEN round(v_sale.final_amount * 100)::bigint ELSE round(v_var.price * 100)::bigint END,
      COALESCE(v_sale.currency, 'USD'), v_origin = 'test',
      COALESCE(p -> 'flags', '{}'::jsonb) || CASE WHEN v_pick IS NOT NULL AND (v_pick ->> 'usedFallback')::boolean THEN '{"owner_fallback": true}'::jsonb ELSE '{}'::jsonb END,
      auth.uid())
    RETURNING id INTO v_id;
  EXCEPTION WHEN unique_violation THEN
    SELECT id INTO v_existing FROM app_servicio.services WHERE sale_id = v_sale.id;
    RAISE EXCEPTION 'Esta venta ya tiene su servicio' USING ERRCODE = 'SV013', DETAIL = COALESCE(v_existing::text, '');
  END;
  SELECT * INTO s FROM app_servicio.services WHERE id = v_id;
  PERFORM app_servicio.audit(s.workspace_id, 'service', s.id, 'svc.created',
    jsonb_build_object('origin', v_origin, 'status', v_status, 'sale_id', v_sale.id, 'variant_id', v_var.id, 'reason', v_reason));
  IF v_pick IS NOT NULL AND (v_pick ->> 'usedFallback')::boolean THEN
    PERFORM app_servicio.notify_admins(s.workspace_id, 'svc_owner_fallback', 'Servicio a nombre del respaldo',
      'La regla del responsable no encontró a nadie activo: el servicio quedó a nombre de la persona de respaldo.', 'service', s.id);
  END IF;
  IF v_status = 'active' THEN
    PERFORM app_servicio.svc_activate(s.id);
    -- Carga inicial (F99): empieza en la fase indicada; las anteriores quedan "movidas a mano".
    IF nullif(btrim(p ->> 'start_phase_name'), '') IS NOT NULL THEN
      PERFORM app_servicio.svc_move_core(s.id, ph.id, 'Carga inicial')
        FROM app_servicio.service_phases ph
       WHERE ph.service_id = s.id AND lower(btrim(ph.name)) = lower(btrim(p ->> 'start_phase_name')) AND ph.status = 'pending'
       LIMIT 1;
    END IF;
  END IF;
  SELECT * INTO s FROM app_servicio.services WHERE id = v_id;
  PERFORM app_servicio.emit(s, 'service_created', jsonb_build_object('origin', v_origin));
  RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION app_servicio.svc_confirm_service(p_service_id uuid, p_start_on date, p_owner_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  s app_servicio.services;
  v_var public.product_variants;
  v_start date; v_end date; v_owner uuid;
BEGIN
  s := app_servicio.svc_get(p_service_id, true);
  PERFORM app_servicio.require_service(s, 'services.confirm');
  IF s.status <> 'pending_confirmation' THEN RAISE EXCEPTION 'Este servicio no está por confirmar' USING ERRCODE = 'SV010'; END IF;
  SELECT * INTO v_var FROM public.product_variants WHERE id = s.product_variant_id;
  -- 00547: un Evento con fecha cargada se confirma SIEMPRE con su fecha, aunque llegue otra.
  v_start := COALESCE((SELECT v_var.event_date FROM public.products pr WHERE pr.id = s.product_id AND pr.product_type = 'evento'),
                      p_start_on, s.starts_on, app_servicio.today_in(s.workspace_id));
  v_end := CASE WHEN s.ends_on IS NOT NULL AND s.starts_on IS NOT NULL THEN v_start + (s.ends_on - s.starts_on) ELSE CASE v_var.duration_type
             WHEN 'days' THEN v_start + v_var.duration_value - 1
             WHEN 'weeks' THEN v_start + v_var.duration_value * 7 - 1
             WHEN 'months' THEN (v_start + make_interval(months => v_var.duration_value))::date - 1
             ELSE NULL END END;
  v_owner := COALESCE(p_owner_id, s.owner_user_id, (app_servicio.svc_pick_owner(s.product_variant_id, s.contact_id) ->> 'userId')::uuid);
  IF v_owner IS NULL THEN RAISE EXCEPTION 'Elegí el responsable' USING ERRCODE = 'SV015'; END IF;
  UPDATE app_servicio.services SET status = 'active', starts_on = v_start, ends_on = v_end, owner_user_id = v_owner,
    flags = flags - 'renewal_choice_pending' WHERE id = s.id;
  PERFORM app_servicio.audit(s.workspace_id, 'service', s.id, 'svc.confirmed', jsonb_build_object('starts_on', v_start, 'owner_user_id', v_owner));
  PERFORM app_servicio.svc_activate(s.id);
  SELECT * INTO s FROM app_servicio.services WHERE id = s.id;
  PERFORM app_servicio.emit(s, 'service_status_changed', jsonb_build_object('previous_status', 'pending_confirmation'));
END;
$function$;
