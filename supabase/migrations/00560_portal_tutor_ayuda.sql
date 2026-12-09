-- @plantilla-quitar(servicios)
-- 00560 · La Ayuda del portal en el tutor (F230).
--
-- El portal publica su centro de ayuda en `/ayuda` y la lista de artículos en `/ayuda/articulos.json`. El panel la
-- copia a Conocimiento: un documento por artículo, con la etiqueta `portal-ayuda` y `source_filename = 'ayuda/<id>'`
-- (lib/portal-tutor/help-sync.ts, todos los días y con «Actualizar la ayuda»). Acá:
--
-- 1. `tutor_knowledge_ids`: el tutor de CUALQUIER programa del negocio puede usar esos artículos (son de uso del portal,
--    no del contenido de un programa). Siguen valiendo las mismas reglas: nunca internos, borrados ni excluidos
--    (`assistant.excluded_kb_ids` del programa, la casilla «Lo usa el tutor»).
-- 2. `tutor_knowledge_list`: los artículos aparecen en la tarjeta «Base de conocimiento» de cada programa, marcados
--    `help`, para poder sacarlos de un tutor.
-- 3. `portal_tutor_search`: devuelve `help_id` (el id del artículo) cuando el trozo es de la Ayuda.
-- 4. `portal_tutor_finish`: además de las citas de clases, guarda las de la Ayuda: {help_id, title}. Hasta 6 en total,
--    en el orden en que llegan. `portal_tutor_thread` y `tutor_conversations` devuelven las citas tal cual: no cambian.
--
-- Idempotente. Para volver atrás: reaplicar las definiciones de 00352 (tutor_knowledge_ids, tutor_knowledge_list) y
-- 00394 (portal_tutor_search, portal_tutor_finish), y borrar los documentos con la etiqueta `portal-ayuda`.

-- ─── 1. Qué puede usar el tutor ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION app_servicio.tutor_knowledge_ids(p_contact_id uuid, p_product_id uuid)
RETURNS TABLE (knowledge_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH pr AS (
    SELECT id, workspace_id, COALESCE(portal_settings #> '{assistant,excluded_kb_ids}', '[]'::jsonb) AS excluded FROM public.products WHERE id = p_product_id
  )
  SELECT k.id
    FROM pr JOIN public.knowledge_base k ON k.workspace_id = pr.workspace_id
    LEFT JOIN app_servicio.program_items i ON i.id = k.program_item_id
   WHERE k.deleted_at IS NULL AND NOT k.internal_only
     AND (k.tags @> ARRAY['programa:' || pr.id::text] OR (k.program_item_id IS NULL AND k.tags @> ARRAY['portal-ayuda']))
     AND NOT (pr.excluded ? k.id::text)
     AND (k.program_item_id IS NULL OR (
           i.product_id = pr.id AND i.status = 'active' AND COALESCE(i.lesson_type, '') <> 'quiz'
           AND (p_contact_id IS NULL OR COALESCE((app_servicio.program_item_unlocked(p_contact_id, i.id) ->> 'unlocked')::boolean, false))));
$$;

-- ─── 2. La tarjeta «Base de conocimiento» ───────────────────────────────────
CREATE OR REPLACE FUNCTION app_servicio.tutor_knowledge_list(p_product_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_ws uuid;
  v_excluded jsonb;
BEGIN
  SELECT workspace_id, COALESCE(portal_settings #> '{assistant,excluded_kb_ids}', '[]'::jsonb) INTO v_ws, v_excluded FROM public.products WHERE id = p_product_id;
  IF v_ws IS NULL THEN RETURN NULL; END IF;
  IF NOT app_servicio.is_system() AND NOT (public.is_workspace_member(v_ws) AND (public.has_permission(v_ws, 'tutor.knowledge') OR public.has_permission(v_ws, 'tutor.manage'))) THEN
    RAISE EXCEPTION 'No tenés permiso para hacer esto' USING ERRCODE = 'SV004';
  END IF;
  RETURN jsonb_build_object(
    'lessons', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'item_id', i.id, 'title', i.title, 'lesson_type', i.lesson_type, 'status', i.status, 'thumbnail_url', i.thumbnail_url,
        'knowledge_id', k.id, 'knowledge_status', k.status, 'excluded', k.id IS NOT NULL AND v_excluded ? k.id::text) ORDER BY i.position, i.created_at)
      FROM app_servicio.program_items i
      LEFT JOIN LATERAL (SELECT kb.id, kb.status FROM public.knowledge_base kb WHERE kb.program_item_id = i.id AND kb.deleted_at IS NULL ORDER BY kb.created_at DESC LIMIT 1) k ON true
     WHERE i.product_id = p_product_id AND i.kind = 'lesson' AND i.status <> 'archived' AND COALESCE(i.lesson_type, '') <> 'quiz'), '[]'::jsonb),
    'documents', COALESCE((SELECT jsonb_agg(jsonb_build_object('knowledge_id', k.id, 'title', k.title, 'status', k.status, 'excluded', v_excluded ? k.id::text,
        'filename', k.source_filename, 'help', k.tags @> ARRAY['portal-ayuda'] AND NOT (k.tags @> ARRAY['programa:' || p_product_id::text]))
        ORDER BY (k.tags @> ARRAY['portal-ayuda']), k.created_at DESC)
      FROM public.knowledge_base k WHERE k.workspace_id = v_ws AND k.deleted_at IS NULL AND k.program_item_id IS NULL AND NOT k.internal_only
        AND (k.tags @> ARRAY['programa:' || p_product_id::text] OR k.tags @> ARRAY['portal-ayuda'])), '[]'::jsonb));
