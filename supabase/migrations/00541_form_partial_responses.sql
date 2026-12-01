-- ============================================================================
-- 00541 — Formularios de varios pasos y respuestas parciales (1/12/2026)
--
-- Qué suma:
--   1. `forms.partial_settings` (jsonb, DEFAULT literal): cuántos minutos sin actividad hacen que un formulario
--      empezado cuente como «sin terminar» (`abandonAfterMinutes`: 15, 30, 60, 120 o 1440; por defecto 30).
--   2. `form_partial_responses`: lo que alguien va completando ANTES de enviar, una fila por visita
--      (`form_id`, `session_id`). Vive APARTE de `form_submissions` a propósito: así no consume el número de
--      respuesta (00540), no dispara los triggers de Servicios ni de puntos y no cuenta en ninguna cifra.
--      Escribe SOLO el servidor (el endpoint público y el job de abandono); `authenticated` solo lee, con
--      `can_see_form_partial` (misma regla que `can_see_form_submission`).
--   3. `get_public_form` devuelve además `design.layout` ('list' | 'steps') y `design.welcome` (la pantalla de
--      inicio: prendida o no, el texto del botón y la RUTA de la imagen en el bucket público `brand-assets`;
--      `loadPublicFormData` la cambia por su URL). La definición vieja (00243, igual a la de la base el 1/12/2026)
--      está entera abajo, en este mismo comentario.
--   4. CHECK de `triggers.type` + `form_abandoned` («Formulario sin terminar»), armado con la lista que la base
--      tenía el 1/12/2026 (`pg_get_constraintdef`), sin sacar nada.
--   5. Fusión de contactos: `contacts_form_partials_on_merge` reapunta `form_partial_responses.contact_id` al
--      borrar el duplicado con `metadata.merged_into` (patrón de la 00320; `merge_contacts` NO se reescribe).
--   6. Métricas de abandono por pregunta: cada visita guarda qué preguntas VIO (`seen_fields`) y cuáles COMPLETÓ
--      (`answered_fields`), y `form_question_funnel` las cuenta por pregunta (SECURITY DEFINER: mira
--      `can_view_forms` y devuelve solo cuentas, nunca respuestas).
--   Las incompletas NO se borran nunca (decisión de producto, 1/12/2026): no hay limpieza automática.
--
-- Aditiva. Va ANTES de desplegar el código (la página pública y el endpoint la leen).
--
-- Cómo volver atrás:
--   DROP FUNCTION IF EXISTS public.form_question_funnel(uuid, timestamptz, timestamptz);
--   DROP TRIGGER IF EXISTS contacts_form_partials_on_merge ON public.contacts;
--   DROP FUNCTION IF EXISTS public.contacts_form_partials_on_merge();
--   DROP TABLE IF EXISTS public.form_partial_responses;      -- borra las incompletas (hacer respaldo antes)
--   DROP FUNCTION IF EXISTS public.can_see_form_partial(public.form_partial_responses);
--   ALTER TABLE public.forms DROP COLUMN IF EXISTS partial_settings;
--   -- y volver a correr el CREATE OR REPLACE de get_public_form de la 00243 y el CHECK sin 'form_abandoned'.
-- Riesgo: bajo.
--
-- get_public_form ANTERIOR (00243), tal cual estaba en la base:
--
--   CREATE OR REPLACE FUNCTION public.get_public_form(p_slug text)
--    RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
--   AS $function$
--   DECLARE
--     v_form    public.forms%ROWTYPE;
--     v_version public.form_versions%ROWTYPE;
--     v_fields  jsonb;
--   BEGIN
--     IF p_slug IS NULL OR p_slug = '' THEN
--       RETURN jsonb_build_object('status', 'unavailable');
--     END IF;
--     SELECT * INTO v_form FROM public.forms f
--     WHERE lower(f.slug) = lower(p_slug) AND f.status = 'published' AND f.current_version_id IS NOT NULL AND f.type <> 'eod';
--     IF NOT FOUND THEN RETURN jsonb_build_object('status', 'unavailable'); END IF;
--     SELECT * INTO v_version FROM public.form_versions WHERE id = v_form.current_version_id;
--     IF NOT FOUND THEN RETURN jsonb_build_object('status', 'unavailable'); END IF;
--     SELECT COALESCE(jsonb_agg(x.pf ORDER BY x.ord), '[]'::jsonb) INTO v_fields
--     FROM (
--       SELECT t.ord,
--         CASE
--           WHEN t.field ->> 'type' = 'hidden' THEN
--             CASE WHEN t.field -> 'hidden' ->> 'source' IN ('url_param', 'attribution') THEN
--               jsonb_build_object('key', t.field -> 'key', 'type', 'hidden',
--                 'hidden', jsonb_strip_nulls(jsonb_build_object('source', t.field -> 'hidden' -> 'source', 'param', t.field -> 'hidden' -> 'param')))
--             ELSE NULL END
--           ELSE
--             jsonb_strip_nulls(jsonb_build_object(
--               'key', t.field -> 'key', 'type', t.field -> 'type', 'label', t.field -> 'label', 'help', t.field -> 'help',
--               'placeholder', t.field -> 'placeholder', 'required', t.field -> 'required', 'options', t.field -> 'options',
--               'min', t.field -> 'min', 'max', t.field -> 'max', 'file', t.field -> 'file', 'consentText', t.field -> 'consentText',
--               'visibility', t.field -> 'visibility', 'prefill', t.field -> 'prefill', 'social', t.field -> 'social'))
--         END AS pf
--       FROM jsonb_array_elements(COALESCE(v_version.definition -> 'fields', '[]'::jsonb)) WITH ORDINALITY AS t(field, ord)
--     ) x
--     WHERE x.pf IS NOT NULL;
--     RETURN jsonb_build_object(
--       'status', 'available', 'slug', v_form.slug, 'type', v_form.type, 'version_id', v_version.id,
--       'design', jsonb_strip_nulls(jsonb_build_object(
--         'title', v_form.design -> 'title', 'intro', v_form.design -> 'intro',
--         'submitLabel', v_form.design -> 'submitLabel', 'showLogo', v_form.design -> 'showLogo')),
--       'fields', v_fields,
--       'contract', CASE WHEN v_form.type = 'contract' THEN jsonb_build_object(
--           'text', v_version.contract_text, 'version_number', v_version.version_number,
--           'title', v_form.contract_config -> 'title', 'accept_label', v_form.contract_config -> 'acceptLabel',
--           'mode', CASE WHEN v_form.contract_config ->> 'mode' = 'contract' THEN 'contract' ELSE 'terms' END,
--           'business_signer', CASE
--             WHEN v_form.contract_config ->> 'mode' = 'contract'
--                  AND v_form.contract_config -> 'businessSigner' -> 'enabled' = 'true'::jsonb
--                  AND COALESCE(v_form.contract_config -> 'businessSigner' ->> 'signaturePath', '') <> ''
--             THEN jsonb_build_object('name', v_form.contract_config -> 'businessSigner' -> 'name',
--                    'role', v_form.contract_config -> 'businessSigner' -> 'role',
--                    'signature_path', v_form.contract_config -> 'businessSigner' -> 'signaturePath')
--             ELSE NULL END)
--         ELSE NULL END,
--       'signature_required', CASE WHEN v_form.type = 'contract'
--         THEN COALESCE((v_form.contract_config ->> 'signatureRequired')::boolean, true) ELSE false END,
--       'survey', CASE WHEN v_form.type = 'survey'
--         THEN jsonb_build_object('scoreFieldKey', v_form.survey_config -> 'scoreFieldKey') ELSE NULL END
--     );
--   END;
--   $function$
-- ============================================================================

