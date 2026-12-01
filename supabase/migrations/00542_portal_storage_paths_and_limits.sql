-- @plantilla-quitar(servicios)
-- ============================================================================
-- 00542_portal_storage_paths_and_limits  (Seguridad del portal, revisión del 1/12/2026, tanda 1)
-- ============================================================================
-- 1. Rutas de archivos. Tres funciones validaban la ruta que manda el estudiante solo por el principio («ws/…/») y
--    alguna miraba `..`, pero no `%2e%2e`: el cliente de Storage (fetch/WHATWG URL) normaliza esos segmentos, así que
--    una ruta armada a mano llegaba a OTRO bucket o a OTRO negocio con la llave de servicio. Ahora pasan por
--    `safe_object_path`: prefijo propio, solo [A-Za-z0-9._-] y «/», sin segmentos vacíos, «.» ni «..», hasta 300
--    caracteres, y el archivo tiene que existir en ESE bucket (`storage.objects`). Funciones:
--      · app_servicio.portal_project_file_grant, kind 'project_doc'  (bucket student-projects; antes 00397)
--      · app_servicio_portal.portal_post_create, fotos de p_media    (bucket community-media; antes 00402) — además
--        una foto sin «path» ya no pasa (antes el NULL dejaba pasar la fila)
--      · app_servicio_portal.portal_avatar_set                        (bucket portal-avatars; antes 00387)
-- 2. «Estoy acá» con palabra clave: hasta 10 intentos por persona, clase y fecha en el día (antes, sin tope: se podía
--    probar hasta acertar). Un intento errado se DEVUELVE como {ok:false, code:'PO400', message} (el portal, desde el
--    PR de esta tanda, lo muestra igual que antes). Antes: 00388.
--
-- Orden: el portal que entiende {ok:false} va ANTES (con la base vieja sigue igual). Misma firma en todas:
-- CREATE OR REPLACE conserva los permisos. `safe_object_path` no se le concede a portal_app (solo la usan estas).
-- Antes de reemplazar, se comprueba que la definición en la base sea la que se copió (si alguien la cambió, aborta).
--
-- Volver atrás: volver a correr las definiciones de los archivos 00397 (portal_project_file_grant), 00402
-- (portal_post_create), 00387 (portal_avatar_set) y 00388 (portal_attendance_mark), y
-- DROP FUNCTION app_servicio_portal.safe_object_path(text, text, text).
-- ============================================================================

DO $guard$
BEGIN
  IF strpos(pg_get_functiondef('app_servicio.portal_project_file_grant(text,text,uuid,text)'::regprocedure), 'strpos(p_ref, ''..'') > 0') = 0
     AND strpos(pg_get_functiondef('app_servicio.portal_project_file_grant(text,text,uuid,text)'::regprocedure), 'safe_object_path') = 0 THEN
    RAISE EXCEPTION '00542: portal_project_file_grant no es la de la 00397; revisar antes de aplicar';
  END IF;
  IF strpos(pg_get_functiondef('app_servicio_portal.portal_post_create(text,uuid,text,text,uuid,uuid,jsonb)'::regprocedure), 'community_can_post_check_in') = 0 THEN
    RAISE EXCEPTION '00542: portal_post_create no es la de la 00402; revisar antes de aplicar';
  END IF;
  IF strpos(pg_get_functiondef('app_servicio_portal.portal_attendance_mark(text,uuid,date,text)'::regprocedure), 'live_attendance') = 0 THEN
    RAISE EXCEPTION '00542: portal_attendance_mark no es la de la 00388; revisar antes de aplicar';
  END IF;
END
$guard$;

-- ─── 1. La regla de una ruta de archivo segura ──────────────────────────────
CREATE OR REPLACE FUNCTION app_servicio_portal.safe_object_path(p_bucket text, p_path text, p_prefix text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p_path IS NOT NULL AND p_prefix IS NOT NULL AND p_prefix <> ''
     AND char_length(p_path) <= 300
     AND starts_with(p_path, p_prefix)
     AND p_path ~ '^[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)*$'
     AND NOT EXISTS (SELECT 1 FROM unnest(string_to_array(p_path, '/')) seg WHERE seg IN ('', '.', '..'))
     AND EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = p_bucket AND o.name = p_path);
