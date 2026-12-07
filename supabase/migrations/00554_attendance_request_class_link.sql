-- 00554: un pedido de asistencia del portal queda vinculado a su clase.
--
-- El pedido lo crea `app_servicio_portal.portal_attendance_request` (vive en el repo del portal): es una TAREA con
-- source = 'cx' y source_ref = 'portal_att:<clase>:<AAAA-MM-DD>'. Esa función no completa `tasks.live_session_id` ni
-- `tasks.live_session_on` (00537), así que la tarea no sabía de qué clase era: no aparecía vinculada en Tareas.
--
-- Este trigger, sobre la tarea y sin tocar la función del portal, completa las dos columnas desde el source_ref, solo
-- si la sesión existe y es del MISMO negocio que la tarea. Nunca tumba el alta: el cálculo va en un bloque con
-- EXCEPTION WHEN OTHERS y recién afuera se asigna. Una tarea que ya trae su clase no se pisa.
--
-- Al final, el backfill de los pedidos que ya existen (con el mismo chequeo). No cambia el estado de ninguna tarea.
--
-- Numeración: se escribió y se aplicó como 00553 en paralelo con `00553_dashboard_general` (otra sesión, 12 segundos
-- después). Se renumeró a 00554 en el repo; en el registro de Supabase es la versión `20261207015840`.
--
-- Aditiva e idempotente; puede ir antes o después de desplegar el código (el panel de la clase lee los pedidos por su
-- source_ref, no por estas columnas).

CREATE OR REPLACE FUNCTION private.link_attendance_request_task()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_parts text[];
  v_session uuid;
  v_on date;
BEGIN
  IF NEW.live_session_id IS NOT NULL OR NEW.live_session_on IS NOT NULL THEN
    RETURN NEW;
  END IF;
  BEGIN
    v_parts := regexp_match(
      COALESCE(NEW.source_ref, ''),
      '^portal_att:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}):([0-9]{4}-[0-9]{2}-[0-9]{2})$'
    );
    IF v_parts IS NOT NULL THEN
      SELECT ls.id, v_parts[2]::date INTO v_session, v_on
        FROM app_servicio.live_sessions ls
       WHERE ls.id = v_parts[1]::uuid AND ls.workspace_id = NEW.workspace_id;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'link_attendance_request_task: %', SQLERRM;
    v_session := NULL;
    v_on := NULL;
  END;
  IF v_session IS NOT NULL AND v_on IS NOT NULL THEN
    NEW.live_session_id := v_session;
    NEW.live_session_on := v_on;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.link_attendance_request_task() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tasks_attendance_request_link ON public.tasks;
CREATE TRIGGER tasks_attendance_request_link
  BEFORE INSERT ON public.tasks
  FOR EACH ROW
  WHEN (NEW.source = 'cx' AND NEW.source_ref LIKE 'portal\_att:%')
  EXECUTE FUNCTION private.link_attendance_request_task();

-- Backfill: los pedidos que ya existen, con la misma regla (misma sesión, mismo negocio, sin pisar uno ya vinculado).
DO $$
BEGIN
  IF to_regclass('app_servicio.live_sessions') IS NULL THEN
    RETURN;
  END IF;
  UPDATE public.tasks t
     SET live_session_id = ls.id,
         live_session_on = (m.parts)[2]::date
    FROM (
      SELECT x.id,
             regexp_match(
               x.source_ref,
               '^portal_att:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}):([0-9]{4}-[0-9]{2}-[0-9]{2})$'
             ) AS parts
        FROM public.tasks x
       WHERE x.source = 'cx'
         AND x.source_ref LIKE 'portal\_att:%'
         AND x.live_session_id IS NULL
         AND x.live_session_on IS NULL
    ) m
    JOIN app_servicio.live_sessions ls ON ls.id = (m.parts)[1]::uuid
   WHERE t.id = m.id
     AND m.parts IS NOT NULL
     AND ls.workspace_id = t.workspace_id;
END;
$$;