-- ─── 1. Configuración del abandono ──────────────────────────────────────────
-- Un DEFAULT de columna se evalúa con los permisos de quien inserta: siempre un literal (ver 00248).
ALTER TABLE public.forms ADD COLUMN IF NOT EXISTS partial_settings jsonb NOT NULL DEFAULT '{"abandonAfterMinutes": 30}'::jsonb;

COMMENT ON COLUMN public.forms.partial_settings IS
  'Respuestas parciales (00541): abandonAfterMinutes (15|30|60|120|1440) = cuánto sin actividad para contar como «sin terminar». Lo lee lib/forms/partial-settings.ts.';

-- ─── 2. Las respuestas parciales ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.form_partial_responses (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id      uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  form_id           uuid NOT NULL REFERENCES public.forms(id) ON DELETE CASCADE,
  form_version_id   uuid REFERENCES public.form_versions(id) ON DELETE SET NULL,
  -- La visita: un uuid que el navegador guarda en su `localStorage` (nunca sale de otro lado).
  session_id        uuid NOT NULL,
  -- Con etiqueta, igual que `form_submissions.answers`: { <key>: { label, type, value } }. Sin archivos ni firmas.
  answers           jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_field_key    text,
  -- Métricas por pregunta: las claves que la visita vio y las que completó (sin valores).
  seen_fields       text[] NOT NULL DEFAULT '{}',
  answered_fields   text[] NOT NULL DEFAULT '{}',
  step_index        integer,
  answered_count    integer NOT NULL DEFAULT 0,
  attribution       jsonb NOT NULL DEFAULT '{}'::jsonb,
  meta              jsonb NOT NULL DEFAULT '{}'::jsonb,
  status            text NOT NULL DEFAULT 'in_progress',
  contact_id        uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  contact_created   boolean NOT NULL DEFAULT false,
  -- El evento «Formulario sin terminar» que disparó: al terminar, se cancelan las automatizaciones que arrancó.
  abandon_event_id  uuid,
  submission_id     uuid REFERENCES public.form_submissions(id) ON DELETE SET NULL,
  abandoned_at      timestamptz,
  completed_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'form_partial_responses_status_check') THEN
    ALTER TABLE public.form_partial_responses
      ADD CONSTRAINT form_partial_responses_status_check CHECK (status IN ('in_progress', 'abandoned', 'completed'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'form_partial_responses_answers_size') THEN
    -- Tope de tamaño: el endpoint ya corta en 64 KB; acá es la red de seguridad.
    ALTER TABLE public.form_partial_responses
      ADD CONSTRAINT form_partial_responses_answers_size CHECK (pg_column_size(answers) <= 131072);
  END IF;
END $$;

-- El upsert del endpoint apunta a este índice: NO es parcial (PostgREST no le puede apuntar `on_conflict` a uno parcial).
CREATE UNIQUE INDEX IF NOT EXISTS uq_form_partial_responses_session ON public.form_partial_responses (form_id, session_id);
CREATE INDEX IF NOT EXISTS idx_form_partial_responses_list ON public.form_partial_responses (form_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_form_partial_responses_contact ON public.form_partial_responses (contact_id) WHERE contact_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_form_partial_responses_created ON public.form_partial_responses (form_id, created_at);

COMMENT ON TABLE public.form_partial_responses IS
  'Respuestas sin enviar (00541): una fila por visita. Escribe solo el servidor; se ve con can_see_form_partial. Las enviadas siguen en form_submissions.';

-- Quién puede ver una incompleta: lo mismo que una respuesta enviada. True o false, nunca NULL.
CREATE OR REPLACE FUNCTION public.can_see_form_partial(p public.form_partial_responses)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT COALESCE(
    public.is_workspace_admin(p.workspace_id)
    OR (
      public.can_view_forms(p.workspace_id)
      AND p.contact_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.contacts ct
        WHERE ct.id = p.contact_id AND public.can_see_contact(ct)
      )
    ),
    false
  );
$function$;

REVOKE ALL ON FUNCTION public.can_see_form_partial(public.form_partial_responses) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_see_form_partial(public.form_partial_responses) TO authenticated, service_role;

ALTER TABLE public.form_partial_responses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS form_partial_responses_select ON public.form_partial_responses;
CREATE POLICY form_partial_responses_select ON public.form_partial_responses
  FOR SELECT TO authenticated
  USING (public.can_see_form_partial(form_partial_responses));

-- Sin políticas de escritura: escribe el servidor con el cliente de servicio.
REVOKE ALL ON TABLE public.form_partial_responses FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.form_partial_responses TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.form_partial_responses TO service_role;

-- ─── 3. get_public_form con la presentación ─────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_public_form(p_slug text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_form    public.forms%ROWTYPE;
  v_version public.form_versions%ROWTYPE;
  v_fields  jsonb;
BEGIN
  IF p_slug IS NULL OR p_slug = '' THEN
    RETURN jsonb_build_object('status', 'unavailable');
  END IF;

  SELECT * INTO v_form
  FROM public.forms f
  WHERE lower(f.slug) = lower(p_slug)
    AND f.status = 'published'
    AND f.current_version_id IS NOT NULL
    -- Un reporte de fin de dia no tiene pagina publica (00179): se completa con la sesion iniciada.
    AND f.type <> 'eod';

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'unavailable');
  END IF;

  SELECT * INTO v_version FROM public.form_versions WHERE id = v_form.current_version_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'unavailable');
  END IF;

  -- Los campos, uno por uno, con lista blanca. Un oculto `fixed` no sale.
  SELECT COALESCE(jsonb_agg(x.pf ORDER BY x.ord), '[]'::jsonb) INTO v_fields
  FROM (
    SELECT
      t.ord,
      CASE
        WHEN t.field ->> 'type' = 'hidden' THEN
          CASE
            WHEN t.field -> 'hidden' ->> 'source' IN ('url_param', 'attribution') THEN
              jsonb_build_object(
                'key', t.field -> 'key',
                'type', 'hidden',
                'hidden', jsonb_strip_nulls(jsonb_build_object(
                  'source', t.field -> 'hidden' -> 'source',
                  'param', t.field -> 'hidden' -> 'param'
                ))
              )
            ELSE NULL
          END
        ELSE
          jsonb_strip_nulls(jsonb_build_object(
            'key', t.field -> 'key',
            'type', t.field -> 'type',
            'label', t.field -> 'label',
            'help', t.field -> 'help',
            'placeholder', t.field -> 'placeholder',
            'required', t.field -> 'required',
            'options', t.field -> 'options',
            'min', t.field -> 'min',
            'max', t.field -> 'max',
            'file', t.field -> 'file',
            'consentText', t.field -> 'consentText',
            'visibility', t.field -> 'visibility',
            'prefill', t.field -> 'prefill',
            'social', t.field -> 'social'
          ))
      END AS pf
    FROM jsonb_array_elements(COALESCE(v_version.definition -> 'fields', '[]'::jsonb))
         WITH ORDINALITY AS t(field, ord)
  ) x
  WHERE x.pf IS NOT NULL;

  RETURN jsonb_build_object(
    'status', 'available',
    'slug', v_form.slug,
    'type', v_form.type,
    'version_id', v_version.id,
    'design', jsonb_strip_nulls(jsonb_build_object(
      'title', v_form.design -> 'title',
      'intro', v_form.design -> 'intro',
      'submitLabel', v_form.design -> 'submitLabel',
      'showLogo', v_form.design -> 'showLogo',
      -- 00541: el formato y la pantalla de inicio. Solo valores conocidos; la imagen como ruta del bucket público.
      'layout', CASE WHEN v_form.design ->> 'layout' = 'steps' THEN 'steps' ELSE NULL END,
      'welcome', CASE
        WHEN jsonb_typeof(v_form.design -> 'welcome') = 'object' THEN jsonb_strip_nulls(jsonb_build_object(
          'enabled', CASE WHEN v_form.design -> 'welcome' -> 'enabled' = 'false'::jsonb THEN false ELSE true END,
          'buttonLabel', CASE WHEN jsonb_typeof(v_form.design -> 'welcome' -> 'buttonLabel') = 'string'
                              THEN to_jsonb(left(v_form.design -> 'welcome' ->> 'buttonLabel', 40)) END,
          'imagePath', CASE WHEN (v_form.design -> 'welcome' ->> 'imagePath') ~ '^[0-9a-f-]{36}/forms/[0-9a-f-]{36}/cover-[0-9a-f-]{36}\.webp$'
                            THEN v_form.design -> 'welcome' -> 'imagePath' END
        ))
        ELSE NULL
      END
    )),
    'fields', v_fields,
    'contract', CASE
      WHEN v_form.type = 'contract' THEN jsonb_build_object(
        'text', v_version.contract_text,
        'version_number', v_version.version_number,
        'title', v_form.contract_config -> 'title',
        'accept_label', v_form.contract_config -> 'acceptLabel',
        -- 00243: el modo ('terms' | 'contract') y, en modo Contrato con la firma de ambas
        -- partes prendida, la firma del negocio (nombre, cargo y la ruta de su imagen en el
        -- bucket privado: la pagina la firma con un link temporal, nunca la expone tal cual).
        'mode', CASE WHEN v_form.contract_config ->> 'mode' = 'contract' THEN 'contract' ELSE 'terms' END,
        'business_signer', CASE
          WHEN v_form.contract_config ->> 'mode' = 'contract'
               AND v_form.contract_config -> 'businessSigner' -> 'enabled' = 'true'::jsonb
               AND COALESCE(v_form.contract_config -> 'businessSigner' ->> 'signaturePath', '') <> ''
          THEN jsonb_build_object(
            'name', v_form.contract_config -> 'businessSigner' -> 'name',
            'role', v_form.contract_config -> 'businessSigner' -> 'role',
            'signature_path', v_form.contract_config -> 'businessSigner' -> 'signaturePath'
          )
          ELSE NULL
        END
      )
      ELSE NULL
    END,
    'signature_required', CASE
      WHEN v_form.type = 'contract' THEN COALESCE((v_form.contract_config ->> 'signatureRequired')::boolean, true)
      ELSE false
    END,
    'survey', CASE
      WHEN v_form.type = 'survey' THEN jsonb_build_object('scoreFieldKey', v_form.survey_config -> 'scoreFieldKey')
      ELSE NULL
    END
  );
