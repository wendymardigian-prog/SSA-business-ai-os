-- 00540 · Formularios: «Después de enviar» según las respuestas (30/11/2026).
--
-- Aditiva e idempotente, sin DROP de datos. Va ANTES de desplegar el código: el envío y Respuestas leen
-- form_versions.success, forms.success_alerts y form_submissions.number/outcome.
--
-- 1. `form_submissions.number`: número correlativo de cada respuesta POR NEGOCIO (1, 2, 3…). Lo asigna un trigger
--    BEFORE INSERT con un contador por workspace (`form_submission_counters`, solo el servidor); no se puede cambiar.
--    Las respuestas viejas se numeran por `created_at`. `submit_form_response` NO se toca (el trigger va aparte).
--    Va en el link a la agenda como `rid`. Como se puede adivinar, la reunión solo se une a la respuesta si es del
--    MISMO contacto (lo comprueba el servidor, `lib/forms/booking-link.ts`).
-- 2. `form_submissions.outcome`: qué camino tomó y el link final que se generó (lo escribe el servidor al enviar).
-- 3. `form_versions.success`: el final se congela al publicar, como las preguntas. `publish_form_version` lo copia y
--    cuenta como cambio; `form_versions_protect_published` también lo protege. Una versión vieja (NULL) sigue con
--    `forms.success`.
-- 4. `bookings.form_submission_id`: la respuesta de la que viene una reunión (link con `rid`). `create_booking` NO se
--    toca: lo escribe el servidor después de crear la reunión.
-- 5. `forms.success_alerts`: qué caminos con «Destino roto» ya avisaron (una sola vez hasta que se arregle).
--
-- Las dos funciones que se redefinen se leyeron de la base antes de escribir esta migración (pg_get_functiondef,
-- 30/11/2026) y coincidían con la 00152 y la 00177. Definiciones vigentes hasta esta migración, para volver atrás:
--
-- ── publish_form_version (antes de la 00540) ──
-- CREATE OR REPLACE FUNCTION public.publish_form_version(p_form_id uuid, p_actor uuid)
--  RETURNS jsonb
--  LANGUAGE plpgsql
--  SECURITY DEFINER
--  SET search_path TO ''
-- AS $function$
-- DECLARE
--   v_form     public.forms%ROWTYPE;
--   v_current  public.form_versions%ROWTYPE;
--   v_def      jsonb;
--   v_text     text;
--   v_sha      text;
--   v_number   integer;
--   v_version_id uuid;
-- BEGIN
--   SELECT * INTO v_form FROM public.forms WHERE id = p_form_id FOR UPDATE;
--   IF NOT FOUND THEN
--     RAISE EXCEPTION 'El formulario no existe' USING ERRCODE = 'no_data_found';
--   END IF;
--
--   -- Lo que se congela: la definicion sin el texto del contrato (que va en su columna).
--   v_def := v_form.draft_definition - 'contractText';
--   IF v_form.type = 'contract' THEN
--     v_text := v_form.draft_definition ->> 'contractText';
--     IF v_text IS NULL OR btrim(v_text) = '' THEN
--       RAISE EXCEPTION 'El contrato no tiene texto' USING ERRCODE = 'check_violation';
--     END IF;
--     v_sha := encode(sha256(convert_to(v_text, 'UTF8')), 'hex');
--   END IF;
--
--   IF v_form.current_version_id IS NOT NULL THEN
--     SELECT * INTO v_current FROM public.form_versions WHERE id = v_form.current_version_id;
--     IF FOUND AND v_current.definition = v_def AND v_current.contract_text IS NOT DISTINCT FROM v_text THEN
--       -- Sin cambios: no hay version nueva. Si estaba pausado o en borrador, vuelve a publicarse.
--       IF v_form.status <> 'published' THEN
--         UPDATE public.forms
--            SET status = 'published', published_at = now(), updated_by = p_actor
--          WHERE id = p_form_id;
--       END IF;
--       RETURN jsonb_build_object(
--         'changed', false,
--         'version_id', v_current.id,
--         'version_number', v_current.version_number
--       );
--     END IF;
--   END IF;
--
--   SELECT COALESCE(max(version_number), 0) + 1 INTO v_number
--   FROM public.form_versions WHERE form_id = p_form_id;
--
--   INSERT INTO public.form_versions
--     (workspace_id, form_id, version_number, definition, contract_text, contract_text_sha256, published_by)
--   VALUES
--     (v_form.workspace_id, p_form_id, v_number, v_def, v_text, v_sha, p_actor)
--   RETURNING id INTO v_version_id;
--
--   UPDATE public.forms
--      SET current_version_id = v_version_id,
--          status = 'published',
--          published_at = now(),
--          updated_by = p_actor
--    WHERE id = p_form_id;
--
--   INSERT INTO public.audit_log (workspace_id, entity_type, entity_id, action, metadata, performed_by, actor_type)
--   VALUES (
--     v_form.workspace_id, 'form', p_form_id, 'form.published',
--     jsonb_build_object('version_number', v_number, 'version_id', v_version_id),
--     p_actor,
--     'user'
--   );
--
--   RETURN jsonb_build_object('changed', true, 'version_id', v_version_id, 'version_number', v_number);
-- END;
-- $function$
--
-- ── form_versions_protect_published (antes de la 00540) ──
-- CREATE OR REPLACE FUNCTION public.form_versions_protect_published()
--  RETURNS trigger
--  LANGUAGE plpgsql
--  SET search_path TO ''
-- AS $function$
-- BEGIN
--   IF NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
--      OR NEW.form_id IS DISTINCT FROM OLD.form_id
--      OR NEW.version_number IS DISTINCT FROM OLD.version_number
--      OR NEW.definition IS DISTINCT FROM OLD.definition
--      OR NEW.contract_text IS DISTINCT FROM OLD.contract_text
--      OR NEW.contract_text_sha256 IS DISTINCT FROM OLD.contract_text_sha256
--      OR NEW.published_at IS DISTINCT FROM OLD.published_at
--      -- Una persona a NULL es el ON DELETE SET NULL de la clave foranea: se deja pasar.
--      OR (NEW.published_by IS DISTINCT FROM OLD.published_by AND NEW.published_by IS NOT NULL) THEN
--     RAISE EXCEPTION 'Una version publicada no se puede cambiar' USING ERRCODE = 'restrict_violation';
--   END IF;
--   RETURN NEW;
-- END;
-- $function$
--

