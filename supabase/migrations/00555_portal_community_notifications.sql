-- 00555: avisos al equipo por lo que hacen los alumnos en la comunidad del portal.
--
-- Hasta acá el equipo no se enteraba de nada: los alumnos publican con `app_servicio_portal.portal_post_create`
-- (vive también en el repo del portal, no se toca) y reportan con `portal_report`. Dos triggers AFTER INSERT dejan un
-- aviso en `public.notifications`:
--
--   - Post nuevo de un alumno           -> `portal_post`
--   - Comentario o respuesta de un alumno -> `portal_comment`
--   - Comentario en una clase (`clases`)  -> `portal_lesson_comment`
--     Los tres van a cada persona con `community.reply` y a quien tiene a cargo el servicio del alumno en ese
--     programa (si puede ver la comunidad: `community.view`), una sola vez por persona.
--   - Un reporte                          -> `portal_report`, a quien tiene `community.moderate`.
--   Sin nadie, una fila sin destinatario (Owner y Admin), como los demás avisos del sistema.
--
-- `entity_type = 'community_post'` y `entity_id` = el post raíz (el mismo post o el del comentario): el link
-- (`linkFor`) abre la comunidad del programa y baja hasta ese post. Lo que hace el equipo no avisa al equipo.
--
-- `private.user_has_permission` es `public.has_permission` (la definición vigente al 7/12/2026) con la persona como
-- parámetro en vez de `auth.uid()`: el trigger corre con la sesión del alumno, no de quien recibe.
--
-- Nunca tumba el post ni el reporte: todo va en EXCEPTION WHEN OTHERS. Aditiva e idempotente; puede ir antes o
-- después de desplegar el código (sin el código, los avisos se ven igual, con el link a la pantalla del programa).

