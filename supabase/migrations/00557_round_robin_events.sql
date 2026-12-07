-- ============================================================================
-- 00557_round_robin_events
--
-- Eventos rotatorios del negocio (requerimientos: «Requerimientos · Eventos rotatorios
-- (SSA)», 6/12/2026). Un evento rotatorio es del NEGOCIO, no de una persona: reparte
-- cada reserva entre los participantes con reglas propias del evento.
--
-- Sin tablas nuevas:
--   * event_types.owner_user_id admite vacío (solo en los rotatorios).
--   * event_types.round_robin (jsonb): reglas y participantes.
--   * workspaces.scheduling_username: el usuario del link del negocio, único junto con
--     los usuarios de las personas (SU001 en los dos lados).
--   * El motivo de cada asignación va en bookings.metadata.round_robin; el conteo sale
--     de las reuniones (índice nuevo).
--   * Funciones: las gemelas puras (problems, state, order), la lectura del estado, las
--     dos escrituras de la columna y book_round_robin, que crea la reunión llamando a
--     create_booking SIN modificarla.
--   * scheduling.team_events deja de estar reservado (private.ungrantable_keys) y las
--     políticas de escritura de event_types suman la rama del evento sin dueño.
--
-- Aditiva: va ANTES de desplegar el código. Ningún dato existente cambia.
--
-- Definiciones anteriores, para volver atrás:
--
--   ALTER TABLE public.event_types ALTER COLUMN owner_user_id SET NOT NULL;
--
--   CREATE POLICY "event_types_insert" ON public.event_types
--     FOR INSERT WITH CHECK (public.scheduling_can_manage(workspace_id, owner_user_id));
--   CREATE POLICY "event_types_update" ON public.event_types
--     FOR UPDATE USING (public.scheduling_can_manage(workspace_id, owner_user_id))
--     WITH CHECK (public.scheduling_can_manage(workspace_id, owner_user_id));
--
--   CREATE OR REPLACE FUNCTION private.ungrantable_keys()
--   RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
--     SELECT ARRAY['scheduling.team_events','team.remove','workspace.transfer']::text[]
--   $$;
--   REVOKE ALL ON FUNCTION private.ungrantable_keys() FROM PUBLIC, anon, authenticated;
--
-- Para volver atrás del todo: borrar los rotatorios (no hay en produccion antes de esta
-- migración), DROP de las funciones y triggers de esta migración, DROP COLUMN
-- event_types.round_robin y workspaces.scheduling_username, y las definiciones de arriba.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Columnas
-- ----------------------------------------------------------------------------

ALTER TABLE public.event_types ALTER COLUMN owner_user_id DROP NOT NULL;
ALTER TABLE public.event_types ADD COLUMN IF NOT EXISTS round_robin jsonb;

COMMENT ON COLUMN public.event_types.round_robin IS
  'Solo en los rotatorios (scheduling_type = round_robin): reglas y participantes. Lo escriben set_round_robin_settings y set_round_robin_participant (RR001). Forma: public.round_robin_settings_problems.';

ALTER TABLE public.workspaces ADD COLUMN IF NOT EXISTS scheduling_username text;

COMMENT ON COLUMN public.workspaces.scheduling_username IS
  'El usuario del link de los eventos rotatorios del negocio: /calendario/<usuario>/<evento>. Único junto con scheduling_profiles.username (SU001).';

