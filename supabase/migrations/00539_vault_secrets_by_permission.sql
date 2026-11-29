-- ============================================================================
-- 00539 — Claves de Vault: lo decide el permiso, no el cargo
-- ============================================================================
-- Desde la auditoria de roles (00208-00214), quien configura integraciones lo
-- decide `integrations.manage` (y los canales, `channels.manage`). Las acciones
-- lo chequean (`getPermissionAction`) y despues llaman a `store_secret`,
-- `delete_secret` y `list_secret_names` con el cliente de la SESION. Pero esas
-- tres seguian con la regla de la 00017: `assert_can_manage_secrets` deja pasar
-- solo a `service_role` y al CARGO owner/admin (`is_workspace_admin`). Un rol
-- personalizado con la clave veia el boton y la base le contestaba
-- "forbidden"; uno con `integrations.view` veia todas las tarjetas como "sin
-- configurar" (la lista de nombres le volvia vacia).
--
-- Ahora:
--   * Guardar o borrar una clave: `service_role`, Owner/Admin (igual que hoy)
--     o `has_permission(ws, <la clave que corresponde a ESE secreto>)`.
--     `private.secret_manage_key` dice cual: los secretos de los canales
--     visibles (Zernio y Evolution) piden `channels.manage`; cualquier otro
--     (IA, Resend, Meta, Google, Slack, tokens OAuth...) `integrations.manage`.
--     Asi un rol con solo `channels.manage` no pisa la clave de OpenAI ni
--     llamando a la base a mano. Gemela en TypeScript:
--     `lib/integrations/secret-permission.ts` (el test compara la lista).
--   * Listar NOMBRES (nunca valores): ademas, `integrations.view`,
--     `integrations.manage` o `channels.manage`.
--   * `has_permission` es false para quien no es miembro y nunca NULL; el
--     Member de sistema no tiene estas claves: no cambia.
--   * `read_secret` y `assert_can_manage_secrets` NO se tocan (leer sigue
--     siendo solo del servidor, 00143).
--
-- Aditiva: puede ir antes o despues del deploy. Idempotente.
--
-- Para volver atras: ejecutar las definiciones de abajo (sin el prefijo
-- "--   ") y `DROP FUNCTION IF EXISTS private.assert_can_write_secret(uuid, text),
-- private.assert_can_list_secrets(uuid), private.secret_manage_key(text);`.
-- Son las vigentes en produccion el 29/11/2026 (las de la 00017):
--
--   CREATE OR REPLACE FUNCTION public.store_secret(secret_name text, secret_value text, workspace_id uuid)
--    RETURNS uuid
--    LANGUAGE plpgsql
--    SECURITY DEFINER
--    SET search_path TO ''
--   AS $function$
--   DECLARE
--     v_ws  uuid := workspace_id;
--     v_key text;
--     v_id  uuid;
--   BEGIN
--     PERFORM public.assert_can_manage_secrets(v_ws);
--
--     IF secret_value IS NULL OR length(secret_value) = 0 THEN
--       RAISE EXCEPTION 'secret value cannot be empty';
--     END IF;
--
--     v_key := public.vault_secret_key(v_ws, secret_name);
--
--     SELECT s.id INTO v_id FROM vault.secrets s WHERE s.name = v_key;
--
--     IF v_id IS NULL THEN
--       v_id := vault.create_secret(secret_value, v_key, 'workspace secret');
--     ELSE
--       PERFORM vault.update_secret(v_id, secret_value, v_key, 'workspace secret');
--     END IF;
--
--     RETURN v_id;
--   END;
--   $function$;
--
--   CREATE OR REPLACE FUNCTION public.delete_secret(secret_name text, workspace_id uuid)
--    RETURNS boolean
--    LANGUAGE plpgsql
--    SECURITY DEFINER
--    SET search_path TO ''
--   AS $function$
--   DECLARE
--     v_ws      uuid := workspace_id;
--     v_key     text;
--     v_deleted integer;
--   BEGIN
--     PERFORM public.assert_can_manage_secrets(v_ws);
--     v_key := public.vault_secret_key(v_ws, secret_name);
--
--     DELETE FROM vault.secrets s WHERE s.name = v_key;
--     GET DIAGNOSTICS v_deleted = ROW_COUNT;
--
--     RETURN v_deleted > 0;
--   END;
--   $function$;
--
--   CREATE OR REPLACE FUNCTION public.list_secret_names(workspace_id uuid)
--    RETURNS SETOF text
--    LANGUAGE plpgsql
--    STABLE SECURITY DEFINER
--    SET search_path TO ''
--   AS $function$
--   DECLARE
--     v_ws     uuid := workspace_id;
--     v_prefix text;
--   BEGIN
--     PERFORM public.assert_can_manage_secrets(v_ws);
--     v_prefix := 'ws:' || v_ws::text || ':';
--
--     RETURN QUERY
--       SELECT substring(s.name from length(v_prefix) + 1)
--       FROM vault.secrets s
--       WHERE s.name LIKE v_prefix || '%'
--       ORDER BY 1;
--   END;
--   $function$;
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Que permiso pide cada secreto
-- ----------------------------------------------------------------------------
-- La lista son los secretos de los proveedores-canal VISIBLES del catalogo
-- (`CHANNEL_SECRET_NAMES`, lib/integrations/secret-permission.ts). Lo que no
-- esta en la lista (incluido un nombre desconocido) pide `integrations.manage`.
CREATE OR REPLACE FUNCTION private.secret_manage_key(p_name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_name = ANY (ARRAY[
      'zernio_api_key',
      'zernio_webhook_secret',
      'evolution_api_key',
      'evolution_webhook_token'
    ]::text[]) THEN 'channels.manage'
    ELSE 'integrations.manage'
  END
$$;

-- ----------------------------------------------------------------------------
-- 2. Quien puede guardar o borrar un secreto, y quien listar los nombres
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.assert_can_write_secret(ws_id uuid, p_name text)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- service_role: el servidor (webhooks, cron, conexiones OAuth). Nunca llega
  -- al navegador.
  IF auth.role() = 'service_role' THEN
    RETURN;
  END IF;
  -- Owner y Admin: igual que antes de esta migracion.
  IF public.is_workspace_admin(ws_id) THEN
    RETURN;
  END IF;
  IF ws_id IS NOT NULL AND p_name IS NOT NULL
     AND public.has_permission(ws_id, private.secret_manage_key(p_name)) THEN
    RETURN;
  END IF;
  RAISE EXCEPTION 'forbidden: you do not have permission to manage this secret';
END;
$$;

CREATE OR REPLACE FUNCTION private.assert_can_list_secrets(ws_id uuid)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN;
  END IF;
  IF public.is_workspace_admin(ws_id) THEN
    RETURN;
  END IF;
  IF ws_id IS NOT NULL AND (
       public.has_permission(ws_id, 'integrations.view')
    OR public.has_permission(ws_id, 'integrations.manage')
    OR public.has_permission(ws_id, 'channels.manage')
  ) THEN
    RETURN;
  END IF;
  RAISE EXCEPTION 'forbidden: you do not have permission to list secrets';
END;
$$;

REVOKE ALL ON FUNCTION private.secret_manage_key(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.assert_can_write_secret(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.assert_can_list_secrets(uuid) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Las tres RPC: el mismo cuerpo de la 00017, cambia solo el PERFORM
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.store_secret(secret_name text, secret_value text, workspace_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ws  uuid := workspace_id;
  v_key text;
  v_id  uuid;
BEGIN
  PERFORM private.assert_can_write_secret(v_ws, secret_name);

  IF secret_value IS NULL OR length(secret_value) = 0 THEN
    RAISE EXCEPTION 'secret value cannot be empty';
  END IF;

  v_key := public.vault_secret_key(v_ws, secret_name);

  SELECT s.id INTO v_id FROM vault.secrets s WHERE s.name = v_key;

  IF v_id IS NULL THEN
    v_id := vault.create_secret(secret_value, v_key, 'workspace secret');
  ELSE
    PERFORM vault.update_secret(v_id, secret_value, v_key, 'workspace secret');
  END IF;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_secret(secret_name text, workspace_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ws      uuid := workspace_id;
  v_key     text;
  v_deleted integer;
BEGIN
  PERFORM private.assert_can_write_secret(v_ws, secret_name);
  v_key := public.vault_secret_key(v_ws, secret_name);

  DELETE FROM vault.secrets s WHERE s.name = v_key;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  RETURN v_deleted > 0;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_secret_names(workspace_id uuid)
RETURNS SETOF text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ws     uuid := workspace_id;
  v_prefix text;
BEGIN
  PERFORM private.assert_can_list_secrets(v_ws);
  v_prefix := 'ws:' || v_ws::text || ':';

  RETURN QUERY
    SELECT substring(s.name from length(v_prefix) + 1)
    FROM vault.secrets s
    WHERE s.name LIKE v_prefix || '%'
    ORDER BY 1;
END;
$$;

-- Los mismos permisos de siempre (00017): nadie anonimo.
REVOKE ALL ON FUNCTION public.store_secret(text, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_secret(text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_secret_names(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.store_secret(text, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_secret(text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_secret_names(uuid) TO authenticated, service_role;
