-- ============================================================================
-- 00548 — La plantilla del servicio, también en «No crearlo solo»
-- ============================================================================
--
-- Decisión de producto (4/12/2026): cada variante tiene una «Plantilla del servicio» (fecha de inicio, responsable,
-- semáforo y mora) con la que se crea cada servicio suyo, solo al cobrarse o a mano desde Ventas. Una variante en
-- «No crearlo solo» (`mode = none`) puede tenerla: entonces crear el servicio desde su venta NO es «fuera de la
-- regla» (no pide motivo ni la clave `services.create_off_rule`).
--
--   validate_service_settings: `none` acepta start, owner, light y overdue_cut; lo que está se valida igual que en
--                              `create` (la persona de respaldo es opcional). Gemela: validateServiceSettings.
--   svc_template_problems:     nueva, lo que valida la plantilla de `none` (solo la llama la validación).
--   svc_rule_check:            `none` con plantilla (`start` u `owner`) → met, reason «manual_only».
--
-- La creación automática no cambia: `svc_evaluate_auto_creation` sigue cortando en `mode = none` antes de mirar la
-- regla. Una variante sin plantilla (`{}`) sigue igual que antes (`no_rule`).
-- Idempotente (CREATE OR REPLACE, mismas firmas). Va ANTES de desplegar el código (la pantalla guarda la plantilla).
--
-- ─── Definiciones anteriores (leídas de la base el 4/12/2026), para volver atrás ───
--
-- CREATE OR REPLACE FUNCTION app_servicio.validate_service_settings(p jsonb, p_variant_id uuid DEFAULT NULL::uuid)
--  RETURNS text[]
--  LANGUAGE plpgsql
--  STABLE SECURITY DEFINER
--  SET search_path TO ''
-- AS $function$
-- DECLARE
--   v text[] := ARRAY[]::text[];
--   v_mode text;
--   v_allowed text[];
--   v_when jsonb; v_owner jsonb; v_ext jsonb; v_x jsonb;
--   v_product uuid; v_ws uuid;
--   v_fb_product uuid; v_fb_mode text;
--   v_n numeric;
-- BEGIN
--   IF p IS NULL OR jsonb_typeof(p) <> 'object' THEN
--     RETURN ARRAY['la configuración tiene que ser un objeto'];
--   END IF;
--   IF p ? 'v' AND p -> 'v' <> '1'::jsonb THEN v := v || 'versión desconocida'::text; END IF;
--   IF p ? 'mode' AND NOT COALESCE(p ->> 'mode' = ANY (ARRAY['create','extend','none']), false) THEN
--     RETURN v || 'modo desconocido'::text;
--   END IF;
--   v_mode := COALESCE(p ->> 'mode', 'none');
--   v_allowed := CASE v_mode
--     WHEN 'none' THEN ARRAY['v','mode','closes_variant_ids']
--     WHEN 'create' THEN ARRAY['v','mode','when','confirm','start','owner','renewal','light','overdue_cut','closes_variant_ids']
--     ELSE ARRAY['v','mode','when','extend','light','overdue_cut','closes_variant_ids'] END;
--   v := v || app_servicio.unknown_keys(p, v_allowed);
--   IF p ? 'closes_variant_ids' AND jsonb_typeof(p -> 'closes_variant_ids') <> 'null' THEN
--     IF jsonb_typeof(p -> 'closes_variant_ids') <> 'array' OR jsonb_array_length(p -> 'closes_variant_ids') > 20
--        OR EXISTS (SELECT 1 FROM jsonb_array_elements(p -> 'closes_variant_ids') x WHERE NOT app_servicio.j_uuid(x)) THEN
--       v := v || 'las variantes a cerrar no son válidas'::text;
--     ELSIF p_variant_id IS NOT NULL AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(p -> 'closes_variant_ids') t(id) WHERE t.id = p_variant_id::text) THEN
--       v := v || 'la variante no se cierra a sí misma'::text;
--     ELSIF EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.id = p_variant_id) AND EXISTS (
--       SELECT 1 FROM jsonb_array_elements_text(p -> 'closes_variant_ids') t(id)
--        WHERE NOT EXISTS (SELECT 1 FROM public.product_variants a JOIN public.product_variants b ON b.workspace_id = a.workspace_id
--                           WHERE a.id = p_variant_id AND b.id::text = t.id)) THEN
--       v := v || 'las variantes a cerrar tienen que ser de este negocio'::text;
--     END IF;
--   END IF;
--   IF v_mode = 'none' THEN RETURN v; END IF;
--
--   IF p_variant_id IS NOT NULL THEN
--     SELECT pv.product_id, pv.workspace_id INTO v_product, v_ws FROM public.product_variants pv WHERE pv.id = p_variant_id;
--   END IF;
--
--   v_when := p -> 'when';
--   IF v_when IS NULL OR jsonb_typeof(v_when) <> 'object' OR NOT COALESCE(v_when ->> 'rule' = ANY (ARRAY['any_payment','non_reservation','percent','amount']), false) THEN
--     v := v || 'elegí cuándo se crea'::text;
--   ELSIF v_when ->> 'rule' = 'percent' AND NOT (app_servicio.j_int(v_when -> 'value') AND app_servicio.j_num(v_when -> 'value') BETWEEN 1 AND 100) THEN
--     v := v || 'el porcentaje va de 1 a 100'::text;
--   ELSIF v_when ->> 'rule' = 'amount' AND NOT (app_servicio.j_int(v_when -> 'value') AND app_servicio.j_num(v_when -> 'value') >= 1) THEN
--     v := v || 'el monto tiene que ser mayor a cero'::text;
--   END IF;
--
--   IF p ? 'light' THEN
--     v_x := p -> 'light';
--     IF jsonb_typeof(v_x) <> 'object' OR (v_x ? 'overdue_red_days' AND NOT (app_servicio.j_int(v_x -> 'overdue_red_days') AND app_servicio.j_num(v_x -> 'overdue_red_days') BETWEEN 1 AND 365)) THEN
--       v := v || 'los días para rojo por pagos van de 1 a 365'::text;
--     END IF;
--   END IF;
--   IF p ? 'overdue_cut' THEN
--     v_x := p -> 'overdue_cut';
--     IF jsonb_typeof(v_x) <> 'object' OR (v_x ? 'days' AND NOT (app_servicio.j_int(v_x -> 'days') AND app_servicio.j_num(v_x -> 'days') BETWEEN 1 AND 365)) THEN
--       v := v || 'los días de mora van de 1 a 365'::text;
--     END IF;
--   END IF;
--
--   IF v_mode = 'create' THEN
--     IF p ? 'confirm' AND jsonb_typeof(p -> 'confirm') <> 'boolean' THEN v := v || '«Pedir confirmación» tiene que ser sí o no'::text; END IF;
--     IF p ? 'start' AND NOT COALESCE(p ->> 'start' = ANY (ARRAY['payment_date','sale_date','manual']), false) THEN v := v || 'elegí la fecha de inicio'::text; END IF;
--     IF p ? 'renewal' AND NOT COALESCE(p ->> 'renewal' = ANY (ARRAY['new_linked','extend','ask']), false) THEN v := v || 'elegí qué pasa si vuelve a comprar'::text; END IF;
--     v_owner := p -> 'owner';
--     IF v_owner IS NULL OR jsonb_typeof(v_owner) <> 'object' OR NOT COALESCE(v_owner ->> 'mode' = ANY (ARRAY['fixed','round_robin','conditions','previous']), false) THEN
--       v := v || 'elegí cómo se asigna el responsable'::text;
--     ELSE
--       IF v_owner ->> 'mode' = 'fixed' AND NOT app_servicio.j_uuid(v_owner -> 'user_id') THEN v := v || 'elegí la persona'::text; END IF;
--       IF v_owner ->> 'mode' = 'round_robin' AND NOT (jsonb_typeof(v_owner -> 'members') = 'array' AND jsonb_array_length(v_owner -> 'members') > 0) THEN
--         v := v || 'elegí las personas del reparto'::text;
--       END IF;
--       IF v_owner ->> 'mode' = 'conditions' AND NOT (jsonb_typeof(v_owner -> 'conditions') = 'array' AND jsonb_array_length(v_owner -> 'conditions') > 0) THEN
--         v := v || 'agregá al menos una condición'::text;
--       END IF;
--       IF NOT app_servicio.j_uuid(v_owner -> 'fallback_user_id') THEN v := v || 'elegí la persona de respaldo'::text; END IF;
--       IF v_ws IS NOT NULL AND EXISTS (
--         SELECT 1 FROM (
--           SELECT x #>> '{}' AS uid FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_owner -> 'members') = 'array' THEN v_owner -> 'members' ELSE '[]'::jsonb END) x
--           UNION ALL SELECT v_owner ->> 'user_id' WHERE jsonb_typeof(v_owner -> 'user_id') = 'string'
--           UNION ALL SELECT v_owner ->> 'fallback_user_id' WHERE jsonb_typeof(v_owner -> 'fallback_user_id') = 'string'
--         ) people
--         WHERE NOT EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = v_ws AND m.user_id::text = people.uid)
--       ) THEN
--         v := v || 'hay una persona que no es del equipo'::text;
--       END IF;
--     END IF;
--   END IF;
--
--   IF v_mode = 'extend' THEN
--     v_ext := p -> 'extend';
--     IF v_ext IS NULL OR jsonb_typeof(v_ext) <> 'object' THEN
--       v := v || 'elegí cuánto suma'::text;
--       v := v || 'elegí la variante de respaldo'::text;
--     ELSE
--       IF NOT (app_servicio.j_int(v_ext -> 'n') AND app_servicio.j_num(v_ext -> 'n') BETWEEN 1 AND 1000) THEN v := v || 'elegí cuánto suma'::text; END IF;
--       IF v_ext ? 'unit' AND NOT COALESCE(v_ext ->> 'unit' = ANY (ARRAY['days','weeks','months']), false) THEN v := v || 'elegí días, semanas o meses'::text; END IF;
--       IF v_ext ? 'if_no_service' AND NOT COALESCE(v_ext ->> 'if_no_service' = ANY (ARRAY['confirm','create']), false) THEN
--         v := v || 'elegí qué pasa si no tiene un servicio para extender'::text;
--       END IF;
--       IF v_ext ? 'target_variant_ids' AND jsonb_typeof(v_ext -> 'target_variant_ids') <> 'null'
--          AND NOT (jsonb_typeof(v_ext -> 'target_variant_ids') = 'array'
--                   AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_ext -> 'target_variant_ids') x WHERE NOT app_servicio.j_uuid(x))) THEN
--         v := v || 'las variantes a extender no son válidas'::text;
--       END IF;
--       IF NOT app_servicio.j_uuid(v_ext -> 'fallback_variant_id') THEN
--         v := v || 'elegí la variante de respaldo'::text;
--       ELSIF v_product IS NOT NULL THEN
--         SELECT pv.product_id, COALESCE(pv.service_settings ->> 'mode', 'none') INTO v_fb_product, v_fb_mode
--           FROM public.product_variants pv WHERE pv.id = (v_ext ->> 'fallback_variant_id')::uuid;
--         IF v_fb_product IS DISTINCT FROM v_product THEN v := v || 'la variante de respaldo tiene que ser de este producto'::text;
--         ELSIF v_fb_mode <> 'create' THEN v := v || 'la variante de respaldo tiene que crear un servicio'::text;
--         END IF;
--       END IF;
--       IF v_product IS NOT NULL AND jsonb_typeof(v_ext -> 'target_variant_ids') = 'array' AND EXISTS (
--         SELECT 1 FROM jsonb_array_elements_text(v_ext -> 'target_variant_ids') t(id)
--         WHERE NOT EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.id::text = t.id AND pv.product_id = v_product)
--       ) THEN
--         v := v || 'las variantes a extender tienen que ser de este producto'::text;
--       END IF;
--     END IF;
--   END IF;
--   RETURN v;
-- END;
-- $function$;
--
-- CREATE OR REPLACE FUNCTION app_servicio.svc_rule_check(p_sale_id uuid)
--  RETURNS jsonb
--  LANGUAGE plpgsql
--  STABLE SECURITY DEFINER
--  SET search_path TO ''
-- AS $function$
-- DECLARE
--   v_sale public.sales;
--   v_settings jsonb;
--   v_facts jsonb;
--   v_rule text;
--   v_input jsonb;
--   v_enabled timestamptz;
-- BEGIN
--   SELECT * INTO v_sale FROM public.sales WHERE id = p_sale_id;
--   IF v_sale.id IS NULL THEN RAISE EXCEPTION 'No existe la venta' USING ERRCODE = 'SV002'; END IF;
--   IF NOT app_servicio.is_system() AND NOT (public.is_workspace_member(v_sale.workspace_id) AND public.can_see_sale(v_sale)) THEN
--     RAISE EXCEPTION 'No tenés permiso para hacer esto' USING ERRCODE = 'SV004';
--   END IF;
--   SELECT pv.service_settings INTO v_settings FROM public.product_variants pv WHERE pv.id = v_sale.product_variant_id;
--   IF COALESCE(v_settings ->> 'mode', 'none') = 'none' THEN
--     RETURN jsonb_build_object('met', false, 'reason', 'no_rule', 'mode', 'none', 'variant_id', v_sale.product_variant_id);
--   END IF;
--   IF EXISTS (SELECT 1 FROM app_servicio.services s WHERE s.sale_id = p_sale_id OR p_sale_id = ANY (s.extension_sale_ids)) THEN
--     RETURN jsonb_build_object('met', false, 'reason', 'already_has_service', 'mode', v_settings ->> 'mode', 'variant_id', v_sale.product_variant_id);
--   END IF;
--   v_facts := app_servicio.svc_sale_facts(p_sale_id);
--   v_rule := v_settings #>> '{when,rule}';
--   v_enabled := (v_settings #>> '{when,enabled_at}')::timestamptz;
--   IF NOT (v_facts ->> 'hasAnyPaid')::boolean THEN
--     RETURN jsonb_build_object('met', false, 'reason', 'no_payment', 'mode', v_settings ->> 'mode', 'variant_id', v_sale.product_variant_id);
--   END IF;
--   IF v_enabled IS NOT NULL AND (v_facts ->> 'lastPaidAt')::timestamptz < v_enabled THEN
--     RETURN jsonb_build_object('met', false, 'reason', 'before_enabled', 'mode', v_settings ->> 'mode', 'variant_id', v_sale.product_variant_id);
--   END IF;
--   v_input := v_facts || jsonb_build_object('rule', v_rule, 'value', v_settings #> '{when,value}');
--   IF app_servicio.svc_rule_met(v_input) THEN
--     RETURN jsonb_build_object('met', true, 'reason', 'met', 'mode', v_settings ->> 'mode', 'variant_id', v_sale.product_variant_id);
--   END IF;
--   RETURN jsonb_build_object('met', false, 'mode', v_settings ->> 'mode', 'variant_id', v_sale.product_variant_id, 'reason',
--     CASE v_rule WHEN 'non_reservation' THEN 'only_reservation' WHEN 'percent' THEN 'below_percent' WHEN 'amount' THEN 'below_amount' ELSE 'no_payment' END);
-- END;
-- $function$;
-- ============================================================================

CREATE OR REPLACE FUNCTION app_servicio.svc_template_problems(p jsonb, p_ws uuid, p_fallback_required boolean)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
-- 00548: la plantilla del servicio de una variante en «No crearlo solo» (semáforo, mora, fecha de inicio y responsable),
-- cuando está. Gemela de lightProblems + ownerProblems (lib/services/settings.ts).
DECLARE
  v text[] := ARRAY[]::text[];
  v_x jsonb;
  v_owner jsonb;
BEGIN
  IF p ? 'light' THEN
    v_x := p -> 'light';
    IF jsonb_typeof(v_x) <> 'object' OR (v_x ? 'overdue_red_days' AND NOT (app_servicio.j_int(v_x -> 'overdue_red_days') AND app_servicio.j_num(v_x -> 'overdue_red_days') BETWEEN 1 AND 365)) THEN
      v := v || 'los días para rojo por pagos van de 1 a 365'::text;
    END IF;
  END IF;
  IF p ? 'overdue_cut' THEN
    v_x := p -> 'overdue_cut';
    IF jsonb_typeof(v_x) <> 'object' OR (v_x ? 'days' AND NOT (app_servicio.j_int(v_x -> 'days') AND app_servicio.j_num(v_x -> 'days') BETWEEN 1 AND 365)) THEN
      v := v || 'los días de mora van de 1 a 365'::text;
    END IF;
  END IF;

  IF p ? 'start' AND NOT COALESCE(p ->> 'start' = ANY (ARRAY['payment_date','sale_date','manual']), false) THEN v := v || 'elegí la fecha de inicio'::text; END IF;
  IF p ? 'owner' THEN
  v_owner := p -> 'owner';
  IF v_owner IS NULL OR jsonb_typeof(v_owner) <> 'object' OR NOT COALESCE(v_owner ->> 'mode' = ANY (ARRAY['fixed','round_robin','conditions','previous']), false) THEN
    v := v || 'elegí cómo se asigna el responsable'::text;
  ELSE
    IF v_owner ->> 'mode' = 'fixed' AND NOT app_servicio.j_uuid(v_owner -> 'user_id') THEN v := v || 'elegí la persona'::text; END IF;
    IF v_owner ->> 'mode' = 'round_robin' AND NOT (jsonb_typeof(v_owner -> 'members') = 'array' AND jsonb_array_length(v_owner -> 'members') > 0) THEN
      v := v || 'elegí las personas del reparto'::text;
    END IF;
    IF v_owner ->> 'mode' = 'conditions' AND NOT (jsonb_typeof(v_owner -> 'conditions') = 'array' AND jsonb_array_length(v_owner -> 'conditions') > 0) THEN
      v := v || 'agregá al menos una condición'::text;
    END IF;
    IF (p_fallback_required OR (v_owner ? 'fallback_user_id' AND jsonb_typeof(v_owner -> 'fallback_user_id') <> 'null'))
       AND NOT app_servicio.j_uuid(v_owner -> 'fallback_user_id') THEN v := v || 'elegí la persona de respaldo'::text; END IF;
    IF p_ws IS NOT NULL AND EXISTS (
      SELECT 1 FROM (
        SELECT x #>> '{}' AS uid FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_owner -> 'members') = 'array' THEN v_owner -> 'members' ELSE '[]'::jsonb END) x
        UNION ALL SELECT v_owner ->> 'user_id' WHERE jsonb_typeof(v_owner -> 'user_id') = 'string'
        UNION ALL SELECT v_owner ->> 'fallback_user_id' WHERE jsonb_typeof(v_owner -> 'fallback_user_id') = 'string'
      ) people
      WHERE NOT EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = p_ws AND m.user_id::text = people.uid)
    ) THEN
      v := v || 'hay una persona que no es del equipo'::text;
    END IF;
  END IF;
  END IF;
  RETURN v;
END;
$function$;

REVOKE ALL ON FUNCTION app_servicio.svc_template_problems(jsonb, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app_servicio.svc_template_problems(jsonb, uuid, boolean) TO service_role;

CREATE OR REPLACE FUNCTION app_servicio.validate_service_settings(p jsonb, p_variant_id uuid DEFAULT NULL::uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v text[] := ARRAY[]::text[];
  v_mode text;
  v_allowed text[];
  v_when jsonb; v_owner jsonb; v_ext jsonb; v_x jsonb;
  v_product uuid; v_ws uuid;
  v_fb_product uuid; v_fb_mode text;
  v_n numeric;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'object' THEN
    RETURN ARRAY['la configuración tiene que ser un objeto'];
  END IF;
  IF p ? 'v' AND p -> 'v' <> '1'::jsonb THEN v := v || 'versión desconocida'::text; END IF;
  IF p ? 'mode' AND NOT COALESCE(p ->> 'mode' = ANY (ARRAY['create','extend','none']), false) THEN
    RETURN v || 'modo desconocido'::text;
  END IF;
  v_mode := COALESCE(p ->> 'mode', 'none');
  v_allowed := CASE v_mode
    WHEN 'none' THEN ARRAY['v','mode','closes_variant_ids','start','owner','light','overdue_cut']  -- 00548: la plantilla
    WHEN 'create' THEN ARRAY['v','mode','when','confirm','start','owner','renewal','light','overdue_cut','closes_variant_ids']
    ELSE ARRAY['v','mode','when','extend','light','overdue_cut','closes_variant_ids'] END;
  v := v || app_servicio.unknown_keys(p, v_allowed);
  IF p ? 'closes_variant_ids' AND jsonb_typeof(p -> 'closes_variant_ids') <> 'null' THEN
    IF jsonb_typeof(p -> 'closes_variant_ids') <> 'array' OR jsonb_array_length(p -> 'closes_variant_ids') > 20
       OR EXISTS (SELECT 1 FROM jsonb_array_elements(p -> 'closes_variant_ids') x WHERE NOT app_servicio.j_uuid(x)) THEN
      v := v || 'las variantes a cerrar no son válidas'::text;
    ELSIF p_variant_id IS NOT NULL AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(p -> 'closes_variant_ids') t(id) WHERE t.id = p_variant_id::text) THEN
      v := v || 'la variante no se cierra a sí misma'::text;
    ELSIF EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.id = p_variant_id) AND EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(p -> 'closes_variant_ids') t(id)
       WHERE NOT EXISTS (SELECT 1 FROM public.product_variants a JOIN public.product_variants b ON b.workspace_id = a.workspace_id
                          WHERE a.id = p_variant_id AND b.id::text = t.id)) THEN
      v := v || 'las variantes a cerrar tienen que ser de este negocio'::text;
    END IF;
  END IF;
  IF p_variant_id IS NOT NULL THEN
    SELECT pv.product_id, pv.workspace_id INTO v_product, v_ws FROM public.product_variants pv WHERE pv.id = p_variant_id;
  END IF;

  -- 00548: en «No crearlo solo» la plantilla es opcional; lo que está se valida igual (el respaldo, opcional).
  IF v_mode = 'none' THEN
    v := v || app_servicio.svc_template_problems(p, v_ws, false);
    RETURN v;
  END IF;

  v_when := p -> 'when';
  IF v_when IS NULL OR jsonb_typeof(v_when) <> 'object' OR NOT COALESCE(v_when ->> 'rule' = ANY (ARRAY['any_payment','non_reservation','percent','amount']), false) THEN
    v := v || 'elegí cuándo se crea'::text;
  ELSIF v_when ->> 'rule' = 'percent' AND NOT (app_servicio.j_int(v_when -> 'value') AND app_servicio.j_num(v_when -> 'value') BETWEEN 1 AND 100) THEN
    v := v || 'el porcentaje va de 1 a 100'::text;
  ELSIF v_when ->> 'rule' = 'amount' AND NOT (app_servicio.j_int(v_when -> 'value') AND app_servicio.j_num(v_when -> 'value') >= 1) THEN
    v := v || 'el monto tiene que ser mayor a cero'::text;
  END IF;

  IF p ? 'light' THEN
    v_x := p -> 'light';
    IF jsonb_typeof(v_x) <> 'object' OR (v_x ? 'overdue_red_days' AND NOT (app_servicio.j_int(v_x -> 'overdue_red_days') AND app_servicio.j_num(v_x -> 'overdue_red_days') BETWEEN 1 AND 365)) THEN
      v := v || 'los días para rojo por pagos van de 1 a 365'::text;
    END IF;
  END IF;
  IF p ? 'overdue_cut' THEN
    v_x := p -> 'overdue_cut';
    IF jsonb_typeof(v_x) <> 'object' OR (v_x ? 'days' AND NOT (app_servicio.j_int(v_x -> 'days') AND app_servicio.j_num(v_x -> 'days') BETWEEN 1 AND 365)) THEN
      v := v || 'los días de mora van de 1 a 365'::text;
    END IF;
  END IF;

  IF v_mode = 'create' THEN
    IF p ? 'confirm' AND jsonb_typeof(p -> 'confirm') <> 'boolean' THEN v := v || '«Pedir confirmación» tiene que ser sí o no'::text; END IF;
    IF p ? 'start' AND NOT COALESCE(p ->> 'start' = ANY (ARRAY['payment_date','sale_date','manual']), false) THEN v := v || 'elegí la fecha de inicio'::text; END IF;
    IF p ? 'renewal' AND NOT COALESCE(p ->> 'renewal' = ANY (ARRAY['new_linked','extend','ask']), false) THEN v := v || 'elegí qué pasa si vuelve a comprar'::text; END IF;
    v_owner := p -> 'owner';
    IF v_owner IS NULL OR jsonb_typeof(v_owner) <> 'object' OR NOT COALESCE(v_owner ->> 'mode' = ANY (ARRAY['fixed','round_robin','conditions','previous']), false) THEN
      v := v || 'elegí cómo se asigna el responsable'::text;
    ELSE
      IF v_owner ->> 'mode' = 'fixed' AND NOT app_servicio.j_uuid(v_owner -> 'user_id') THEN v := v || 'elegí la persona'::text; END IF;
      IF v_owner ->> 'mode' = 'round_robin' AND NOT (jsonb_typeof(v_owner -> 'members') = 'array' AND jsonb_array_length(v_owner -> 'members') > 0) THEN
        v := v || 'elegí las personas del reparto'::text;
      END IF;
      IF v_owner ->> 'mode' = 'conditions' AND NOT (jsonb_typeof(v_owner -> 'conditions') = 'array' AND jsonb_array_length(v_owner -> 'conditions') > 0) THEN
        v := v || 'agregá al menos una condición'::text;
      END IF;
      IF NOT app_servicio.j_uuid(v_owner -> 'fallback_user_id') THEN v := v || 'elegí la persona de respaldo'::text; END IF;
      IF v_ws IS NOT NULL AND EXISTS (
        SELECT 1 FROM (
          SELECT x #>> '{}' AS uid FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_owner -> 'members') = 'array' THEN v_owner -> 'members' ELSE '[]'::jsonb END) x
          UNION ALL SELECT v_owner ->> 'user_id' WHERE jsonb_typeof(v_owner -> 'user_id') = 'string'
          UNION ALL SELECT v_owner ->> 'fallback_user_id' WHERE jsonb_typeof(v_owner -> 'fallback_user_id') = 'string'
        ) people
        WHERE NOT EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = v_ws AND m.user_id::text = people.uid)
      ) THEN
        v := v || 'hay una persona que no es del equipo'::text;
      END IF;
    END IF;
  END IF;

  IF v_mode = 'extend' THEN
    v_ext := p -> 'extend';
    IF v_ext IS NULL OR jsonb_typeof(v_ext) <> 'object' THEN
      v := v || 'elegí cuánto suma'::text;
      v := v || 'elegí la variante de respaldo'::text;
    ELSE
      IF NOT (app_servicio.j_int(v_ext -> 'n') AND app_servicio.j_num(v_ext -> 'n') BETWEEN 1 AND 1000) THEN v := v || 'elegí cuánto suma'::text; END IF;
      IF v_ext ? 'unit' AND NOT COALESCE(v_ext ->> 'unit' = ANY (ARRAY['days','weeks','months']), false) THEN v := v || 'elegí días, semanas o meses'::text; END IF;
      IF v_ext ? 'if_no_service' AND NOT COALESCE(v_ext ->> 'if_no_service' = ANY (ARRAY['confirm','create']), false) THEN
        v := v || 'elegí qué pasa si no tiene un servicio para extender'::text;
      END IF;
      IF v_ext ? 'target_variant_ids' AND jsonb_typeof(v_ext -> 'target_variant_ids') <> 'null'
         AND NOT (jsonb_typeof(v_ext -> 'target_variant_ids') = 'array'
                  AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_ext -> 'target_variant_ids') x WHERE NOT app_servicio.j_uuid(x))) THEN
        v := v || 'las variantes a extender no son válidas'::text;
      END IF;
      IF NOT app_servicio.j_uuid(v_ext -> 'fallback_variant_id') THEN
        v := v || 'elegí la variante de respaldo'::text;
      ELSIF v_product IS NOT NULL THEN
        SELECT pv.product_id, COALESCE(pv.service_settings ->> 'mode', 'none') INTO v_fb_product, v_fb_mode
          FROM public.product_variants pv WHERE pv.id = (v_ext ->> 'fallback_variant_id')::uuid;
        IF v_fb_product IS DISTINCT FROM v_product THEN v := v || 'la variante de respaldo tiene que ser de este producto'::text;
        ELSIF v_fb_mode <> 'create' THEN v := v || 'la variante de respaldo tiene que crear un servicio'::text;
        END IF;
      END IF;
      IF v_product IS NOT NULL AND jsonb_typeof(v_ext -> 'target_variant_ids') = 'array' AND EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(v_ext -> 'target_variant_ids') t(id)
        WHERE NOT EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.id::text = t.id AND pv.product_id = v_product)
      ) THEN
        v := v || 'las variantes a extender tienen que ser de este producto'::text;
      END IF;
    END IF;
  END IF;
  RETURN v;