-- ----------------------------------------------------------------------------
-- 2. La forma de la columna round_robin (gemela de lib/scheduling/round-robin/settings.ts)
--
-- Devuelve los códigos de los problemas, ordenados y sin repetir. Vacío = válida.
-- Pura y en public: la evalúa un CHECK, que corre con los permisos de quien escribe.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.round_robin_settings_problems(p jsonb)
RETURNS text[]
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_problems text[] := '{}';
  v_item     jsonb;
  v_seen     text[] := '{}';
  v_uid      text;
  v_n        numeric;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'object' THEN
    RETURN ARRAY['not_object'];
  END IF;

  IF p->'v' IS DISTINCT FROM '1'::jsonb THEN v_problems := array_append(v_problems, 'version'); END IF;
  IF coalesce(p->>'mode', '') NOT IN ('equal', 'priority') OR jsonb_typeof(p->'mode') <> 'string' THEN
    v_problems := array_append(v_problems, 'mode');
  END IF;
  v_n := CASE WHEN jsonb_typeof(p->'max_lead') = 'number' THEN (p->>'max_lead')::numeric END;
  IF v_n IS NULL OR v_n <> floor(v_n) OR v_n < 1 OR v_n > 20 THEN
    v_problems := array_append(v_problems, 'max_lead');
  END IF;
  IF coalesce(p->>'period', '') NOT IN ('week', 'last_7_days', 'month', 'last_30_days') OR jsonb_typeof(p->'period') <> 'string' THEN
    v_problems := array_append(v_problems, 'period');
  END IF;
  IF coalesce(p->>'on_reschedule', '') NOT IN ('same_host', 'redistribute') OR jsonb_typeof(p->'on_reschedule') <> 'string' THEN
    v_problems := array_append(v_problems, 'on_reschedule');
  END IF;
  IF coalesce(p->>'existing_owner', '') NOT IN ('ignore', 'prefer', 'only') OR jsonb_typeof(p->'existing_owner') <> 'string' THEN
    v_problems := array_append(v_problems, 'existing_owner');
  END IF;
  IF coalesce(p->>'owner_role', '') NOT IN ('vendedor', 'setter') OR jsonb_typeof(p->'owner_role') <> 'string' THEN
    v_problems := array_append(v_problems, 'owner_role');
  END IF;

  IF p->'participants' IS NULL OR jsonb_typeof(p->'participants') <> 'array' THEN
    v_problems := array_append(v_problems, 'participants');
  ELSE
    IF jsonb_array_length(p->'participants') > 50 THEN v_problems := array_append(v_problems, 'too_many'); END IF;
    FOR v_item IN SELECT value FROM jsonb_array_elements(p->'participants') LOOP
      IF jsonb_typeof(v_item) <> 'object' THEN
        v_problems := array_append(v_problems, 'participant');
        CONTINUE;
      END IF;
      v_uid := v_item->>'user_id';
      IF jsonb_typeof(v_item->'user_id') IS DISTINCT FROM 'string'
         OR v_uid !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
        v_problems := array_append(v_problems, 'participant');
      ELSIF lower(v_uid) = ANY (v_seen) THEN
        v_problems := array_append(v_problems, 'duplicate');
      ELSE
        v_seen := array_append(v_seen, lower(v_uid));
      END IF;

      v_n := CASE WHEN jsonb_typeof(v_item->'priority') = 'number' THEN (v_item->>'priority')::numeric END;
      IF v_n IS NULL OR v_n <> floor(v_n) OR v_n < 1 OR v_n > 9 THEN
        v_problems := array_append(v_problems, 'priority');
      END IF;
      IF jsonb_typeof(v_item->'active') IS DISTINCT FROM 'boolean' THEN v_problems := array_append(v_problems, 'active'); END IF;

      IF coalesce(jsonb_typeof(v_item->'max_per_day'), 'null') <> 'null' THEN
        v_n := CASE WHEN jsonb_typeof(v_item->'max_per_day') = 'number' THEN (v_item->>'max_per_day')::numeric END;
        IF v_n IS NULL OR v_n <> floor(v_n) OR v_n < 1 OR v_n > 100 THEN v_problems := array_append(v_problems, 'max_per_day'); END IF;
      END IF;
      IF coalesce(jsonb_typeof(v_item->'max_per_week'), 'null') <> 'null' THEN
        v_n := CASE WHEN jsonb_typeof(v_item->'max_per_week') = 'number' THEN (v_item->>'max_per_week')::numeric END;
        IF v_n IS NULL OR v_n <> floor(v_n) OR v_n < 1 OR v_n > 500 THEN v_problems := array_append(v_problems, 'max_per_week'); END IF;
      END IF;
      v_n := CASE WHEN jsonb_typeof(v_item->'start_bonus') = 'number' THEN (v_item->>'start_bonus')::numeric END;
      IF v_n IS NULL OR v_n <> floor(v_n) OR v_n < 0 OR v_n > 100000 THEN
        v_problems := array_append(v_problems, 'start_bonus');
      END IF;
      IF coalesce(jsonb_typeof(v_item->'start_bonus_at'), 'null') <> 'null' THEN
        IF jsonb_typeof(v_item->'start_bonus_at') <> 'string'
           OR (v_item->>'start_bonus_at') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$' THEN
          v_problems := array_append(v_problems, 'start_bonus_at');
        END IF;
      END IF;
    END LOOP;
  END IF;

  RETURN coalesce((SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(v_problems) AS x), '{}');
