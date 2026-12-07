-- 00552: un aviso apenas un alumno pide asistencia desde el portal.
--
-- El pedido lo crea `app_servicio_portal.portal_attendance_request` (vive en el repo del portal): es una TAREA con
-- source = 'cx' y source_ref = 'portal_att:<clase>:<AAAA-MM-DD>', a cargo del anfitrión de la clase o del
-- responsable del servicio. Hasta acá nadie se enteraba hasta el día siguiente, cuando la tarea vencía.
--
-- Este trigger, sobre la tarea y sin tocar la función del portal, deja un aviso `attendance_requested` para quien
-- tiene la tarea a cargo (sin nadie a cargo, va a Owner y Admin, como los demás avisos sin destinatario). Desde
-- Notificaciones se confirma o se rechaza (`lib/actions/attendance-requests.ts`).
--
-- Nunca tumba el alta de la tarea: todo va en EXCEPTION WHEN OTHERS. Aditiva e idempotente; puede ir antes o
-- después de desplegar el código (sin el código, el aviso se ve igual, solo que sin los botones).

CREATE OR REPLACE FUNCTION private.notify_attendance_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name text;
  v_class text;
  v_pos int;
BEGIN
  BEGIN
    SELECT NULLIF(btrim(c.display_name), '') INTO v_name
      FROM public.contacts c
     WHERE c.id = NEW.contact_id AND c.workspace_id = NEW.workspace_id;

    -- El título de la tarea es «Pedido de asistencia: <alumno> · <clase> (DD/MM)»: el cuerpo es lo que va después del «·».
    v_pos := position(' · ' IN COALESCE(NEW.title, ''));
    v_class := CASE WHEN v_pos > 0 THEN NULLIF(btrim(substring(NEW.title FROM v_pos + 3)), '') END;

    INSERT INTO public.notifications (workspace_id, type, title, body, entity_type, entity_id, metadata, recipient_id)
    VALUES (
      NEW.workspace_id,
      'attendance_requested',
      'Pedido de asistencia de ' || COALESCE(v_name, 'un alumno'),
      COALESCE(v_class, 'Una clase que ya pasó') || '. Confirmalo o rechazalo desde acá.',
      'task',
      NEW.id,
      jsonb_build_object('task_id', NEW.id, 'contact_id', NEW.contact_id, 'service_id', NEW.service_id),
      NEW.owner_id
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notify_attendance_request: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.notify_attendance_request() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tasks_attendance_request_notify ON public.tasks;
CREATE TRIGGER tasks_attendance_request_notify
  AFTER INSERT ON public.tasks
  FOR EACH ROW
  WHEN (NEW.source = 'cx' AND NEW.source_ref LIKE 'portal\_att:%')
  EXECUTE FUNCTION private.notify_attendance_request();
