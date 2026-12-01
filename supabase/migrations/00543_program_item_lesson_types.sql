-- 00543_program_item_lesson_types
-- Un paso «Módulo o clase» (`program_item`) que apunta a un MODULO puede llevar `ref.lesson_types` (por ejemplo
-- ["video"]): se completa cuando la persona termino todas las clases activas y obligatorias de esos tipos, sin
-- esperar las actividades ni las paginas. Lo usa la variante B2B de la Academy: al ver los videos del modulo 4 se
-- abren los modulos siguientes (su regla de apertura mira la clave del paso).
--
-- Aditiva: sin la clave, las dos funciones hacen exactamente lo de antes. Puede ir antes o despues del codigo.
-- Reescribe dos funciones, copiadas de la base (pg_get_functiondef, 1/12/2026) y con un bloque marcado «00543»:
--   * app_servicio.program_progress_hook: el bloque nuevo va al final del loop por servicio.
--   * app_servicio.journey_item_ref_problems: valida `lesson_types` (gemela: refProblems de
--     lib/services/journey-template.ts, casos en journey-template.cases.json).
--
-- Definiciones anteriores, completas, para volver atras:
--
-- CREATE OR REPLACE FUNCTION app_servicio.program_progress_hook()
--  RETURNS trigger
--  LANGUAGE plpgsql
--  SECURITY DEFINER
--  SET search_path TO ''
-- AS $function$
-- DECLARE
--   it record;
--   par record;
--   sv record;
--   si record;
--   v_total integer;
--   v_done integer;
-- BEGIN
--   BEGIN
--     IF NOT app_servicio.module_on(NEW.workspace_id) THEN RETURN NULL; END IF;
--     IF NEW.completed_at IS NULL OR (TG_OP = 'UPDATE' AND OLD.completed_at IS NOT NULL) THEN RETURN NULL; END IF;
--     PERFORM app_servicio.as_system();
--     SELECT id, kind, parent_id, product_id, status INTO it FROM app_servicio.program_items WHERE id = NEW.program_item_id;
--     IF it.id IS NULL THEN RETURN NULL; END IF;
--     -- Avisos y pasos del camino de los servicios de la persona en este producto.
--     FOR sv IN SELECT id FROM app_servicio.services WHERE contact_id = NEW.contact_id AND product_id = it.product_id AND status IN ('active', 'paused') LOOP
--       PERFORM app_servicio.emit_service(sv.id, CASE WHEN it.kind = 'lesson' THEN 'program_lesson_completed' ELSE 'program_module_completed' END,
--                                         jsonb_build_object('program_item_id', it.id));
--       FOR si IN SELECT id FROM app_servicio.service_items
--                  WHERE service_id = sv.id AND status = 'pending' AND kind = 'program_item' AND ref ->> 'program_item_id' = it.id::text LOOP
--         PERFORM app_servicio.svc_complete_item(si.id);
--       END LOOP;
--       IF it.kind = 'module' THEN PERFORM app_servicio.svc_apply_access_event(sv.id, 'module_completed', it.id::text); END IF;
--     END LOOP;
--     -- El padre queda completo cuando todas sus clases y submodulos ACTIVOS y obligatorios lo estan.
--     IF it.parent_id IS NOT NULL THEN
--       SELECT id, kind INTO par FROM app_servicio.program_items WHERE id = it.parent_id;
--       SELECT count(*) FILTER (WHERE c.required), count(*) FILTER (WHERE c.required AND pp.completed_at IS NOT NULL)
--         INTO v_total, v_done
--         FROM app_servicio.program_items c
--         LEFT JOIN app_servicio_portal.program_progress pp ON pp.program_item_id = c.id AND pp.contact_id = NEW.contact_id
--        WHERE c.parent_id = par.id AND c.status = 'active';
--       IF v_total > 0 AND v_done = v_total THEN
--         INSERT INTO app_servicio_portal.program_progress (workspace_id, contact_id, program_item_id, completed_at)
--         VALUES (NEW.workspace_id, NEW.contact_id, par.id, now())
--         ON CONFLICT (contact_id, program_item_id) DO UPDATE SET completed_at = COALESCE(app_servicio_portal.program_progress.completed_at, now()), updated_at = now();
--       END IF;
--     END IF;
--   EXCEPTION WHEN OTHERS THEN
--     RAISE WARNING 'program_progress_hook: %', SQLERRM;
--     BEGIN
--       INSERT INTO public.audit_log (workspace_id, entity_type, entity_id, action, changes, actor_type, actor_label)
--       VALUES (NEW.workspace_id, 'contact', NEW.contact_id, 'svc.hook_failed', jsonb_build_object('hook', 'program_progress', 'error', left(SQLSTATE || ' ' || SQLERRM, 300)), 'system', 'servicios');
--     EXCEPTION WHEN OTHERS THEN RAISE WARNING 'program_progress_hook (audit): %', SQLERRM;
--     END;
--   END;
--   RETURN NULL;
-- END;
-- $function$;
--
-- CREATE OR REPLACE FUNCTION app_servicio.journey_item_ref_problems(p_item jsonb, p_nm text, p_ws uuid, p_product uuid)
--  RETURNS text[]
--  LANGUAGE plpgsql
--  STABLE SECURITY DEFINER
--  SET search_path TO ''
-- AS $function$
-- DECLARE
--   v text[] := ARRAY[]::text[];
--   v_kind text := p_item ->> 'kind';
--   v_ref jsonb := CASE WHEN jsonb_typeof(p_item -> 'ref') = 'object' THEN p_item -> 'ref' ELSE '{}'::jsonb END;
--   v_co text := v_ref ->> 'complete_on';
--   v_form jsonb;
--   v_want text;
--   v_grading boolean;
--   v_ok boolean;
--   v_link_kind boolean := v_kind = ANY (ARRAY['team_task','student_task','checkbox']);
--   v_btn jsonb;
--   v_label jsonb;
--   v_url jsonb;
--   v_url_ok boolean := false;
--   v_url_bad boolean := false;
--   v_lock jsonb;
--   v_ev jsonb;
--   v_tpls jsonb;
-- BEGIN
--   IF v_kind = ANY (ARRAY['form','survey','contract','activity','quiz']) THEN
--     IF NOT app_servicio.j_uuid(v_ref -> 'form_id') THEN
--       v := v || format('«%s»: elegí el formulario', p_nm);
--     ELSE
--       IF v_ref ? 'complete_on' AND NOT COALESCE(v_co = ANY (CASE v_kind
--           WHEN 'form' THEN ARRAY['submitted','reviewed'] WHEN 'survey' THEN ARRAY['submitted','reviewed']
--           WHEN 'contract' THEN ARRAY['submitted'] WHEN 'activity' THEN ARRAY['submitted','reviewed','passed']
--           ELSE ARRAY['passed','finished'] END), false) THEN
--         v := v || format('«%s»: elegí cuándo se completa', p_nm);
--       END IF;
--       IF p_ws IS NOT NULL THEN
--         SELECT to_jsonb(f) INTO v_form FROM public.forms f WHERE f.id = (v_ref ->> 'form_id')::uuid AND f.workspace_id = p_ws;
--         IF v_form IS NULL THEN
--           v := v || format('«%s»: el formulario no existe', p_nm);
--         ELSE
--           v_want := CASE v_kind WHEN 'form' THEN 'custom' ELSE v_kind END;
--           IF v_form ->> 'type' IS DISTINCT FROM v_want THEN v := v || format('«%s»: el formulario no es del tipo del paso', p_nm); END IF;
--           IF v_kind IN ('quiz','activity') AND p_product IS NOT NULL AND (v_form ->> 'product_id') IS DISTINCT FROM p_product::text THEN
--             v := v || CASE v_kind WHEN 'quiz' THEN 'la evaluación tiene que ser de este programa' ELSE 'la actividad tiene que ser de este programa' END;
--           END IF;
--           IF v_kind = 'activity' AND v_co = 'passed' THEN
--             SELECT COALESCE((fv.definition #>> '{grading,enabled}')::boolean, false) INTO v_grading
--               FROM public.form_versions fv WHERE fv.id = (v_form ->> 'current_version_id')::uuid;
--             IF NOT COALESCE(v_grading, false) THEN v := v || format('«%s»: «al aprobar» necesita una actividad con calificación', p_nm); END IF;
--           END IF;
--         END IF;
--       END IF;
--     END IF;
--   ELSIF v_kind = 'booking' THEN
--     IF NOT app_servicio.j_uuid(v_ref -> 'event_type_id') THEN
--       v := v || format('«%s»: elegí el tipo de reunión', p_nm);
--     ELSIF p_ws IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.event_types e WHERE e.id = (v_ref ->> 'event_type_id')::uuid AND e.workspace_id = p_ws) THEN
--       v := v || format('«%s»: el tipo de reunión no existe', p_nm);
--     END IF;
--     IF v_ref ? 'complete_on' AND NOT COALESCE(v_co = ANY (ARRAY['booked','attended','recorded']), false) THEN v := v || format('«%s»: elegí cuándo se completa', p_nm); END IF;
--     -- 00524: cómo se agenda una Reunión que se repite (gemela de refProblems, journey-template.cases.json).
--     IF v_ref ? 'schedule' AND jsonb_typeof(v_ref -> 'schedule') <> 'null' THEN
--       IF NOT COALESCE(v_ref ->> 'schedule' = ANY (ARRAY['team','series']), false) THEN
--         v := v || format('«%s»: elegí cómo se agenda', p_nm);
--       ELSIF v_ref ->> 'schedule' = 'series' AND (p_item -> 'recurrence' IS NULL OR jsonb_typeof(p_item -> 'recurrence') = 'null') THEN
--         v := v || format('«%s»: una serie de reuniones necesita que el paso se repita', p_nm);
--       END IF;
--     END IF;
--   ELSIF v_kind IN ('program_item','open_module') THEN
--     IF NOT app_servicio.j_uuid(v_ref -> 'program_item_id') THEN
--       v := v || format('«%s»: elegí el módulo o la clase', p_nm);
--     ELSIF p_product IS NOT NULL THEN
--       v_ok := false;
--       IF to_regclass('app_servicio.program_items') IS NOT NULL THEN
--         EXECUTE 'SELECT EXISTS (SELECT 1 FROM app_servicio.program_items WHERE id = $1 AND product_id = $2)'
--           INTO v_ok USING (v_ref ->> 'program_item_id')::uuid, p_product;
--       END IF;
--       IF NOT v_ok THEN v := v || format('«%s»: el módulo o la clase no es de este programa', p_nm); END IF;
--     END IF;
--   ELSIF v_kind = 'certificate' THEN
--     IF v_ref ? 'templates' THEN
--       v_tpls := v_ref -> 'templates';
--       IF NOT (CASE WHEN jsonb_typeof(v_tpls) = 'array' AND jsonb_array_length(v_tpls) BETWEEN 2 AND 5 THEN NOT EXISTS (
--             SELECT 1 FROM jsonb_array_elements(v_tpls) WITH ORDINALITY AS t(c, o)
--              WHERE (CASE WHEN jsonb_typeof(c) = 'object' AND app_servicio.j_uuid(c -> 'template_id') THEN
--                           CASE WHEN o = jsonb_array_length(v_tpls)
--                                THEN c -> 'else' = 'true'::jsonb AND (SELECT count(*) FROM jsonb_object_keys(c)) = 2
--                                ELSE c ->> 'if' = 'on_time' AND jsonb_typeof(c -> 'item_key') = 'string'
--                                     AND (c ->> 'item_key') ~ '^it_[a-z0-9]{6}$' AND (SELECT count(*) FROM jsonb_object_keys(c)) = 3 END
--                         ELSE false END) IS NOT TRUE) ELSE false END) THEN
--         v := v || format('«%s»: las plantillas del certificado no son válidas', p_nm);
--       ELSIF p_ws IS NOT NULL AND EXISTS (SELECT 1 FROM jsonb_array_elements(v_tpls) c WHERE NOT EXISTS (
--               SELECT 1 FROM public.design_templates t WHERE t.id = (c ->> 'template_id')::uuid AND t.workspace_id = p_ws AND t.doc_type = 'certificado')) THEN
--         v := v || format('«%s»: la plantilla no es de un certificado de este negocio', p_nm);
--       END IF;
--     ELSIF NOT app_servicio.j_uuid(v_ref -> 'template_id') THEN
--       v := v || 'Elegí la plantilla del certificado'::text;
--     ELSIF p_ws IS NOT NULL AND NOT EXISTS (
--       SELECT 1 FROM public.design_templates t WHERE t.id = (v_ref ->> 'template_id')::uuid AND t.workspace_id = p_ws AND t.doc_type = 'certificado'
--     ) THEN
--       v := v || format('«%s»: la plantilla no es de un certificado de este negocio', p_nm);
--     END IF;
--   ELSIF v_kind = 'open_section' THEN
--     IF NOT COALESCE(v_ref ->> 'section' = ANY (ARRAY['program','calendar','challenge','certificate','assistant','community','affiliates']), false) THEN
--       v := v || format('«%s»: elegí la sección', p_nm);
--     END IF;
--   END IF;
--   IF v_ref ? 'button' THEN
--     v_btn := v_ref -> 'button';
--     IF jsonb_typeof(v_btn) IS DISTINCT FROM 'object' THEN
--       v := v || format('«%s»: el botón no es válido', p_nm);
--     ELSE
--       v_label := v_btn -> 'label';
--       IF v_label IS NOT NULL AND jsonb_typeof(v_label) <> 'null' AND v_label <> '""'::jsonb THEN
--         IF jsonb_typeof(v_label) <> 'string' OR char_length(v_label #>> '{}') > 40 OR (v_label #>> '{}') ~ '[\r\n]' THEN
--           v := v || format('«%s»: el texto del botón tiene hasta 40 caracteres, en una línea', p_nm);
--         END IF;
--       END IF;
--       v_url := v_btn -> 'url';
--       IF v_url IS NOT NULL AND jsonb_typeof(v_url) <> 'null' AND v_url <> '""'::jsonb THEN
--         IF NOT v_link_kind THEN
--           v := v || format('«%s»: este paso ya lleva a su destino', p_nm);
--         ELSIF jsonb_typeof(v_url) <> 'string' OR (v_url #>> '{}') !~ '^https://\S+$' OR char_length(v_url #>> '{}') > 2000 THEN
--           v := v || format('«%s»: el link del botón tiene que empezar con https:// y no llevar espacios', p_nm);
--           v_url_bad := true;
--         ELSE
--           v_url_ok := true;
--         END IF;
--       END IF;
--     END IF;
--   END IF;
--   IF p_item -> 'portal_button' = 'true'::jsonb THEN
--     IF p_item -> 'visible_to_client' = 'false'::jsonb THEN
--       v := v || format('«%s»: para mostrar el botón, el cliente tiene que ver el paso', p_nm);
--     ELSIF v_link_kind AND NOT v_url_ok AND NOT v_url_bad THEN
--       v := v || format('«%s»: pegá el link del botón', p_nm);
--     END IF;
--   END IF;
--   IF v_ref ? 'show_response' THEN
--     IF jsonb_typeof(v_ref -> 'show_response') <> 'boolean' THEN
--       v := v || format('«%s»: «El cliente puede ver su respuesta» no es válido', p_nm);
--     ELSIF NOT (v_kind = ANY (ARRAY['form','survey','activity','quiz','contract'])) THEN
--       v := v || format('«%s»: «El cliente puede ver su respuesta» es solo para pasos con formulario', p_nm);
--     END IF;
--   END IF;
--   IF v_co = 'recorded' AND v_kind <> 'booking' THEN
--     v := v || format('«%s»: «cuando hay grabación» es solo para pasos Reunión', p_nm);
--   END IF;
--   IF v_ref ? 'lock' THEN
--     v_lock := v_ref -> 'lock';
--     IF NOT (
--          (jsonb_typeof(v_lock) = 'object' AND jsonb_typeof(v_lock -> 'after_item_key') = 'string'
--           AND (v_lock ->> 'after_item_key') ~ '^it_[a-z0-9]{6}$' AND (SELECT count(*) FROM jsonb_object_keys(v_lock)) = 1)
--       OR (jsonb_typeof(v_lock) = 'object' AND COALESCE(v_lock ->> 'from' = ANY (ARRAY['service_created','service_start','phase_start']), false)
--           AND app_servicio.j_int(v_lock -> 'days') AND app_servicio.j_num(v_lock -> 'days') BETWEEN 0 AND 365
--           AND (SELECT count(*) FROM jsonb_object_keys(v_lock)) = 2)
--     ) THEN
--       v := v || format('«%s»: el bloqueo no es válido', p_nm);
--     END IF;
--   END IF;
--   IF v_ref ? 'evidence' THEN
--     v_ev := v_ref -> 'evidence';
--     IF NOT (v_kind = ANY (ARRAY['team_task','student_task','checkbox'])) THEN
--       v := v || format('«%s»: la evidencia es solo para tareas y casillas', p_nm);
--     ELSIF jsonb_typeof(v_ev) IS DISTINCT FROM 'object' OR v_ev -> 'required' IS DISTINCT FROM 'true'::jsonb
--        OR jsonb_typeof(v_ev -> 'kinds') IS DISTINCT FROM 'array' OR jsonb_array_length(v_ev -> 'kinds') = 0
--        OR EXISTS (SELECT 1 FROM jsonb_array_elements(v_ev -> 'kinds') k WHERE NOT COALESCE(k #>> '{}' = ANY (ARRAY['file','link','note']), false) OR jsonb_typeof(k) <> 'string')
--        OR (SELECT count(DISTINCT k #>> '{}') FROM jsonb_array_elements(v_ev -> 'kinds') k) <> jsonb_array_length(v_ev -> 'kinds') THEN
--       v := v || format('«%s»: elegí qué evidencia pide', p_nm);
--     END IF;
--   END IF;
--   IF v_ref ? 'checklist' THEN
--     IF NOT (v_kind = ANY (ARRAY['team_task','student_task'])) THEN
--       v := v || format('«%s»: el checklist es solo para tareas', p_nm);
--     ELSIF jsonb_typeof(v_ref -> 'checklist') IS DISTINCT FROM 'array' OR jsonb_array_length(v_ref -> 'checklist') > 20
--        OR EXISTS (SELECT 1 FROM jsonb_array_elements(v_ref -> 'checklist') c
--                   WHERE jsonb_typeof(c) <> 'string' OR btrim(c #>> '{}') = '' OR char_length(c #>> '{}') > 200) THEN
--       v := v || format('«%s»: el checklist tiene hasta 20 puntos de hasta 200 caracteres', p_nm);
--     END IF;
--   END IF;
--   RETURN v;
-- END;
-- $function$;

CREATE OR REPLACE FUNCTION app_servicio.program_progress_hook()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  it record;
  par record;
  sv record;
  si record;
  v_total integer;
  v_done integer;
BEGIN
  BEGIN
    IF NOT app_servicio.module_on(NEW.workspace_id) THEN RETURN NULL; END IF;
    IF NEW.completed_at IS NULL OR (TG_OP = 'UPDATE' AND OLD.completed_at IS NOT NULL) THEN RETURN NULL; END IF;
    PERFORM app_servicio.as_system();
    SELECT id, kind, parent_id, product_id, status INTO it FROM app_servicio.program_items WHERE id = NEW.program_item_id;
    IF it.id IS NULL THEN RETURN NULL; END IF;
    -- Avisos y pasos del camino de los servicios de la persona en este producto.
    FOR sv IN SELECT id FROM app_servicio.services WHERE contact_id = NEW.contact_id AND product_id = it.product_id AND status IN ('active', 'paused') LOOP
      PERFORM app_servicio.emit_service(sv.id, CASE WHEN it.kind = 'lesson' THEN 'program_lesson_completed' ELSE 'program_module_completed' END,
                                        jsonb_build_object('program_item_id', it.id));
      FOR si IN SELECT id FROM app_servicio.service_items
                 WHERE service_id = sv.id AND status = 'pending' AND kind = 'program_item' AND ref ->> 'program_item_id' = it.id::text LOOP
        PERFORM app_servicio.svc_complete_item(si.id);
      END LOOP;
      IF it.kind = 'module' THEN PERFORM app_servicio.svc_apply_access_event(sv.id, 'module_completed', it.id::text); END IF;
      -- 00543: un paso «Contenido del programa» de un MODULO con `ref.lesson_types` se completa cuando estan todas las
      -- clases activas y obligatorias de esos tipos (por ejemplo, solo los videos), sin esperar al resto del modulo.
      IF it.kind = 'lesson' AND it.parent_id IS NOT NULL THEN
        FOR si IN SELECT i.id, i.ref FROM app_servicio.service_items i
                   WHERE i.service_id = sv.id AND i.status = 'pending' AND i.kind = 'program_item'
                     AND i.ref ->> 'program_item_id' = it.parent_id::text AND jsonb_typeof(i.ref -> 'lesson_types') = 'array' LOOP
          SELECT count(*), count(pp.completed_at)
            INTO v_total, v_done
            FROM app_servicio.program_items c
            LEFT JOIN app_servicio_portal.program_progress pp ON pp.program_item_id = c.id AND pp.contact_id = NEW.contact_id
           WHERE c.parent_id = it.parent_id AND c.kind = 'lesson' AND c.status = 'active' AND c.required
             AND c.lesson_type IN (SELECT jsonb_array_elements_text(si.ref -> 'lesson_types'));
          IF v_total > 0 AND v_done = v_total THEN PERFORM app_servicio.svc_complete_item(si.id); END IF;
        END LOOP;
      END IF;
    END LOOP;
    -- El padre queda completo cuando todas sus clases y submodulos ACTIVOS y obligatorios lo estan.
    IF it.parent_id IS NOT NULL THEN
      SELECT id, kind INTO par FROM app_servicio.program_items WHERE id = it.parent_id;
      SELECT count(*) FILTER (WHERE c.required), count(*) FILTER (WHERE c.required AND pp.completed_at IS NOT NULL)
        INTO v_total, v_done
        FROM app_servicio.program_items c
        LEFT JOIN app_servicio_portal.program_progress pp ON pp.program_item_id = c.id AND pp.contact_id = NEW.contact_id
       WHERE c.parent_id = par.id AND c.status = 'active';
      IF v_total > 0 AND v_done = v_total THEN
        INSERT INTO app_servicio_portal.program_progress (workspace_id, contact_id, program_item_id, completed_at)
        VALUES (NEW.workspace_id, NEW.contact_id, par.id, now())
        ON CONFLICT (contact_id, program_item_id) DO UPDATE SET completed_at = COALESCE(app_servicio_portal.program_progress.completed_at, now()), updated_at = now();
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'program_progress_hook: %', SQLERRM;
    BEGIN
      INSERT INTO public.audit_log (workspace_id, entity_type, entity_id, action, changes, actor_type, actor_label)
      VALUES (NEW.workspace_id, 'contact', NEW.contact_id, 'svc.hook_failed', jsonb_build_object('hook', 'program_progress', 'error', left(SQLSTATE || ' ' || SQLERRM, 300)), 'system', 'servicios');
    EXCEPTION WHEN OTHERS THEN RAISE WARNING 'program_progress_hook (audit): %', SQLERRM;
    END;
  END;
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION app_servicio.program_progress_hook() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION app_servicio.journey_item_ref_problems(p_item jsonb, p_nm text, p_ws uuid, p_product uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v text[] := ARRAY[]::text[];
  v_kind text := p_item ->> 'kind';
  v_ref jsonb := CASE WHEN jsonb_typeof(p_item -> 'ref') = 'object' THEN p_item -> 'ref' ELSE '{}'::jsonb END;
  v_co text := v_ref ->> 'complete_on';
  v_form jsonb;
  v_want text;
  v_grading boolean;
  v_ok boolean;
  v_link_kind boolean := v_kind = ANY (ARRAY['team_task','student_task','checkbox']);
  v_btn jsonb;
  v_label jsonb;
  v_url jsonb;
  v_url_ok boolean := false;
  v_url_bad boolean := false;
  v_lock jsonb;
  v_ev jsonb;
  v_tpls jsonb;
BEGIN
  IF v_kind = ANY (ARRAY['form','survey','contract','activity','quiz']) THEN
    IF NOT app_servicio.j_uuid(v_ref -> 'form_id') THEN
      v := v || format('«%s»: elegí el formulario', p_nm);
    ELSE
      IF v_ref ? 'complete_on' AND NOT COALESCE(v_co = ANY (CASE v_kind
          WHEN 'form' THEN ARRAY['submitted','reviewed'] WHEN 'survey' THEN ARRAY['submitted','reviewed']
          WHEN 'contract' THEN ARRAY['submitted'] WHEN 'activity' THEN ARRAY['submitted','reviewed','passed']
          ELSE ARRAY['passed','finished'] END), false) THEN
        v := v || format('«%s»: elegí cuándo se completa', p_nm);
      END IF;
      IF p_ws IS NOT NULL THEN
        SELECT to_jsonb(f) INTO v_form FROM public.forms f WHERE f.id = (v_ref ->> 'form_id')::uuid AND f.workspace_id = p_ws;
        IF v_form IS NULL THEN
          v := v || format('«%s»: el formulario no existe', p_nm);
        ELSE
          v_want := CASE v_kind WHEN 'form' THEN 'custom' ELSE v_kind END;
          IF v_form ->> 'type' IS DISTINCT FROM v_want THEN v := v || format('«%s»: el formulario no es del tipo del paso', p_nm); END IF;
          IF v_kind IN ('quiz','activity') AND p_product IS NOT NULL AND (v_form ->> 'product_id') IS DISTINCT FROM p_product::text THEN
            v := v || CASE v_kind WHEN 'quiz' THEN 'la evaluación tiene que ser de este programa' ELSE 'la actividad tiene que ser de este programa' END;
          END IF;
          IF v_kind = 'activity' AND v_co = 'passed' THEN
            SELECT COALESCE((fv.definition #>> '{grading,enabled}')::boolean, false) INTO v_grading
              FROM public.form_versions fv WHERE fv.id = (v_form ->> 'current_version_id')::uuid;
            IF NOT COALESCE(v_grading, false) THEN v := v || format('«%s»: «al aprobar» necesita una actividad con calificación', p_nm); END IF;
          END IF;
        END IF;
      END IF;
    END IF;
  ELSIF v_kind = 'booking' THEN
    IF NOT app_servicio.j_uuid(v_ref -> 'event_type_id') THEN
      v := v || format('«%s»: elegí el tipo de reunión', p_nm);
    ELSIF p_ws IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.event_types e WHERE e.id = (v_ref ->> 'event_type_id')::uuid AND e.workspace_id = p_ws) THEN
      v := v || format('«%s»: el tipo de reunión no existe', p_nm);
    END IF;
    IF v_ref ? 'complete_on' AND NOT COALESCE(v_co = ANY (ARRAY['booked','attended','recorded']), false) THEN v := v || format('«%s»: elegí cuándo se completa', p_nm); END IF;
    -- 00524: cómo se agenda una Reunión que se repite (gemela de refProblems, journey-template.cases.json).
    IF v_ref ? 'schedule' AND jsonb_typeof(v_ref -> 'schedule') <> 'null' THEN
      IF NOT COALESCE(v_ref ->> 'schedule' = ANY (ARRAY['team','series']), false) THEN
        v := v || format('«%s»: elegí cómo se agenda', p_nm);
      ELSIF v_ref ->> 'schedule' = 'series' AND (p_item -> 'recurrence' IS NULL OR jsonb_typeof(p_item -> 'recurrence') = 'null') THEN
        v := v || format('«%s»: una serie de reuniones necesita que el paso se repita', p_nm);
      END IF;
    END IF;
  ELSIF v_kind IN ('program_item','open_module') THEN
    IF NOT app_servicio.j_uuid(v_ref -> 'program_item_id') THEN
      v := v || format('«%s»: elegí el módulo o la clase', p_nm);
    ELSIF p_product IS NOT NULL THEN
      v_ok := false;
      IF to_regclass('app_servicio.program_items') IS NOT NULL THEN
        EXECUTE 'SELECT EXISTS (SELECT 1 FROM app_servicio.program_items WHERE id = $1 AND product_id = $2)'
          INTO v_ok USING (v_ref ->> 'program_item_id')::uuid, p_product;
      END IF;
      IF NOT v_ok THEN v := v || format('«%s»: el módulo o la clase no es de este programa', p_nm); END IF;
    END IF;
    -- 00543: `ref.lesson_types` (gemela de refProblems, journey-template.cases.json).
    IF v_ref ? 'lesson_types' THEN
      IF v_kind <> 'program_item' THEN
        v := v || format('«%s»: «qué clases cuentan» es solo para pasos Módulo o clase', p_nm);
      ELSIF jsonb_typeof(v_ref -> 'lesson_types') IS DISTINCT FROM 'array' OR jsonb_array_length(v_ref -> 'lesson_types') = 0
         OR EXISTS (SELECT 1 FROM jsonb_array_elements(v_ref -> 'lesson_types') k
                     WHERE jsonb_typeof(k) <> 'string' OR NOT COALESCE(k #>> '{}' = ANY (ARRAY['video','html','document','quiz','activity']), false))
         OR (SELECT count(DISTINCT k #>> '{}') FROM jsonb_array_elements(v_ref -> 'lesson_types') k) <> jsonb_array_length(v_ref -> 'lesson_types') THEN
        v := v || format('«%s»: elegí qué clases cuentan', p_nm);
      ELSIF p_product IS NOT NULL AND app_servicio.j_uuid(v_ref -> 'program_item_id') AND to_regclass('app_servicio.program_items') IS NOT NULL THEN
        v_ok := false;
        EXECUTE 'SELECT EXISTS (SELECT 1 FROM app_servicio.program_items WHERE id = $1 AND product_id = $2 AND kind = ''module'')'
          INTO v_ok USING (v_ref ->> 'program_item_id')::uuid, p_product;
        IF NOT v_ok THEN v := v || format('«%s»: «qué clases cuentan» es solo para un módulo', p_nm); END IF;
      END IF;
    END IF;
  ELSIF v_kind = 'certificate' THEN
    IF v_ref ? 'templates' THEN
      v_tpls := v_ref -> 'templates';
      IF NOT (CASE WHEN jsonb_typeof(v_tpls) = 'array' AND jsonb_array_length(v_tpls) BETWEEN 2 AND 5 THEN NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements(v_tpls) WITH ORDINALITY AS t(c, o)
             WHERE (CASE WHEN jsonb_typeof(c) = 'object' AND app_servicio.j_uuid(c -> 'template_id') THEN
                          CASE WHEN o = jsonb_array_length(v_tpls)
                               THEN c -> 'else' = 'true'::jsonb AND (SELECT count(*) FROM jsonb_object_keys(c)) = 2
                               ELSE c ->> 'if' = 'on_time' AND jsonb_typeof(c -> 'item_key') = 'string'
                                    AND (c ->> 'item_key') ~ '^it_[a-z0-9]{6}$' AND (SELECT count(*) FROM jsonb_object_keys(c)) = 3 END
                        ELSE false END) IS NOT TRUE) ELSE false END) THEN
        v := v || format('«%s»: las plantillas del certificado no son válidas', p_nm);
      ELSIF p_ws IS NOT NULL AND EXISTS (SELECT 1 FROM jsonb_array_elements(v_tpls) c WHERE NOT EXISTS (
              SELECT 1 FROM public.design_templates t WHERE t.id = (c ->> 'template_id')::uuid AND t.workspace_id = p_ws AND t.doc_type = 'certificado')) THEN
        v := v || format('«%s»: la plantilla no es de un certificado de este negocio', p_nm);
      END IF;
    ELSIF NOT app_servicio.j_uuid(v_ref -> 'template_id') THEN
      v := v || 'Elegí la plantilla del certificado'::text;
    ELSIF p_ws IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.design_templates t WHERE t.id = (v_ref ->> 'template_id')::uuid AND t.workspace_id = p_ws AND t.doc_type = 'certificado'
    ) THEN
      v := v || format('«%s»: la plantilla no es de un certificado de este negocio', p_nm);
    END IF;
  ELSIF v_kind = 'open_section' THEN
    IF NOT COALESCE(v_ref ->> 'section' = ANY (ARRAY['program','calendar','challenge','certificate','assistant','community','affiliates']), false) THEN
      v := v || format('«%s»: elegí la sección', p_nm);
    END IF;
  END IF;
  IF v_ref ? 'button' THEN
    v_btn := v_ref -> 'button';
    IF jsonb_typeof(v_btn) IS DISTINCT FROM 'object' THEN
      v := v || format('«%s»: el botón no es válido', p_nm);
    ELSE
      v_label := v_btn -> 'label';
      IF v_label IS NOT NULL AND jsonb_typeof(v_label) <> 'null' AND v_label <> '""'::jsonb THEN
        IF jsonb_typeof(v_label) <> 'string' OR char_length(v_label #>> '{}') > 40 OR (v_label #>> '{}') ~ '[\r\n]' THEN
          v := v || format('«%s»: el texto del botón tiene hasta 40 caracteres, en una línea', p_nm);
        END IF;
      END IF;
      v_url := v_btn -> 'url';
      IF v_url IS NOT NULL AND jsonb_typeof(v_url) <> 'null' AND v_url <> '""'::jsonb THEN
        IF NOT v_link_kind THEN
          v := v || format('«%s»: este paso ya lleva a su destino', p_nm);
        ELSIF jsonb_typeof(v_url) <> 'string' OR (v_url #>> '{}') !~ '^https://\S+$' OR char_length(v_url #>> '{}') > 2000 THEN
          v := v || format('«%s»: el link del botón tiene que empezar con https:// y no llevar espacios', p_nm);
          v_url_bad := true;
        ELSE
          v_url_ok := true;
        END IF;
      END IF;
    END IF;
  END IF;
  IF p_item -> 'portal_button' = 'true'::jsonb THEN
    IF p_item -> 'visible_to_client' = 'false'::jsonb THEN
      v := v || format('«%s»: para mostrar el botón, el cliente tiene que ver el paso', p_nm);
    ELSIF v_link_kind AND NOT v_url_ok AND NOT v_url_bad THEN
      v := v || format('«%s»: pegá el link del botón', p_nm);
    END IF;
  END IF;
  IF v_ref ? 'show_response' THEN
    IF jsonb_typeof(v_ref -> 'show_response') <> 'boolean' THEN
      v := v || format('«%s»: «El cliente puede ver su respuesta» no es válido', p_nm);
    ELSIF NOT (v_kind = ANY (ARRAY['form','survey','activity','quiz','contract'])) THEN
      v := v || format('«%s»: «El cliente puede ver su respuesta» es solo para pasos con formulario', p_nm);
    END IF;
  END IF;
  IF v_co = 'recorded' AND v_kind <> 'booking' THEN
    v := v || format('«%s»: «cuando hay grabación» es solo para pasos Reunión', p_nm);
  END IF;
  IF v_ref ? 'lock' THEN
    v_lock := v_ref -> 'lock';
    IF NOT (
         (jsonb_typeof(v_lock) = 'object' AND jsonb_typeof(v_lock -> 'after_item_key') = 'string'
          AND (v_lock ->> 'after_item_key') ~ '^it_[a-z0-9]{6}$' AND (SELECT count(*) FROM jsonb_object_keys(v_lock)) = 1)
      OR (jsonb_typeof(v_lock) = 'object' AND COALESCE(v_lock ->> 'from' = ANY (ARRAY['service_created','service_start','phase_start']), false)
          AND app_servicio.j_int(v_lock -> 'days') AND app_servicio.j_num(v_lock -> 'days') BETWEEN 0 AND 365
          AND (SELECT count(*) FROM jsonb_object_keys(v_lock)) = 2)
    ) THEN
      v := v || format('«%s»: el bloqueo no es válido', p_nm);
    END IF;
  END IF;
  IF v_ref ? 'evidence' THEN
    v_ev := v_ref -> 'evidence';
    IF NOT (v_kind = ANY (ARRAY['team_task','student_task','checkbox'])) THEN
      v := v || format('«%s»: la evidencia es solo para tareas y casillas', p_nm);
    ELSIF jsonb_typeof(v_ev) IS DISTINCT FROM 'object' OR v_ev -> 'required' IS DISTINCT FROM 'true'::jsonb
       OR jsonb_typeof(v_ev -> 'kinds') IS DISTINCT FROM 'array' OR jsonb_array_length(v_ev -> 'kinds') = 0
       OR EXISTS (SELECT 1 FROM jsonb_array_elements(v_ev -> 'kinds') k WHERE NOT COALESCE(k #>> '{}' = ANY (ARRAY['file','link','note']), false) OR jsonb_typeof(k) <> 'string')
       OR (SELECT count(DISTINCT k #>> '{}') FROM jsonb_array_elements(v_ev -> 'kinds') k) <> jsonb_array_length(v_ev -> 'kinds') THEN
      v := v || format('«%s»: elegí qué evidencia pide', p_nm);
    END IF;
  END IF;
  IF v_ref ? 'checklist' THEN
    IF NOT (v_kind = ANY (ARRAY['team_task','student_task'])) THEN
      v := v || format('«%s»: el checklist es solo para tareas', p_nm);
    ELSIF jsonb_typeof(v_ref -> 'checklist') IS DISTINCT FROM 'array' OR jsonb_array_length(v_ref -> 'checklist') > 20
       OR EXISTS (SELECT 1 FROM jsonb_array_elements(v_ref -> 'checklist') c
                  WHERE jsonb_typeof(c) <> 'string' OR btrim(c #>> '{}') = '' OR char_length(c #>> '{}') > 200) THEN
      v := v || format('«%s»: el checklist tiene hasta 20 puntos de hasta 200 caracteres', p_nm);
    END IF;
  END IF;
  RETURN v;
END;
$function$;

REVOKE ALL ON FUNCTION app_servicio.journey_item_ref_problems(jsonb, text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app_servicio.journey_item_ref_problems(jsonb, text, uuid, uuid) TO service_role;