END;
$$;
REVOKE ALL ON FUNCTION public.round_robin_settings_problems(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.round_robin_settings_problems(jsonb) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. Restricciones de event_types
-- ----------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'event_types_owner_by_type') THEN
    ALTER TABLE public.event_types ADD CONSTRAINT event_types_owner_by_type CHECK (
      (scheduling_type = 'individual' AND owner_user_id IS NOT NULL AND round_robin IS NULL)
      OR (
        scheduling_type = 'round_robin'
        AND owner_user_id IS NULL
        AND round_robin IS NOT NULL
        AND schedule_id IS NULL
        AND destination_calendar_id IS NULL
        AND conflict_calendar_ids = '{}'
        AND is_internal = false
      )
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'event_types_round_robin_shape') THEN
    ALTER TABLE public.event_types ADD CONSTRAINT event_types_round_robin_shape CHECK (
      round_robin IS NULL OR public.round_robin_settings_problems(round_robin) = '{}'::text[]
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workspaces_scheduling_username_format') THEN
    ALTER TABLE public.workspaces ADD CONSTRAINT workspaces_scheduling_username_format CHECK (
      scheduling_username IS NULL
      OR (length(scheduling_username) BETWEEN 3 AND 40 AND scheduling_username ~ '^[a-z0-9][a-z0-9-]*[a-z0-9]$')
    );
  END IF;
END $$;

-- El índice por persona no cubre un dueño vacío (los NULL son distintos entre sí).
CREATE UNIQUE INDEX IF NOT EXISTS uq_event_types_workspace_slug_round_robin
  ON public.event_types (workspace_id, lower(slug))
  WHERE owner_user_id IS NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_workspaces_scheduling_username
  ON public.workspaces (lower(scheduling_username))
  WHERE scheduling_username IS NOT NULL;

-- El conteo del reparto: reuniones de un evento por persona y fecha en que se agendaron.
CREATE INDEX IF NOT EXISTS idx_bookings_event_host_created
  ON public.bookings (event_type_id, host_user_id, created_at);

-- ----------------------------------------------------------------------------
-- 4. Un usuario de link es uno solo en toda la instalación (SU001)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.workspaces_scheduling_username_unique()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.scheduling_username IS NULL THEN RETURN NEW; END IF;
  NEW.scheduling_username := lower(btrim(NEW.scheduling_username));
  IF EXISTS (SELECT 1 FROM public.scheduling_profiles p WHERE lower(p.username) = NEW.scheduling_username) THEN
    RAISE EXCEPTION 'Ese usuario ya lo usa una persona' USING ERRCODE = 'SU001';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.workspaces_scheduling_username_unique() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS workspaces_scheduling_username_unique ON public.workspaces;
CREATE TRIGGER workspaces_scheduling_username_unique
  BEFORE INSERT OR UPDATE OF scheduling_username ON public.workspaces
  FOR EACH ROW EXECUTE FUNCTION private.workspaces_scheduling_username_unique();

CREATE OR REPLACE FUNCTION private.scheduling_profiles_username_not_business()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.username IS NULL THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.workspaces w WHERE w.scheduling_username = lower(btrim(NEW.username))) THEN
    RAISE EXCEPTION 'Ese usuario ya lo usa un negocio' USING ERRCODE = 'SU001';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.scheduling_profiles_username_not_business() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS scheduling_profiles_username_not_business ON public.scheduling_profiles;
CREATE TRIGGER scheduling_profiles_username_not_business
  BEFORE INSERT OR UPDATE OF username ON public.scheduling_profiles
  FOR EACH ROW EXECUTE FUNCTION private.scheduling_profiles_username_not_business();

-- ----------------------------------------------------------------------------
-- 5. La columna round_robin solo cambia por sus funciones (RR001) y el tipo no cambia (RR007)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.event_types_round_robin_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.scheduling_type IS DISTINCT FROM OLD.scheduling_type THEN
    RAISE EXCEPTION 'Un evento no cambia de tipo: se crea uno nuevo' USING ERRCODE = 'RR007';
  END IF;
  IF NEW.round_robin IS DISTINCT FROM OLD.round_robin
     AND coalesce(current_setting('app.round_robin_internal', true), '') <> 'on' THEN
    RAISE EXCEPTION 'El reparto de un evento rotatorio solo cambia por sus funciones' USING ERRCODE = 'RR001';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.event_types_round_robin_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS event_types_round_robin_guard ON public.event_types;
CREATE TRIGGER event_types_round_robin_guard
  BEFORE UPDATE OF round_robin, scheduling_type ON public.event_types
  FOR EACH ROW EXECUTE FUNCTION private.event_types_round_robin_guard();

-- ----------------------------------------------------------------------------
-- 6. El conteo (gemela de lib/scheduling/round-robin/state.ts)
--
-- p_rows: [{host_user_id, created_at, status_group}] de las reuniones del evento.
-- Devuelve {"<user_id>": {"count", "real", "bonus", "last_at"}} por participante.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.round_robin_period_start(p_period text, p_now timestamptz, p_tz text)
RETURNS timestamptz
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT CASE p_period
    WHEN 'week' THEN (date_trunc('week', p_now AT TIME ZONE p_tz)) AT TIME ZONE p_tz
    WHEN 'month' THEN (date_trunc('month', p_now AT TIME ZONE p_tz)) AT TIME ZONE p_tz
    WHEN 'last_7_days' THEN p_now - interval '7 days'
    ELSE p_now - interval '30 days'
  END