-- ── 1 · número de respuesta ──────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.form_submissions ADD COLUMN IF NOT EXISTS number bigint NULL;

CREATE TABLE IF NOT EXISTS public.form_submission_counters (
  workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
  last_number  bigint NOT NULL DEFAULT 0 CHECK (last_number >= 0),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.form_submission_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.form_submission_counters FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.form_submission_counters TO service_role;
COMMENT ON TABLE public.form_submission_counters IS
  'Último número de respuesta de formulario asignado en cada negocio. Solo lo escribe el trigger de form_submissions (00540).';

-- Las respuestas que ya existen: 1, 2, 3… por negocio, en el orden en que llegaron. Solo las que no tienen número.
WITH numbered AS (
  SELECT s.id,
         COALESCE((SELECT max(x.number) FROM public.form_submissions x WHERE x.workspace_id = s.workspace_id), 0)
           + row_number() OVER (PARTITION BY s.workspace_id ORDER BY s.created_at, s.id) AS n
  FROM public.form_submissions s
  WHERE s.number IS NULL
)
UPDATE public.form_submissions f SET number = numbered.n FROM numbered WHERE f.id = numbered.id;

INSERT INTO public.form_submission_counters AS c (workspace_id, last_number)
SELECT workspace_id, max(number) FROM public.form_submissions GROUP BY workspace_id
ON CONFLICT (workspace_id) DO UPDATE SET last_number = GREATEST(c.last_number, EXCLUDED.last_number), updated_at = now();

CREATE OR REPLACE FUNCTION public.form_submissions_assign_number()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Siempre lo pone la base: nunca un número que venga de quien inserta.
    INSERT INTO public.form_submission_counters AS c (workspace_id, last_number)
    VALUES (NEW.workspace_id, 1)
    ON CONFLICT (workspace_id) DO UPDATE SET last_number = c.last_number + 1, updated_at = now()
    RETURNING c.last_number INTO NEW.number;
  ELSIF NEW.number IS DISTINCT FROM OLD.number THEN
    NEW.number := OLD.number;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.form_submissions_assign_number() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS form_submissions_number ON public.form_submissions;
CREATE TRIGGER form_submissions_number
  BEFORE INSERT OR UPDATE OF number ON public.form_submissions
  FOR EACH ROW EXECUTE FUNCTION public.form_submissions_assign_number();

ALTER TABLE public.form_submissions ALTER COLUMN number SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_form_submissions_workspace_number ON public.form_submissions (workspace_id, number);
COMMENT ON COLUMN public.form_submissions.number IS
  'Número de respuesta, correlativo por negocio. Lo asigna el trigger form_submissions_number y no cambia. Va en el link a la agenda como rid. 00540.';

-- ── 2 · qué camino tomó ──────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.form_submissions ADD COLUMN IF NOT EXISTS outcome jsonb NULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'form_submissions_outcome_check') THEN
    ALTER TABLE public.form_submissions ADD CONSTRAINT form_submissions_outcome_check
      CHECK (outcome IS NULL OR jsonb_typeof(outcome) = 'object');
  END IF;