END;
$$;

-- ─── 3. La búsqueda, con el artículo de la Ayuda ────────────────────────────
-- Cambia lo que devuelve (una columna más al final), así que hay que borrarla y volver a crearla.
DROP FUNCTION IF EXISTS app_servicio.portal_tutor_search(uuid, uuid, extensions.vector, integer, double precision);
CREATE FUNCTION app_servicio.portal_tutor_search(p_contact_id uuid, p_product_id uuid, p_embedding extensions.vector,
                                                 p_match_count integer, p_min_similarity double precision)
RETURNS TABLE (chunk_id uuid, document_id uuid, document_title text, content text, similarity double precision,
               item_id uuid, item_title text, lesson_type text, start_second integer, fathom boolean, help_id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH ids AS (SELECT knowledge_id FROM app_servicio.tutor_knowledge_ids(p_contact_id, p_product_id))
  SELECT kc.id, kc.document_id, kb.title, kc.content,
         (1 - (kc.embedding OPERATOR(extensions.<=>) p_embedding))::double precision,
         i.id, i.title, i.lesson_type, kc.start_second, COALESCE(i.video_url ILIKE '%fathom.video%', false),
         CASE WHEN kb.program_item_id IS NULL AND kb.tags @> ARRAY['portal-ayuda'] AND kb.source_filename ~ '^ayuda/[a-z0-9]+(-[a-z0-9]+)*$'
              THEN substr(kb.source_filename, 7) END
    FROM public.knowledge_chunks kc
    JOIN public.knowledge_base kb ON kb.id = kc.document_id
    LEFT JOIN app_servicio.program_items i ON i.id = kb.program_item_id
   WHERE kc.document_id IN (SELECT knowledge_id FROM ids)
     AND (1 - (kc.embedding OPERATOR(extensions.<=>) p_embedding)) >= COALESCE(p_min_similarity, 0)
   ORDER BY kc.embedding OPERATOR(extensions.<=>) p_embedding
   LIMIT LEAST(GREATEST(COALESCE(p_match_count, 8), 1), 20);
$$;

-- ─── 4. Guardar la respuesta, con las citas de la Ayuda ─────────────────────
-- Las citas: [{item_id, title, second, fathom}] de clases del mismo programa y [{help_id, title}] de artículos de la
-- Ayuda del mismo negocio; hasta 6, en el orden en que llegan.
CREATE OR REPLACE FUNCTION app_servicio.portal_tutor_finish(p_thread_id uuid, p_run_id uuid, p_answer text, p_citations jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  t public.ai_threads;
  v_cites jsonb;
  v_id uuid;
BEGIN
  SELECT * INTO t FROM public.ai_threads WHERE id = p_thread_id AND channel = 'portal' AND subject_type = 'product';
  IF t.id IS NULL THEN RAISE EXCEPTION 'No existe la conversación' USING ERRCODE = 'SV002'; END IF;
  WITH x AS (
    SELECT e.c, e.ord
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_citations) = 'array' THEN p_citations ELSE '[]'::jsonb END) WITH ORDINALITY AS e(c, ord)
     ORDER BY e.ord LIMIT 6
  ), cites AS (
    SELECT x.ord, jsonb_build_object('item_id', i.id, 'title', i.title,
                                     'second', CASE WHEN jsonb_typeof(x.c -> 'second') = 'number' THEN GREATEST(0, (x.c ->> 'second')::numeric)::integer END,
                                     'fathom', COALESCE(i.video_url ILIKE '%fathom.video%', false)) AS cite
      FROM x JOIN app_servicio.program_items i ON i.id::text = x.c ->> 'item_id' AND i.product_id = t.subject_id
    UNION ALL
    SELECT x.ord, jsonb_build_object('help_id', x.c ->> 'help_id', 'title', h.title)
      FROM x
      CROSS JOIN LATERAL (SELECT kb.title FROM public.knowledge_base kb
                           WHERE kb.workspace_id = t.workspace_id AND kb.deleted_at IS NULL AND kb.program_item_id IS NULL
                             AND kb.tags @> ARRAY['portal-ayuda'] AND kb.source_filename = 'ayuda/' || (x.c ->> 'help_id')
                           ORDER BY kb.updated_at DESC LIMIT 1) h
     WHERE x.c ->> 'help_id' ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  )
  SELECT COALESCE(jsonb_agg(cite ORDER BY ord), '[]'::jsonb) INTO v_cites FROM cites;
  INSERT INTO public.ai_messages (workspace_id, thread_id, role, content, citations, agent_run_id)
  VALUES (t.workspace_id, t.id, 'assistant', left(COALESCE(NULLIF(btrim(p_answer), ''), '…'), 20000), v_cites,
          (SELECT r.id FROM public.agent_runs r WHERE r.id = p_run_id AND r.workspace_id = t.workspace_id))
  RETURNING id INTO v_id;
  UPDATE public.ai_threads SET last_message_at = now(), updated_at = now() WHERE id = t.id;
  RETURN v_id;
END;
$$;

-- ─── Permisos (los mismos de 00394) ─────────────────────────────────────────
REVOKE ALL ON FUNCTION app_servicio.portal_tutor_search(uuid, uuid, extensions.vector, integer, double precision),
  app_servicio.portal_tutor_finish(uuid, uuid, text, jsonb)
  FROM PUBLIC, anon, authenticated, portal_app;
GRANT EXECUTE ON FUNCTION app_servicio.portal_tutor_search(uuid, uuid, extensions.vector, integer, double precision),
  app_servicio.portal_tutor_finish(uuid, uuid, text, jsonb)
  TO service_role;