$$;
REVOKE ALL ON FUNCTION private.round_robin_period_start(text, timestamptz, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.round_robin_state(p_settings jsonb, p_rows jsonb, p_now timestamptz, p_tz text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_start   timestamptz := private.round_robin_period_start(p_settings->>'period', p_now, p_tz);
  v_part    jsonb;
  v_uid     text;
  v_real    integer;
  v_last    timestamptz;
  v_bonus   integer;
  v_bonus_at timestamptz;
  v_active_bonus boolean;
  v_out     jsonb := '{}'::jsonb;
BEGIN
  FOR v_part IN SELECT value FROM jsonb_array_elements(coalesce(p_settings->'participants', '[]'::jsonb)) LOOP
    v_uid := lower(v_part->>'user_id');
    SELECT count(*) FILTER (WHERE (r->>'created_at')::timestamptz >= v_start AND (r->>'created_at')::timestamptz <= p_now),
           max((r->>'created_at')::timestamptz)
      INTO v_real, v_last
      FROM jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) AS r
     WHERE lower(r->>'host_user_id') = v_uid
       AND coalesce(r->>'status_group', '') <> 'cancelled'
       AND (r->>'created_at')::timestamptz <= p_now;

    v_bonus := coalesce((v_part->>'start_bonus')::integer, 0);
    v_bonus_at := nullif(v_part->>'start_bonus_at', '')::timestamptz;
    v_active_bonus := v_bonus > 0 AND v_bonus_at IS NOT NULL AND v_bonus_at <= p_now AND CASE p_settings->>'period'
      WHEN 'week' THEN v_bonus_at >= v_start
      WHEN 'month' THEN v_bonus_at >= v_start
      ELSE v_bonus_at > v_start
    END;

    v_out := v_out || jsonb_build_object(v_uid, jsonb_build_object(
      'count', v_real + CASE WHEN v_active_bonus THEN v_bonus ELSE 0 END,
      'real', v_real,
      'bonus', CASE WHEN v_active_bonus THEN v_bonus ELSE 0 END,
      'last_at', v_last
    ));
  END LOOP;
  RETURN v_out;
END;
$$;
REVOKE ALL ON FUNCTION private.round_robin_state(jsonb, jsonb, timestamptz, text) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7. A quién le toca (gemela de lib/scheduling/round-robin/pick.ts)
--
-- p_free: quienes están libres en ESE horario. p_reachable: quienes tienen al menos un
-- horario libre en los próximos 7 días (la ventaja se mide contra ellos).
-- p_anchor: null, o {user_id, kind: 'owner'|'same_host', strict}: el responsable del
-- contacto (RR-08) o la persona que ya tiene la reunión al reagendar (RR-07).
-- Devuelve {order: [user_id...], rule, how}.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.round_robin_parts(
  p_settings jsonb, p_state jsonb, p_free text[], p_reachable text[]
)
RETURNS TABLE (uid text, idx integer, priority integer, cnt integer, last_at timestamptz, is_free boolean, is_reach boolean)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT lower(e.value->>'user_id'),
         e.ordinality::integer,
         (e.value->>'priority')::integer,
         coalesce((p_state->lower(e.value->>'user_id')->>'count')::integer, 0),
         nullif(p_state->lower(e.value->>'user_id')->>'last_at', '')::timestamptz,
         lower(e.value->>'user_id') = ANY (p_free),
         lower(e.value->>'user_id') = ANY (p_reachable)
    FROM jsonb_array_elements(coalesce(p_settings->'participants', '[]'::jsonb)) WITH ORDINALITY AS e(value, ordinality)
   WHERE (e.value->>'active')::boolean
$$;
REVOKE ALL ON FUNCTION private.round_robin_parts(jsonb, jsonb, text[], text[]) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.round_robin_order(
  p_settings jsonb, p_state jsonb, p_free text[], p_reachable text[], p_anchor jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_mode      text := p_settings->>'mode';
  v_max_lead  integer := coalesce((p_settings->>'max_lead')::integer, 3);
  v_free      text[] := (SELECT coalesce(array_agg(lower(x)), '{}') FROM unnest(coalesce(p_free, '{}')) AS x);
  v_reach     text[] := (SELECT coalesce(array_agg(lower(x)), '{}') FROM unnest(coalesce(p_reachable, '{}')) AS x);
  v_anchor    text := lower(p_anchor->>'user_id');
  v_kind      text := coalesce(p_anchor->>'kind', 'owner');
  v_strict    boolean := coalesce((p_anchor->>'strict')::boolean, false);
  v_min       integer;
  v_order     text[];
  v_rule      text;
  v_how       text := 'rule';
  v_a         record;
  v_b         record;
  v_anchor_active boolean;
BEGIN
  -- El ancla: el responsable del contacto (RR-08) o la misma persona al reagendar (RR-07).
  IF v_anchor IS NOT NULL THEN
    v_anchor_active := EXISTS (
      SELECT 1 FROM private.round_robin_parts(p_settings, p_state, v_free, v_reach) p WHERE p.uid = v_anchor
    );
    IF v_anchor_active AND v_anchor = ANY (v_free) THEN
      IF v_strict THEN
        RETURN jsonb_build_object('order', jsonb_build_array(v_anchor), 'rule', v_kind, 'how', v_kind);
      END IF;
      v_how := v_kind;
    ELSIF v_strict AND v_anchor_active AND v_anchor = ANY (v_reach) THEN
      -- Tiene horarios en la semana pero no este: este horario no se ofrece.
      RETURN jsonb_build_object('order', '[]'::jsonb, 'rule', 'none', 'how', v_kind);
    ELSIF v_strict OR v_kind = 'same_host' THEN
      -- Sin horarios propios en 7 días (o ya no participa): se reparte entre el resto.
      v_how := 'fallback';
      v_anchor := NULL;
    ELSE
      v_anchor := NULL;
    END IF;
  END IF;

  IF v_mode = 'equal' THEN
    SELECT min(p.cnt) INTO v_min FROM private.round_robin_parts(p_settings, p_state, v_free, v_reach) p WHERE p.is_reach;
    IF v_min IS NULL THEN
      SELECT min(p.cnt) INTO v_min FROM private.round_robin_parts(p_settings, p_state, v_free, v_reach) p WHERE p.is_free;
    END IF;
    SELECT coalesce(array_agg(p.uid ORDER BY p.cnt, p.priority, p.last_at NULLS FIRST, p.idx), '{}') INTO v_order
      FROM private.round_robin_parts(p_settings, p_state, v_free, v_reach) p
     WHERE p.is_free AND (p.cnt + 1 - v_min) <= v_max_lead AND p.uid IS DISTINCT FROM v_anchor;
  ELSE
    SELECT coalesce(array_agg(p.uid ORDER BY p.priority, p.last_at NULLS FIRST, p.cnt, p.idx), '{}') INTO v_order
      FROM private.round_robin_parts(p_settings, p_state, v_free, v_reach) p
     WHERE p.is_free AND p.uid IS DISTINCT FROM v_anchor;
  END IF;

  IF v_anchor IS NOT NULL THEN
    RETURN jsonb_build_object('order', to_jsonb(ARRAY[v_anchor] || v_order), 'rule', v_kind, 'how', v_how);
  END IF;

  IF coalesce(array_length(v_order, 1), 0) = 0 THEN
    RETURN jsonb_build_object('order', '[]'::jsonb, 'rule', 'none', 'how', v_how);
  ELSIF array_length(v_order, 1) = 1 THEN
    v_rule := 'only_one';
  ELSE
    SELECT * INTO v_a FROM private.round_robin_parts(p_settings, p_state, v_free, v_reach) p WHERE p.uid = v_order[1];
    SELECT * INTO v_b FROM private.round_robin_parts(p_settings, p_state, v_free, v_reach) p WHERE p.uid = v_order[2];
    IF v_mode = 'equal' THEN
      v_rule := CASE
        WHEN v_a.cnt <> v_b.cnt THEN 'fewest'
        WHEN v_a.priority <> v_b.priority THEN 'priority'
        WHEN v_a.last_at IS DISTINCT FROM v_b.last_at THEN 'longest_idle'
        ELSE 'list_order' END;
    ELSE
      v_rule := CASE
        WHEN v_a.priority <> v_b.priority THEN 'priority'
        WHEN v_a.last_at IS DISTINCT FROM v_b.last_at THEN 'longest_idle'
        WHEN v_a.cnt <> v_b.cnt THEN 'fewest'
        ELSE 'list_order' END;
    END IF;
  END IF;

  RETURN jsonb_build_object('order', to_jsonb(v_order), 'rule', v_rule, 'how', v_how);
END;
$$;
REVOKE ALL ON FUNCTION private.round_robin_order(jsonb, jsonb, text[], text[], jsonb) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 8. Lecturas y escrituras (solo el servidor, después de chequear el permiso)
-- ----------------------------------------------------------------------------

-- Las reuniones del evento que cuentan para el reparto, como filas para round_robin_state.
CREATE OR REPLACE FUNCTION private.round_robin_rows(p_event_type_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'host_user_id', b.host_user_id, 'created_at', b.created_at, 'status_group', b.status_group)), '[]'::jsonb)
    FROM public.bookings b
   WHERE b.event_type_id = p_event_type_id AND b.status_group <> 'cancelled'