$$;
REVOKE ALL ON FUNCTION app_servicio_portal.safe_object_path(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app_servicio_portal.safe_object_path(text, text, text) TO service_role;

-- ─── 2. Las tres funciones, con la regla ────────────────────────────────────
CREATE OR REPLACE FUNCTION app_servicio.portal_project_file_grant(p_session text, p_kind text, p_item_id uuid, p_ref text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  sess jsonb := app_servicio_portal.session_resolve(p_session);
  pj app_servicio_proyectos.student_projects;
  r app_servicio_proyectos.student_revenue_entries;
  v_ext text;
  v_part text;
  v_pf jsonb;
BEGIN
  IF p_kind IN ('project_doc_upload', 'project_doc') THEN
    pj := app_servicio_portal.own_project(sess, p_item_id);
    v_pf := app_servicio_portal.proj_access(sess, pj.product_id, 'projects', p_kind = 'project_doc_upload');
    IF p_kind = 'project_doc' THEN
      IF NOT app_servicio_portal.safe_object_path('student-projects', p_ref, pj.workspace_id::text || '/' || pj.id::text || '/') THEN
        PERFORM app_servicio_portal.err('PO404', 'No encontramos ese documento');
      END IF;
      RETURN jsonb_build_object('bucket', 'student-projects', 'path', p_ref, 'upload', false);
    END IF;
    v_part := split_part(COALESCE(p_ref, ''), '/', 1);
    v_ext := lower(regexp_replace(COALESCE(p_ref, ''), '^.*/', ''));
    IF v_part !~ '^[a-z0-9_]{1,40}$' OR v_ext NOT IN ('md', 'txt', 'pdf', 'docx', 'vtt', 'srt') THEN PERFORM app_servicio_portal.err('PO400', 'Ese tipo de archivo no se puede subir'); END IF;
    RETURN jsonb_build_object('bucket', 'student-projects', 'upload', true,
      'path', pj.workspace_id::text || '/' || pj.id::text || '/' || v_part || '/' || gen_random_uuid()::text || '.' || v_ext);
  ELSIF p_kind = 'revenue_receipt_upload' THEN
    v_ext := lower(COALESCE(p_ref, ''));
    IF v_ext NOT IN ('jpg', 'jpeg', 'png', 'webp', 'pdf') THEN PERFORM app_servicio_portal.err('PO400', 'El comprobante puede ser JPG, PNG, WebP o PDF'); END IF;
    IF sess ->> 'kind' <> 'student' THEN PERFORM app_servicio_portal.err('PO403', 'En la vista previa no se puede subir nada'); END IF;
    RETURN jsonb_build_object('bucket', 'student-revenue', 'upload', true,
      'path', (sess ->> 'workspace_id') || '/' || (sess ->> 'contact_id') || '/' || gen_random_uuid()::text || '.' || v_ext);
  ELSIF p_kind = 'revenue_receipt' THEN
    SELECT * INTO r FROM app_servicio_proyectos.student_revenue_entries
     WHERE id = p_item_id AND contact_id = (sess ->> 'contact_id')::uuid AND workspace_id = (sess ->> 'workspace_id')::uuid AND deleted_at IS NULL AND receipt_path IS NOT NULL;
    IF r.id IS NULL THEN PERFORM app_servicio_portal.err('PO404', 'No encontramos ese comprobante'); END IF;
    RETURN jsonb_build_object('bucket', 'student-revenue', 'path', r.receipt_path, 'upload', false);
  END IF;
  PERFORM app_servicio_portal.err('PO400', 'Pedido no válido');
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION app_servicio_portal.portal_post_create(p_session text, p_product_id uuid, p_space text, p_body text, p_parent_id uuid DEFAULT NULL::uuid, p_program_item_id uuid DEFAULT NULL::uuid, p_media jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  sess jsonb := app_servicio_portal.session_resolve(p_session);
  pf jsonb;
  par app_servicio_portal.community_posts;
  v_space text := COALESCE(NULLIF(p_space, ''), 'general');
  v_item uuid := p_program_item_id;
  v_check jsonb;
  v_comm text;
  v_id uuid;
BEGIN
  PERFORM app_servicio_portal.require_write(sess);
  IF p_parent_id IS NOT NULL THEN
    SELECT * INTO par FROM app_servicio_portal.community_posts WHERE id = p_parent_id AND product_id = p_product_id AND deleted_at IS NULL AND hidden_at IS NULL;
    IF par.id IS NULL THEN PERFORM app_servicio_portal.err('PO404', 'Esa publicación ya no está'); END IF;
    IF par.parent_id IS NOT NULL THEN PERFORM app_servicio_portal.err('PO400', 'Se responde a la publicación, no a una respuesta'); END IF;
    v_space := par.space_key; v_item := par.program_item_id;
  END IF;
  pf := app_servicio_portal.require_section(sess, p_product_id, CASE WHEN v_space = 'clases' THEN 'program' ELSE 'community' END);
  IF par.id IS NOT NULL THEN
    IF NOT (par.community_key = ANY (app_servicio.contact_communities((pf ->> 'contact_id')::uuid, p_product_id))) THEN
      PERFORM app_servicio_portal.err('PO404', 'Esa publicación ya no está');
    END IF;
    v_comm := par.community_key;
  ELSE
    v_comm := app_servicio.contact_current_community((pf ->> 'contact_id')::uuid, p_product_id);
  END IF;
  IF btrim(COALESCE(p_body, '')) = '' OR char_length(p_body) > 10000 THEN PERFORM app_servicio_portal.err('PO400', 'Escribí algo (hasta 10.000 caracteres)'); END IF;
  IF p_media IS NOT NULL AND (jsonb_typeof(p_media) <> 'array' OR jsonb_array_length(p_media) > 10
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_media) m WHERE jsonb_typeof(m) <> 'object'
                OR NOT app_servicio_portal.safe_object_path('community-media', m ->> 'path', (pf ->> 'workspace_id') || '/' || p_product_id::text || '/' || (pf ->> 'contact_id') || '/'))) THEN
    PERFORM app_servicio_portal.err('PO400', 'Las fotos no son válidas');
  END IF;
  v_check := app_servicio.community_can_post_check_in((pf ->> 'contact_id')::uuid, p_product_id, v_comm, v_space, v_item);
  IF NOT COALESCE((v_check ->> 'ok')::boolean, false) THEN PERFORM app_servicio_portal.err('PO403', COALESCE(v_check ->> 'reason', 'No podés publicar acá')); END IF;
  INSERT INTO app_servicio_portal.community_posts (workspace_id, product_id, community_key, space_key, parent_id, program_item_id, author_contact_id, body, media)
  VALUES ((pf ->> 'workspace_id')::uuid, p_product_id, v_comm, v_space, p_parent_id, v_item, (pf ->> 'contact_id')::uuid, btrim(p_body), COALESCE(p_media, '[]'::jsonb))
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$function$;

CREATE OR REPLACE FUNCTION app_servicio_portal.portal_avatar_set(p_session text, p_path text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  sess jsonb := app_servicio_portal.session_resolve(p_session);
BEGIN
  PERFORM app_servicio_portal.require_write(sess);
  IF NOT app_servicio_portal.safe_object_path('portal-avatars', p_path, (sess ->> 'workspace_id') || '/' || (sess ->> 'account_id') || '/') THEN
    PERFORM app_servicio_portal.err('PO400', 'La foto no es válida');
  END IF;
  UPDATE app_servicio_portal.portal_accounts SET avatar_path = p_path, updated_at = now() WHERE id = (sess ->> 'account_id')::uuid;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ─── 3. «Estoy acá»: tope de intentos de la palabra clave ──────────────────
CREATE OR REPLACE FUNCTION app_servicio_portal.portal_attendance_mark(p_session text, p_session_id uuid, p_date date, p_keyword text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  sess jsonb := app_servicio_portal.session_resolve(p_session);
  x jsonb := app_servicio_portal.live_for(sess, p_session_id, p_date);
BEGIN
  PERFORM app_servicio_portal.require_write(sess);
  IF NOT (x ->> 'in_window')::boolean THEN PERFORM app_servicio_portal.err('PO409', '«Estoy acá» se marca durante la clase'); END IF;
  IF NULLIF(x ->> 'keyword', '') IS NOT NULL THEN
    -- Cada intento cuenta (por persona, clase y fecha, en el día); con más de 10 se corta. Un intento errado DEVUELVE
    -- el error en vez de lanzarlo: si se lanzara, la transacción se desharía con el conteo adentro.
    IF public.bump_rate_limit('portal-att-kw:' || (x ->> 'contact_id') || ':' || p_session_id::text || ':' || p_date::text,
                              date_trunc('day', now())) > 10 THEN
      PERFORM app_servicio_portal.err('PO429', 'Probaste muchas veces. Pedile la palabra clave a tu equipo');
    END IF;
    IF lower(btrim(COALESCE(p_keyword, ''))) <> lower(btrim(x ->> 'keyword')) THEN
      RETURN jsonb_build_object('ok', false, 'code', 'PO400', 'message', 'La palabra clave no es esa');
    END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('portal-att:' || (x ->> 'contact_id') || ':' || p_session_id::text || ':' || p_date::text, 0));
  IF NOT EXISTS (SELECT 1 FROM app_servicio_portal.live_attendance a WHERE a.live_session_id = p_session_id AND a.occurs_on = p_date AND a.contact_id = (x ->> 'contact_id')::uuid AND a.removed_at IS NULL) THEN
    INSERT INTO app_servicio_portal.live_attendance (workspace_id, live_session_id, occurs_on, contact_id, source, marked_at)
    VALUES ((x ->> 'workspace_id')::uuid, p_session_id, p_date, (x ->> 'contact_id')::uuid, 'self', now());
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;