END;
$function$;

-- ─── 4. El disparador «Formulario sin terminar» ─────────────────────────────
-- La lista es la que la base tenía el 1/12/2026 (pg_get_constraintdef) + 'form_abandoned'. Nada se saca.
DO $$
BEGIN
  ALTER TABLE public.triggers DROP CONSTRAINT IF EXISTS triggers_type_check;
  ALTER TABLE public.triggers ADD CONSTRAINT triggers_type_check CHECK (type = ANY (ARRAY[
    'keyword'::text, 'postback'::text, 'quick_reply'::text, 'welcome'::text, 'default'::text, 'comment_keyword'::text,
    'new_contact'::text, 'crm_event'::text, 'inactivity'::text, 'email_received'::text, 'booking_created'::text,
    'booking_rescheduled'::text, 'booking_cancelled'::text, 'booking_updated'::text, 'booking_ended'::text,
    'booking_status_changed'::text, 'booking_before_start'::text, 'booking_after_end'::text, 'booking_after_created'::text,
    'call_analyzed'::text, 'call_linked'::text, 'form_submitted'::text, 'survey_answered'::text, 'contract_signed'::text,
    'sale_created'::text, 'sale_status_changed'::text, 'payment_created'::text, 'payment_status_changed'::text,
    'payment_before_due'::text, 'payment_after_due'::text, 'eod_submitted'::text, 'webhook_received'::text,
    'task_completed'::text, 'task_overdue'::text, 'whatsapp_group_joined'::text, 'whatsapp_group_reaction'::text,
    'whatsapp_group_poll_vote'::text, 'scheduled_time'::text, 'affiliate_assignment_expired'::text,
    'affiliate_lead_created'::text, 'affiliate_sale_created'::text, 'certificate_issued'::text, 'challenge_completed'::text,
    'challenge_occurrence_due_soon'::text, 'challenge_occurrence_overdue'::text, 'challenge_started'::text,
    'live_session_missed'::text, 'portal_access_expired'::text, 'portal_access_expiring'::text,
    'program_lesson_completed'::text, 'program_module_completed'::text, 'quiz_failed'::text, 'quiz_passed'::text,
    'service_created'::text, 'service_ending_soon'::text, 'service_extended'::text, 'service_item_completed'::text,
    'service_item_overdue'::text, 'service_light_changed'::text, 'service_paused'::text, 'service_phase_completed'::text,
    'service_phase_started'::text, 'service_resumed'::text, 'service_started'::text, 'service_status_changed'::text,
    'task_submission_received'::text, 'task_submission_reviewed'::text, 'service_relative'::text,
    'service_phase_periodic'::text, 'points_level_up'::text, 'service_upgrade_interest'::text,
    'service_metric_reached'::text,
    'form_abandoned'::text
  ]));