$$;
REVOKE ALL ON FUNCTION private.round_robin_rows(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.round_robin_state_for(p_event_type_id uuid, p_now timestamptz DEFAULT now())
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ev record;
BEGIN
  SELECT e.round_robin, coalesce(w.timezone, 'UTC') AS tz INTO v_ev
    FROM public.event_types e JOIN public.workspaces w ON w.id = e.workspace_id
   WHERE e.id = p_event_type_id AND e.scheduling_type = 'round_robin';
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN private.round_robin_state(v_ev.round_robin, private.round_robin_rows(p_event_type_id), p_now, v_ev.tz);
END;
$$;
REVOKE ALL ON FUNCTION public.round_robin_state_for(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.round_robin_state_for(uuid, timestamptz) TO service_role;

-- Cambia las reglas, nunca la lista de participantes.
CREATE OR REPLACE FUNCTION public.set_round_robin_settings(p_event_type_id uuid, p_settings jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_current jsonb;
  v_next    jsonb;
  v_problems text[];
BEGIN
  SELECT round_robin INTO v_current FROM public.event_types
   WHERE id = p_event_type_id AND scheduling_type = 'round_robin' AND deleted_at IS NULL
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No es un evento rotatorio' USING ERRCODE = 'RR002'; END IF;

  v_next := v_current || jsonb_strip_nulls(jsonb_build_object(
    'mode', p_settings->'mode',
    'max_lead', p_settings->'max_lead',
    'period', p_settings->'period',
    'on_reschedule', p_settings->'on_reschedule',
    'existing_owner', p_settings->'existing_owner',
    'owner_role', p_settings->'owner_role'
  ));
  v_problems := public.round_robin_settings_problems(v_next);
  IF v_problems <> '{}'::text[] THEN
    RAISE EXCEPTION 'Reglas inválidas: %', array_to_string(v_problems, ', ') USING ERRCODE = 'RR005';
  END IF;

  PERFORM set_config('app.round_robin_internal', 'on', true);
  UPDATE public.event_types SET round_robin = v_next, updated_at = now() WHERE id = p_event_type_id;
  PERFORM set_config('app.round_robin_internal', '', true);
  RETURN v_next;
END;
$$;
REVOKE ALL ON FUNCTION public.set_round_robin_settings(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_round_robin_settings(uuid, jsonb) TO service_role;

-- Agrega, edita, pausa, reactiva, mueve o quita UN participante. Al agregar o reactivar
-- calcula el punto de partida (RR-05): el conteo del participante activo que menos tiene.
CREATE OR REPLACE FUNCTION public.set_round_robin_participant(
  p_event_type_id uuid, p_user_id uuid, p_action text, p_patch jsonb DEFAULT '{}'::jsonb, p_now timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ws       uuid;
  v_tz       text;
  v_current  jsonb;
  v_parts    jsonb;
  v_idx      integer;
  v_item     jsonb;
  v_state    jsonb;
  v_min      integer;
  v_real     integer;
  v_target   integer;
  v_next     jsonb;
  v_problems text[];
  v_uid      text := lower(p_user_id::text);
BEGIN
  SELECT e.workspace_id, e.round_robin, coalesce(w.timezone, 'UTC') INTO v_ws, v_current, v_tz
    FROM public.event_types e JOIN public.workspaces w ON w.id = e.workspace_id
   WHERE e.id = p_event_type_id AND e.scheduling_type = 'round_robin' AND e.deleted_at IS NULL
   FOR UPDATE OF e;
  IF NOT FOUND THEN RAISE EXCEPTION 'No es un evento rotatorio' USING ERRCODE = 'RR002'; END IF;

  v_parts := coalesce(v_current->'participants', '[]'::jsonb);
  SELECT (ordinality - 1)::integer INTO v_idx
    FROM jsonb_array_elements(v_parts) WITH ORDINALITY AS e(value, ordinality)
   WHERE lower(value->>'user_id') = v_uid;

  IF p_action = 'add' THEN
    IF v_idx IS NOT NULL THEN RAISE EXCEPTION 'Esa persona ya participa' USING ERRCODE = 'RR003'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = v_ws AND m.user_id = p_user_id) THEN
      RAISE EXCEPTION 'Esa persona no es del equipo' USING ERRCODE = 'RR006';
    END IF;
    v_item := jsonb_build_object(
      'user_id', v_uid,
      'priority', coalesce(p_patch->'priority', '5'::jsonb),
      'active', true,
      'max_per_day', coalesce(p_patch->'max_per_day', 'null'::jsonb),
      'max_per_week', coalesce(p_patch->'max_per_week', 'null'::jsonb),
      'start_bonus', 0,
      'start_bonus_at', 'null'::jsonb
    );
    v_parts := v_parts || jsonb_build_array(v_item);
    v_idx := jsonb_array_length(v_parts) - 1;
  ELSE
    IF v_idx IS NULL THEN RAISE EXCEPTION 'Esa persona no participa' USING ERRCODE = 'RR004'; END IF;
    v_item := v_parts->v_idx;
    IF p_action = 'remove' THEN
      v_parts := v_parts - v_idx;
    ELSIF p_action = 'pause' THEN
      v_parts := jsonb_set(v_parts, ARRAY[v_idx::text, 'active'], 'false'::jsonb);
    ELSIF p_action = 'resume' THEN
      v_parts := jsonb_set(v_parts, ARRAY[v_idx::text, 'active'], 'true'::jsonb);
    ELSIF p_action = 'update' THEN
      v_item := v_item || jsonb_strip_nulls(jsonb_build_object('priority', p_patch->'priority'))
        || CASE WHEN p_patch ? 'max_per_day' THEN jsonb_build_object('max_per_day', p_patch->'max_per_day') ELSE '{}'::jsonb END
        || CASE WHEN p_patch ? 'max_per_week' THEN jsonb_build_object('max_per_week', p_patch->'max_per_week') ELSE '{}'::jsonb END;
      v_parts := jsonb_set(v_parts, ARRAY[v_idx::text], v_item);
    ELSIF p_action = 'move' THEN
      v_target := greatest(0, least(coalesce((p_patch->>'index')::integer, v_idx), jsonb_array_length(v_parts) - 1));
      v_parts := v_parts - v_idx;
      SELECT coalesce(jsonb_agg(x ORDER BY o), '[]'::jsonb) INTO v_parts FROM (
        SELECT value AS x, (ordinality - 1)::numeric AS o FROM jsonb_array_elements(v_parts) WITH ORDINALITY
        UNION ALL SELECT v_item, v_target - 0.5
      ) s;
    ELSE
      RAISE EXCEPTION 'Acción desconocida: %', p_action USING ERRCODE = 'RR005';
    END IF;
  END IF;

  -- El punto de partida, al entrar o volver.
  IF p_action IN ('add', 'resume') AND NOT coalesce((v_item->>'active')::boolean AND p_action = 'resume', false) THEN
    v_state := private.round_robin_state(v_current, private.round_robin_rows(p_event_type_id), p_now, v_tz);
    SELECT min((v_state->lower(value->>'user_id')->>'count')::integer) INTO v_min
      FROM jsonb_array_elements(coalesce(v_current->'participants', '[]'::jsonb))
     WHERE (value->>'active')::boolean AND lower(value->>'user_id') <> v_uid;
    v_real := coalesce((v_state->v_uid->>'real')::integer, 0);
    IF p_action = 'add' THEN
      -- Una persona recién sumada no tiene reuniones de este evento en el estado viejo.
      SELECT count(*) INTO v_real FROM jsonb_array_elements(private.round_robin_rows(p_event_type_id)) r
       WHERE lower(r->>'host_user_id') = v_uid
         AND (r->>'created_at')::timestamptz >= private.round_robin_period_start(v_current->>'period', p_now, v_tz)
         AND (r->>'created_at')::timestamptz <= p_now;
    END IF;
    v_parts := jsonb_set(v_parts, ARRAY[v_idx::text, 'start_bonus'], to_jsonb(greatest(0, coalesce(v_min, 0) - v_real)));
    v_parts := jsonb_set(v_parts, ARRAY[v_idx::text, 'start_bonus_at'], to_jsonb(to_char(p_now AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')));
  END IF;

  v_next := jsonb_set(v_current, '{participants}', v_parts);
  v_problems := public.round_robin_settings_problems(v_next);
  IF v_problems <> '{}'::text[] THEN
    RAISE EXCEPTION 'Participante inválido: %', array_to_string(v_problems, ', ') USING ERRCODE = 'RR005';
  END IF;

  PERFORM set_config('app.round_robin_internal', 'on', true);
  UPDATE public.event_types SET round_robin = v_next, updated_at = now() WHERE id = p_event_type_id;
  PERFORM set_config('app.round_robin_internal', '', true);
  RETURN v_next;
END;
$$;
REVOKE ALL ON FUNCTION public.set_round_robin_participant(uuid, uuid, text, jsonb, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_round_robin_participant(uuid, uuid, text, jsonb, timestamptz) TO service_role;

-- ----------------------------------------------------------------------------
-- 9. La reserva de un rotatorio
--
-- Bloquea el evento (dos reservas a la vez se atienden de a una), vuelve a contar, elige
-- con round_robin_order y crea la reunión con create_booking (sin modificarla). Si la
-- base rechaza el horario por superposición (23P01), prueba con la siguiente persona.
-- Si no queda nadie, lanza 23P01. p_manual_host: la persona elegida a mano (RR-10).
-- p_booking: los parámetros de create_booking salvo anfitrión y su zona horaria.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.book_round_robin(
  p_event_type_id uuid,
  p_free uuid[],
  p_reachable uuid[],
  p_anchor jsonb,
  p_manual_host uuid,
  p_host_timezones jsonb,
  p_booking jsonb,
  p_now timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ev       record;
  v_state    jsonb;
  v_pick     jsonb;
  v_order    text[];
  v_host     text;
  v_meta     jsonb;
  v_result   jsonb;
  v_cands    jsonb;
  v_first    boolean := true;
  v_settings jsonb;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('round_robin:' || p_event_type_id::text, 0));

  SELECT e.id, e.workspace_id, e.round_robin, coalesce(w.timezone, 'UTC') AS tz INTO v_ev
    FROM public.event_types e JOIN public.workspaces w ON w.id = e.workspace_id
   WHERE e.id = p_event_type_id AND e.scheduling_type = 'round_robin' AND e.deleted_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'No es un evento rotatorio' USING ERRCODE = 'RR002'; END IF;
  v_settings := v_ev.round_robin;

  v_state := private.round_robin_state(v_settings, private.round_robin_rows(p_event_type_id), p_now, v_ev.tz);

  IF p_manual_host IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(coalesce(v_settings->'participants', '[]'::jsonb))
       WHERE lower(value->>'user_id') = lower(p_manual_host::text) AND (value->>'active')::boolean
    ) THEN
      RAISE EXCEPTION 'Esa persona no participa del evento' USING ERRCODE = 'RR004';
    END IF;
    v_pick := jsonb_build_object('order', jsonb_build_array(lower(p_manual_host::text)), 'rule', 'manual', 'how', 'manual');
  ELSE
    v_pick := private.round_robin_order(
      v_settings, v_state,
      (SELECT coalesce(array_agg(x::text), '{}') FROM unnest(coalesce(p_free, '{}')) AS x),
      (SELECT coalesce(array_agg(x::text), '{}') FROM unnest(coalesce(p_reachable, '{}')) AS x),
      p_anchor
    );
  END IF;

  SELECT coalesce(array_agg(value #>> '{}' ORDER BY ordinality), '{}') INTO v_order
    FROM jsonb_array_elements(v_pick->'order') WITH ORDINALITY;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'user_id', u,
           'count', coalesce((v_state->u->>'count')::integer, 0),
           'priority', (SELECT (value->>'priority')::integer FROM jsonb_array_elements(v_settings->'participants') WHERE lower(value->>'user_id') = u LIMIT 1)
         ) ORDER BY o), '[]'::jsonb)
    INTO v_cands
    FROM unnest(v_order) WITH ORDINALITY AS t(u, o)
   WHERE o <= 10;

  FOREACH v_host IN ARRAY v_order LOOP
    v_meta := jsonb_build_object(
      'v', 1,
      'how', v_pick->>'how',
      'rule', CASE WHEN v_first THEN v_pick->>'rule' ELSE 'next_free' END,
      'mode', v_settings->>'mode',
      'period', v_settings->>'period',
      'count', coalesce((v_state->v_host->>'count')::integer, 0),
      'priority', (SELECT (value->>'priority')::integer FROM jsonb_array_elements(v_settings->'participants') WHERE lower(value->>'user_id') = v_host LIMIT 1),
      'candidates', v_cands
    );
    BEGIN
      v_result := public.create_booking(
        (p_booking->>'workspace_id')::uuid,
        p_event_type_id,
        v_host::uuid,
        (p_booking->>'start_at')::timestamptz,
        (p_booking->>'end_at')::timestamptz,
        p_booking->>'title',
        p_booking->>'name',
        p_booking->>'email',
        p_booking->>'phone',
        p_booking->>'timezone',
        coalesce(p_host_timezones->>v_host, p_booking->>'timezone'),
        p_booking->>'location_type',
        p_booking->>'location_text',
        coalesce(p_booking->'responses', '{}'::jsonb),
        p_booking->>'origin',
        coalesce(p_booking->'utm', '{}'::jsonb),
        p_booking->>'referrer_url',
        p_booking->>'uid',
        nullif(p_booking->>'category_id', '')::uuid,
        p_booking->'category_snapshot',
        p_booking->>'contact_assignment',
        nullif(p_booking->>'created_by', '')::uuid,
        nullif(p_booking->>'contact_id', '')::uuid,
        coalesce(p_booking->'metadata', '{}'::jsonb) || jsonb_build_object('round_robin', v_meta),
        p_booking->>'landing_page'
      );
      RETURN v_result || jsonb_build_object('host_user_id', v_host, 'round_robin', v_meta);
    EXCEPTION WHEN exclusion_violation THEN
      v_first := false;
    END;
  END LOOP;

  RAISE EXCEPTION 'Ese horario se acaba de ocupar' USING ERRCODE = '23P01';
END;
$$;
REVOKE ALL ON FUNCTION public.book_round_robin(uuid, uuid[], uuid[], jsonb, uuid, jsonb, jsonb, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.book_round_robin(uuid, uuid[], uuid[], jsonb, uuid, jsonb, jsonb, timestamptz) TO service_role;

-- Las gemelas puras, para que el verify compare SQL con TypeScript.
GRANT EXECUTE ON FUNCTION private.round_robin_state(jsonb, jsonb, timestamptz, text) TO service_role;
GRANT EXECUTE ON FUNCTION private.round_robin_order(jsonb, jsonb, text[], text[], jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION private.round_robin_parts(jsonb, jsonb, text[], text[]) TO service_role;

-- ----------------------------------------------------------------------------
-- 10. Permisos: scheduling.team_events deja de estar reservado
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.ungrantable_keys()
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT ARRAY[
    'team.remove',
    'workspace.transfer'
  ]::text[]
$$;
REVOKE ALL ON FUNCTION private.ungrantable_keys() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "event_types_insert" ON public.event_types;
CREATE POLICY "event_types_insert" ON public.event_types
  FOR INSERT WITH CHECK (
    CASE WHEN owner_user_id IS NULL
      THEN public.is_workspace_member(workspace_id)
           AND (public.is_workspace_admin(workspace_id) OR public.has_permission(workspace_id, 'scheduling.team_events'))
      ELSE public.scheduling_can_manage(workspace_id, owner_user_id)
    END
  );

DROP POLICY IF EXISTS "event_types_update" ON public.event_types;
CREATE POLICY "event_types_update" ON public.event_types
  FOR UPDATE USING (
    CASE WHEN owner_user_id IS NULL
      THEN public.is_workspace_member(workspace_id)
           AND (public.is_workspace_admin(workspace_id) OR public.has_permission(workspace_id, 'scheduling.team_events'))
      ELSE public.scheduling_can_manage(workspace_id, owner_user_id)
    END
  )
  WITH CHECK (
    CASE WHEN owner_user_id IS NULL
      THEN public.is_workspace_member(workspace_id)
           AND (public.is_workspace_admin(workspace_id) OR public.has_permission(workspace_id, 'scheduling.team_events'))
      ELSE public.scheduling_can_manage(workspace_id, owner_user_id)
    END
  );