END;
$function$;

CREATE OR REPLACE FUNCTION app_servicio.svc_rule_check(p_sale_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_sale public.sales;
  v_settings jsonb;
  v_facts jsonb;
  v_rule text;
  v_input jsonb;
  v_enabled timestamptz;
BEGIN
  SELECT * INTO v_sale FROM public.sales WHERE id = p_sale_id;
  IF v_sale.id IS NULL THEN RAISE EXCEPTION 'No existe la venta' USING ERRCODE = 'SV002'; END IF;
  IF NOT app_servicio.is_system() AND NOT (public.is_workspace_member(v_sale.workspace_id) AND public.can_see_sale(v_sale)) THEN
    RAISE EXCEPTION 'No tenés permiso para hacer esto' USING ERRCODE = 'SV004';
  END IF;
  SELECT pv.service_settings INTO v_settings FROM public.product_variants pv WHERE pv.id = v_sale.product_variant_id;
  IF COALESCE(v_settings ->> 'mode', 'none') = 'none' THEN
    -- 00548: con plantilla, el servicio se crea a mano desde su venta (no es «fuera de la regla»).
    IF v_settings ? 'start' OR v_settings ? 'owner' THEN
      IF EXISTS (SELECT 1 FROM app_servicio.services s WHERE s.sale_id = p_sale_id OR p_sale_id = ANY (s.extension_sale_ids)) THEN
        RETURN jsonb_build_object('met', false, 'reason', 'already_has_service', 'mode', 'none', 'variant_id', v_sale.product_variant_id);
      END IF;
      RETURN jsonb_build_object('met', true, 'reason', 'manual_only', 'mode', 'none', 'variant_id', v_sale.product_variant_id);
    END IF;
    RETURN jsonb_build_object('met', false, 'reason', 'no_rule', 'mode', 'none', 'variant_id', v_sale.product_variant_id);
  END IF;
  IF EXISTS (SELECT 1 FROM app_servicio.services s WHERE s.sale_id = p_sale_id OR p_sale_id = ANY (s.extension_sale_ids)) THEN
    RETURN jsonb_build_object('met', false, 'reason', 'already_has_service', 'mode', v_settings ->> 'mode', 'variant_id', v_sale.product_variant_id);
  END IF;
  v_facts := app_servicio.svc_sale_facts(p_sale_id);
  v_rule := v_settings #>> '{when,rule}';
  v_enabled := (v_settings #>> '{when,enabled_at}')::timestamptz;
  IF NOT (v_facts ->> 'hasAnyPaid')::boolean THEN
    RETURN jsonb_build_object('met', false, 'reason', 'no_payment', 'mode', v_settings ->> 'mode', 'variant_id', v_sale.product_variant_id);
  END IF;
  IF v_enabled IS NOT NULL AND (v_facts ->> 'lastPaidAt')::timestamptz < v_enabled THEN
    RETURN jsonb_build_object('met', false, 'reason', 'before_enabled', 'mode', v_settings ->> 'mode', 'variant_id', v_sale.product_variant_id);
  END IF;
  v_input := v_facts || jsonb_build_object('rule', v_rule, 'value', v_settings #> '{when,value}');
  IF app_servicio.svc_rule_met(v_input) THEN
    RETURN jsonb_build_object('met', true, 'reason', 'met', 'mode', v_settings ->> 'mode', 'variant_id', v_sale.product_variant_id);
  END IF;
  RETURN jsonb_build_object('met', false, 'mode', v_settings ->> 'mode', 'variant_id', v_sale.product_variant_id, 'reason',
    CASE v_rule WHEN 'non_reservation' THEN 'only_reservation' WHEN 'percent' THEN 'below_percent' WHEN 'amount' THEN 'below_amount' ELSE 'no_payment' END);
END;
$function$;