END $$;

-- ─── 5. Fusión de contactos ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.contacts_form_partials_on_merge()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_main uuid;
BEGIN
  IF OLD.deleted_at IS NOT NULL OR NEW.deleted_at IS NULL THEN
    RETURN NULL;
  END IF;
  IF NOT (coalesce(NEW.metadata, '{}'::jsonb) ? 'merged_into') THEN
    RETURN NULL;
  END IF;
  BEGIN
    v_main := (NEW.metadata ->> 'merged_into')::uuid;
  EXCEPTION WHEN others THEN
    RETURN NULL;
  END;
  BEGIN
    UPDATE public.form_partial_responses SET contact_id = v_main WHERE contact_id = OLD.id AND workspace_id = NEW.workspace_id;
  EXCEPTION WHEN others THEN
    RAISE WARNING 'contacts_form_partials_on_merge: no pude mover las incompletas del contacto %: %', OLD.id, SQLERRM;
  END;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.contacts_form_partials_on_merge() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS contacts_form_partials_on_merge ON public.contacts;
CREATE TRIGGER contacts_form_partials_on_merge
  AFTER UPDATE OF deleted_at ON public.contacts
  FOR EACH ROW EXECUTE FUNCTION public.contacts_form_partials_on_merge();

-- ─── 6. Abandono por pregunta ───────────────────────────────────────────────
-- Por cada clave de pregunta: cuántas visitas la vieron y cuántas la completaron, entre `p_from` y `p_to` (por la
-- fecha en que empezó la visita). Solo cuentas: quien puede ver el formulario ve los totales (como
-- `form_metrics_daily`), aunque no pueda ver cada incompleta.
CREATE OR REPLACE FUNCTION public.form_question_funnel(p_form_id uuid, p_from timestamptz, p_to timestamptz)
RETURNS TABLE (field_key text, views bigint, completed bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  WITH visits AS (
    SELECT p.seen_fields, p.answered_fields
    FROM public.form_partial_responses p
    JOIN public.forms f ON f.id = p.form_id
    WHERE p.form_id = p_form_id
      AND public.can_view_forms(f.workspace_id)
      AND p.created_at >= p_from
      AND p.created_at < p_to
  ),
  marks AS (
    SELECT unnest(v.seen_fields) AS k, 1 AS seen, 0 AS done FROM visits v
    UNION ALL
    SELECT unnest(v.answered_fields), 0, 1 FROM visits v
  )
  SELECT m.k, sum(m.seen)::bigint, sum(m.done)::bigint
  FROM marks m
  GROUP BY m.k;
$function$;

REVOKE ALL ON FUNCTION public.form_question_funnel(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.form_question_funnel(uuid, timestamptz, timestamptz) TO authenticated, service_role;