CREATE OR REPLACE FUNCTION private.user_has_permission(p_workspace_id uuid, p_user_id uuid, p_key text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role        text;
  v_role_id     uuid;
  v_system_role text;
  v_permissions jsonb;
BEGIN
  SELECT m.role, m.role_id, r.system_role, COALESCE(r.permissions, '{}'::jsonb)
    INTO v_role, v_role_id, v_system_role, v_permissions
  FROM public.workspace_members m
  LEFT JOIN public.workspace_roles r ON r.id = m.role_id
  WHERE m.workspace_id = p_workspace_id AND m.user_id = p_user_id;

  IF v_role IS NULL OR p_key IS NULL OR p_user_id IS NULL THEN
    RETURN false;
  END IF;
  IF v_role = 'owner' THEN
    RETURN true;
  END IF;
  IF v_role = 'admin' THEN
    RETURN NOT (p_key = ANY (private.owner_only_keys()));
  END IF;
  IF v_role_id IS NULL OR v_system_role = 'member' THEN
    RETURN COALESCE(p_key = ANY (private.member_permission_keys()), false);
  END IF;
  RETURN COALESCE(v_permissions -> 'keys' @> to_jsonb(ARRAY[p_key]), false);
END;
$$;
REVOKE ALL ON FUNCTION private.user_has_permission(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.user_has_permission(uuid, uuid, text) TO service_role;

-- Inserta el aviso para cada destinatario (o uno sin destinatario si no hay nadie).
CREATE OR REPLACE FUNCTION private.insert_portal_community_notice(
  p_workspace_id uuid, p_type text, p_title text, p_body text, p_root_id uuid, p_metadata jsonb, p_recipients uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF COALESCE(array_length(p_recipients, 1), 0) = 0 THEN
    INSERT INTO public.notifications (workspace_id, type, title, body, entity_type, entity_id, metadata, recipient_id)
    VALUES (p_workspace_id, p_type, p_title, p_body, 'community_post', p_root_id, p_metadata, NULL);
  ELSE
    INSERT INTO public.notifications (workspace_id, type, title, body, entity_type, entity_id, metadata, recipient_id)
    SELECT p_workspace_id, p_type, p_title, p_body, 'community_post', p_root_id, p_metadata, r
      FROM unnest(p_recipients) AS r;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION private.insert_portal_community_notice(uuid, text, text, text, uuid, jsonb, uuid[]) FROM PUBLIC, anon, authenticated;

-- El comienzo de lo que se escribió, en una sola línea.
CREATE OR REPLACE FUNCTION private.portal_community_snippet(p_text text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_text IS NULL OR btrim(p_text) = '' THEN NULL
    WHEN char_length(regexp_replace(btrim(p_text), '\s+', ' ', 'g')) > 140
      THEN left(regexp_replace(btrim(p_text), '\s+', ' ', 'g'), 139) || '…'
    ELSE regexp_replace(btrim(p_text), '\s+', ' ', 'g')
  END;
$$;
REVOKE ALL ON FUNCTION private.portal_community_snippet(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.notify_portal_community_post()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name       text;
  v_type       text;
  v_title      text;
  v_class      text;
  v_root       uuid;
  v_recipients uuid[];
BEGIN
  BEGIN
    IF NOT app_servicio.module_on(NEW.workspace_id) THEN
      RETURN NEW;
    END IF;

    SELECT NULLIF(btrim(c.display_name), '') INTO v_name
      FROM public.contacts c WHERE c.id = NEW.author_contact_id AND c.workspace_id = NEW.workspace_id;
    v_name := COALESCE(v_name, 'Un alumno');
    v_root := COALESCE(NEW.parent_id, NEW.id);

    IF NEW.space_key = 'clases' THEN
      v_type := 'portal_lesson_comment';
      SELECT NULLIF(btrim(i.title), '') INTO v_class FROM app_servicio.program_items i WHERE i.id = NEW.program_item_id;
      v_title := v_name || ' comentó la clase' || COALESCE(' «' || v_class || '»', '');
    ELSIF NEW.parent_id IS NULL THEN
      v_type := 'portal_post';
      v_title := v_name || ' publicó en la comunidad';
    ELSE
      v_type := 'portal_comment';
      v_title := v_name || ' comentó un post';
    END IF;

    -- Quien puede responder en la comunidad, más quien tiene a cargo el servicio del alumno (si ve la comunidad).
    SELECT array_agg(DISTINCT u) INTO v_recipients FROM (
      SELECT m.user_id AS u
        FROM public.workspace_members m
       WHERE m.workspace_id = NEW.workspace_id
         AND private.user_has_permission(NEW.workspace_id, m.user_id, 'community.reply')
      UNION
      SELECT s.owner_user_id
        FROM app_servicio.services s
       WHERE s.workspace_id = NEW.workspace_id
         AND s.contact_id = NEW.author_contact_id
         AND s.product_id = NEW.product_id
         AND s.status IN ('active', 'paused')
         AND s.owner_user_id IS NOT NULL
         AND private.user_has_permission(NEW.workspace_id, s.owner_user_id, 'community.view')
    ) t WHERE u IS NOT NULL;

    PERFORM private.insert_portal_community_notice(
      NEW.workspace_id, v_type, v_title, private.portal_community_snippet(NEW.body), v_root,
      jsonb_build_object(
        'product_id', NEW.product_id,
        'community_key', NEW.community_key,
        'space_key', NEW.space_key,
        'program_item_id', NEW.program_item_id,
        'post_id', v_root,
        'comment_id', CASE WHEN NEW.parent_id IS NOT NULL THEN NEW.id END,
        'contact_id', NEW.author_contact_id
      ),
      v_recipients
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notify_portal_community_post: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.notify_portal_community_post() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.notify_portal_community_report()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  p            record;
  v_name       text;
  v_recipients uuid[];
BEGIN
  BEGIN
    IF NOT app_servicio.module_on(NEW.workspace_id) THEN
      RETURN NEW;
    END IF;
    SELECT cp.id, cp.parent_id, cp.product_id, cp.community_key, cp.space_key, cp.program_item_id
      INTO p FROM app_servicio_portal.community_posts cp WHERE cp.id = NEW.post_id;
    IF p.id IS NULL THEN
      RETURN NEW;
    END IF;

    SELECT NULLIF(btrim(c.display_name), '') INTO v_name
      FROM public.contacts c WHERE c.id = NEW.contact_id AND c.workspace_id = NEW.workspace_id;

    SELECT array_agg(DISTINCT m.user_id) INTO v_recipients
      FROM public.workspace_members m
     WHERE m.workspace_id = NEW.workspace_id
       AND private.user_has_permission(NEW.workspace_id, m.user_id, 'community.moderate');

    PERFORM private.insert_portal_community_notice(
      NEW.workspace_id, 'portal_report',
      CASE WHEN p.parent_id IS NULL THEN 'Reportaron un post en la comunidad' ELSE 'Reportaron un comentario en la comunidad' END,
      COALESCE(v_name, 'Un alumno') || COALESCE(': «' || private.portal_community_snippet(NEW.report_reason) || '»', ' lo reportó.'),
      COALESCE(p.parent_id, p.id),
      jsonb_build_object(
        'product_id', p.product_id,
        'community_key', p.community_key,
        'space_key', p.space_key,
        'program_item_id', p.program_item_id,
        'post_id', COALESCE(p.parent_id, p.id),
        'comment_id', CASE WHEN p.parent_id IS NOT NULL THEN p.id END,
        'contact_id', NEW.contact_id
      ),
      v_recipients
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notify_portal_community_report: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.notify_portal_community_report() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS community_posts_notify_team ON app_servicio_portal.community_posts;
CREATE TRIGGER community_posts_notify_team
  AFTER INSERT ON app_servicio_portal.community_posts
  FOR EACH ROW
  WHEN (NEW.author_contact_id IS NOT NULL AND NEW.deleted_at IS NULL)
  EXECUTE FUNCTION private.notify_portal_community_post();

DROP TRIGGER IF EXISTS community_reactions_notify_report ON app_servicio_portal.community_reactions;
CREATE TRIGGER community_reactions_notify_report
  AFTER INSERT ON app_servicio_portal.community_reactions
  FOR EACH ROW
  WHEN (NEW.kind = 'report' AND NEW.contact_id IS NOT NULL)
  EXECUTE FUNCTION private.notify_portal_community_report();