END $$;
COMMENT ON COLUMN public.form_submissions.outcome IS
  'Lo que vio la persona al enviar: {path:{id,name}|null, kind:message|page, url?, broken?}. Lo escribe el servidor. 00540.';

-- ── 3 · el final se congela al publicar ──────────────────────────────────────────────────────────────────────────
ALTER TABLE public.form_versions ADD COLUMN IF NOT EXISTS success jsonb NULL;
COMMENT ON COLUMN public.form_versions.success IS
  'El «Después de enviar» publicado con esta versión (copia de forms.success). NULL en las versiones anteriores a la 00540: usan forms.success.';

CREATE OR REPLACE FUNCTION public.form_versions_protect_published()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
BEGIN
  IF NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
     OR NEW.form_id IS DISTINCT FROM OLD.form_id
     OR NEW.version_number IS DISTINCT FROM OLD.version_number
     OR NEW.definition IS DISTINCT FROM OLD.definition
     OR NEW.contract_text IS DISTINCT FROM OLD.contract_text
     OR NEW.contract_text_sha256 IS DISTINCT FROM OLD.contract_text_sha256
     OR NEW.published_at IS DISTINCT FROM OLD.published_at
     OR NEW.success IS DISTINCT FROM OLD.success
     -- Una persona a NULL es el ON DELETE SET NULL de la clave foranea: se deja pasar.
     OR (NEW.published_by IS DISTINCT FROM OLD.published_by AND NEW.published_by IS NOT NULL) THEN
    RAISE EXCEPTION 'Una version publicada no se puede cambiar' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.publish_form_version(p_form_id uuid, p_actor uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_form     public.forms%ROWTYPE;
  v_current  public.form_versions%ROWTYPE;
  v_def      jsonb;
  v_text     text;
  v_sha      text;
  v_number   integer;
  v_version_id uuid;
BEGIN
  SELECT * INTO v_form FROM public.forms WHERE id = p_form_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El formulario no existe' USING ERRCODE = 'no_data_found';
  END IF;

  -- Lo que se congela: la definicion sin el texto del contrato (que va en su columna).
  v_def := v_form.draft_definition - 'contractText';
  IF v_form.type = 'contract' THEN
    v_text := v_form.draft_definition ->> 'contractText';
    IF v_text IS NULL OR btrim(v_text) = '' THEN
      RAISE EXCEPTION 'El contrato no tiene texto' USING ERRCODE = 'check_violation';
    END IF;
    v_sha := encode(sha256(convert_to(v_text, 'UTF8')), 'hex');
  END IF;

  IF v_form.current_version_id IS NOT NULL THEN
    SELECT * INTO v_current FROM public.form_versions WHERE id = v_form.current_version_id;
    -- 00540: el final también cuenta. Una versión anterior (success NULL) usa el de forms: igual a lo vigente.
    IF FOUND AND v_current.definition = v_def AND v_current.contract_text IS NOT DISTINCT FROM v_text
       AND COALESCE(v_current.success, v_form.success) IS NOT DISTINCT FROM v_form.success THEN
      -- Sin cambios: no hay version nueva. Si estaba pausado o en borrador, vuelve a publicarse.
      IF v_form.status <> 'published' THEN
        UPDATE public.forms
           SET status = 'published', published_at = now(), updated_by = p_actor
         WHERE id = p_form_id;
      END IF;
      RETURN jsonb_build_object(
        'changed', false,
        'version_id', v_current.id,
        'version_number', v_current.version_number
      );
    END IF;
  END IF;

  SELECT COALESCE(max(version_number), 0) + 1 INTO v_number
  FROM public.form_versions WHERE form_id = p_form_id;

  INSERT INTO public.form_versions
    (workspace_id, form_id, version_number, definition, contract_text, contract_text_sha256, published_by, success)
  VALUES
    (v_form.workspace_id, p_form_id, v_number, v_def, v_text, v_sha, p_actor, v_form.success)
  RETURNING id INTO v_version_id;

  UPDATE public.forms
     SET current_version_id = v_version_id,
         status = 'published',
         published_at = now(),
         updated_by = p_actor
   WHERE id = p_form_id;

  INSERT INTO public.audit_log (workspace_id, entity_type, entity_id, action, metadata, performed_by, actor_type)
  VALUES (
    v_form.workspace_id, 'form', p_form_id, 'form.published',
    jsonb_build_object('version_number', v_number, 'version_id', v_version_id),
    p_actor,
    'user'
  );

  RETURN jsonb_build_object('changed', true, 'version_id', v_version_id, 'version_number', v_number);
END;
$$;

REVOKE ALL ON FUNCTION public.publish_form_version(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.publish_form_version(uuid, uuid) TO service_role;

-- ── 4 · la reunión que viene de una respuesta ────────────────────────────────────────────────────────────────────
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS form_submission_id uuid NULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bookings_form_submission_id_fkey') THEN
    ALTER TABLE public.bookings ADD CONSTRAINT bookings_form_submission_id_fkey
      FOREIGN KEY (form_submission_id) REFERENCES public.form_submissions(id) ON DELETE SET NULL;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_bookings_form_submission ON public.bookings (form_submission_id)
  WHERE form_submission_id IS NOT NULL;
COMMENT ON COLUMN public.bookings.form_submission_id IS
  'La respuesta de formulario de la que viene la reunión (link con rid). Solo si es del mismo contacto. Lo escribe el servidor después de create_booking. 00540.';

-- ── 5 · avisos de «Destino roto» ya dados ────────────────────────────────────────────────────────────────────────
ALTER TABLE public.forms ADD COLUMN IF NOT EXISTS success_alerts jsonb NOT NULL DEFAULT '{}'::jsonb;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'forms_success_alerts_check') THEN
    ALTER TABLE public.forms ADD CONSTRAINT forms_success_alerts_check CHECK (jsonb_typeof(success_alerts) = 'object');
  END IF;
END $$;
COMMENT ON COLUMN public.forms.success_alerts IS
  'Caminos con «Destino roto» que ya avisaron: {<id del camino o "fallback">: <id del evento>}. Se limpia cuando el camino vuelve a estar bien. 00540.';
