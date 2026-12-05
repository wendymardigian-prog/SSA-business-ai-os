-- 00550_trash_unused_catalog
--
-- Eliminar lo que nunca se uso, por la Papelera (30 dias para restaurar). Seis tipos nuevos:
--   variant           variante de producto   products.delete
--   vendor            proveedor              expenses.delete
--   commission_rule   regla de comision      commissions.delete
--   pillar            pilar de contenido     content.delete
--   booking_category  area o tipo de agenda  scheduling.manage_categories
--   conversation_rule regla de la bandeja    assignment.manage
-- Lo usado se archiva: cada rama de private.trash_plan lo frena con un codigo (lib/trash/messages.ts).
--
-- Ademas arregla el producto: una venta o un servicio en la Papelera que apunta a una de sus variantes
-- tambien frena (si no, esa venta ya no se podria restaurar).
--
-- Aditiva: dos funciones nuevas y dos redefinidas, sin tablas. Puede ir antes o despues del codigo
-- (sin ella, los botones nuevos responden «no encontrado»). Las definiciones se tomaron de la base
-- (pg_get_functiondef) el 5/12/2026; las viejas completas, abajo, para volver atras.
--
-- ── Definicion anterior de private.trash_can ──
-- CREATE OR REPLACE FUNCTION private.trash_can(p_workspace_id uuid, p_entity text)
--  RETURNS boolean
--  LANGUAGE sql
--  STABLE SECURITY DEFINER
--  SET search_path TO ''
-- AS $function$
--   SELECT COALESCE(CASE p_entity
--     WHEN 'booking'         THEN public.has_permission(p_workspace_id, 'bookings.delete')
--     WHEN 'sale'            THEN public.has_permission(p_workspace_id, 'sales.delete')
--     WHEN 'payment'         THEN public.has_permission(p_workspace_id, 'payments.delete')
--     WHEN 'product'         THEN public.has_permission(p_workspace_id, 'products.delete')
--     WHEN 'service'         THEN public.has_permission(p_workspace_id, 'services.delete')
--     WHEN 'call'            THEN public.has_permission(p_workspace_id, 'calls.delete')
--     WHEN 'form'            THEN public.has_permission(p_workspace_id, 'forms.delete')
--     WHEN 'form_submission' THEN public.has_permission(p_workspace_id, 'forms.delete_responses')
--     WHEN 'eod_report'      THEN public.has_permission(p_workspace_id, 'eod.delete')
--     WHEN 'expense'         THEN public.has_permission(p_workspace_id, 'expenses.delete')
--     WHEN 'commission'      THEN public.has_permission(p_workspace_id, 'commissions.delete')
--     WHEN 'content_post'    THEN public.has_permission(p_workspace_id, 'content.delete')
--     WHEN 'content_idea'    THEN public.has_permission(p_workspace_id, 'content.delete')
--     WHEN 'conversation'    THEN public.has_permission(p_workspace_id, 'conversations.delete')
--     ELSE false
--   END, false);
-- $function$;
--
-- ── Definicion anterior de private.trash_plan ──
-- CREATE OR REPLACE FUNCTION private.trash_plan(p_workspace_id uuid, p_entity text, p_id uuid, p_options jsonb)
--  RETURNS jsonb
--  LANGUAGE plpgsql
--  STABLE SECURITY DEFINER
--  SET search_path TO ''
-- AS $function$
-- DECLARE
--   v_label text;
--   v_roots jsonb := '[]'::jsonb;
--   v_nullify jsonb := '[]'::jsonb;
--   v_blockers text[] := ARRAY[]::text[];
--   v_warnings text[] := ARRAY[]::text[];
--   v_contact uuid;
--   v_sale uuid;
--   v_external jsonb;
--   v_payment_ids uuid[];
--   v_commission_ids uuid[];
--   v_ids uuid[];
--   v_visible boolean := false;
--   v_with_service boolean := COALESCE((p_options ->> 'with_service')::boolean, false);
--   r record;
-- BEGIN
--   CASE p_entity
--   -- ── Reunion ───────────────────────────────────────────────
--   WHEN 'booking' THEN
--     SELECT b.*, public.can_see_booking(b) AS visible INTO r
--     FROM public.bookings b WHERE b.id = p_id AND b.workspace_id = p_workspace_id;
--     IF FOUND AND r.visible THEN
--       v_visible := true;
--       v_contact := r.contact_id;
--       v_label := left(COALESCE(NULLIF(btrim(r.booker_name), ''), NULLIF(btrim(r.title), ''), 'Reunión')
--                       || ' · ' || to_char(r.start_at AT TIME ZONE COALESCE(NULLIF(r.host_timezone, ''), 'UTC'), 'DD/MM/YYYY HH24:MI'), 300);
--       v_roots := jsonb_build_array(jsonb_build_object('t', 'public.bookings', 'ids', jsonb_build_array(p_id)));
--       IF r.status_group = 'active' AND r.start_at > now() THEN
--         v_warnings := array_append(v_warnings, 'booking_active');
--       END IF;
--     END IF;
--
--   -- ── Venta ─────────────────────────────────────────────────
--   WHEN 'sale' THEN
--     SELECT s.*, public.can_see_sale_id(s.id) AS visible INTO r
--     FROM public.sales s WHERE s.id = p_id AND s.workspace_id = p_workspace_id;
--     IF FOUND AND r.visible THEN
--       v_visible := true;
--       v_contact := r.contact_id;
--       v_sale := r.id;
--       SELECT left(COALESCE(NULLIF(btrim(ct.display_name), ''), 'Venta') || ' · '
--                   || COALESCE(NULLIF(btrim(r.product_snapshot ->> 'product_name'), ''), NULLIF(btrim(r.product_snapshot ->> 'name'), ''), 'Producto')
--                   || ' · ' || to_char(r.sale_date, 'DD/MM/YYYY'), 300)
--         INTO v_label FROM public.contacts ct WHERE ct.id = r.contact_id;
--       SELECT COALESCE(array_agg(p.id ORDER BY p.created_at, p.id), ARRAY[]::uuid[]) INTO v_payment_ids
--       FROM public.payments p WHERE p.sale_id = p_id;
--       SELECT COALESCE(array_agg(c.id ORDER BY c.created_at, c.id), ARRAY[]::uuid[]) INTO v_commission_ids
--       FROM public.commissions c WHERE c.sale_id = p_id OR c.payment_id = ANY (v_payment_ids);
--       v_roots := jsonb_build_array(
--         jsonb_build_object('t', 'public.sales', 'ids', jsonb_build_array(p_id)),
--         jsonb_build_object('t', 'public.payments', 'ids', to_jsonb(v_payment_ids)),
--         jsonb_build_object('t', 'public.commissions', 'ids', to_jsonb(v_commission_ids)));
--       IF EXISTS (SELECT 1 FROM public.contract_signatures cs WHERE cs.sale_id = p_id) THEN
--         v_blockers := array_append(v_blockers, 'contract_signed');
--       END IF;
--       IF EXISTS (SELECT 1 FROM public.commissions c WHERE c.id = ANY (v_commission_ids) AND c.expense_id IS NOT NULL) THEN
--         v_blockers := array_append(v_blockers, 'commission_in_expense');
--       END IF;
--       IF EXISTS (SELECT 1 FROM public.meta_capi_events m
--                  WHERE m.workspace_id = p_workspace_id AND m.source_type = 'payment'
--                    AND m.source_id = ANY (v_payment_ids) AND m.status = 'sent') THEN
--         v_warnings := array_append(v_warnings, 'meta_sent');
--       END IF;
--       SELECT COALESCE(array_agg(sv.id), ARRAY[]::uuid[]) INTO v_ids FROM app_servicio.services sv WHERE sv.sale_id = p_id;
--       IF cardinality(v_ids) > 0 THEN
--         IF v_with_service THEN
--           IF NOT private.trash_can(p_workspace_id, 'service') THEN
--             v_blockers := array_append(v_blockers, 'service_needs_permission');
--           ELSE
--             v_roots := v_roots || jsonb_build_object('t', 'app_servicio.services', 'ids', to_jsonb(v_ids));
--           END IF;
--         ELSE
--           v_warnings := array_append(v_warnings, 'service_stays');
--         END IF;
--         v_warnings := array_append(v_warnings, 'has_service');
--       END IF;
--       IF cardinality(v_commission_ids) > 0 THEN
--         v_warnings := array_append(v_warnings, 'commissions_go');
--       END IF;
--     END IF;
--
--   -- ── Pago ──────────────────────────────────────────────────
--   WHEN 'payment' THEN
--     SELECT p.*, public.can_see_sale_id(p.sale_id) AS visible INTO r
--     FROM public.payments p WHERE p.id = p_id AND p.workspace_id = p_workspace_id;
--     IF FOUND AND r.visible THEN
--       v_visible := true;
--       v_sale := r.sale_id;
--       SELECT s.contact_id INTO v_contact FROM public.sales s WHERE s.id = r.sale_id;
--       SELECT left('Pago · ' || COALESCE(NULLIF(btrim(ct.display_name), ''), 'Contacto') || ' · USD '
--                   || to_char(r.amount, 'FM999G999G990D00') || ' · ' || to_char(COALESCE(r.paid_on, r.due_date), 'DD/MM/YYYY'), 300)
--         INTO v_label FROM public.contacts ct WHERE ct.id = v_contact;
--       -- El pago y sus reembolsos.
--       SELECT COALESCE(array_agg(p.id ORDER BY p.created_at, p.id), ARRAY[]::uuid[]) INTO v_payment_ids
--       FROM public.payments p WHERE p.id = p_id OR p.refund_of_payment_id = p_id;
--       SELECT COALESCE(array_agg(c.id ORDER BY c.created_at, c.id), ARRAY[]::uuid[]) INTO v_commission_ids
--       FROM public.commissions c WHERE c.payment_id = ANY (v_payment_ids);
--       v_roots := jsonb_build_array(
--         jsonb_build_object('t', 'public.payments', 'ids', to_jsonb(v_payment_ids)),
--         jsonb_build_object('t', 'public.commissions', 'ids', to_jsonb(v_commission_ids)));
--       IF EXISTS (SELECT 1 FROM public.commissions c WHERE c.id = ANY (v_commission_ids) AND c.expense_id IS NOT NULL) THEN
--         v_blockers := array_append(v_blockers, 'commission_in_expense');
--       END IF;
--       IF EXISTS (SELECT 1 FROM public.meta_capi_events m
--                  WHERE m.workspace_id = p_workspace_id AND m.source_type = 'payment'
--                    AND m.source_id = ANY (v_payment_ids) AND m.status = 'sent') THEN
--         v_warnings := array_append(v_warnings, 'meta_sent');
--       END IF;
--       IF cardinality(v_commission_ids) > 0 THEN
--         v_warnings := array_append(v_warnings, 'commissions_go');
--       END IF;
--       IF cardinality(v_payment_ids) > 1 THEN
--         v_warnings := array_append(v_warnings, 'refunds_go');
--       END IF;
--     END IF;
--
--   -- ── Servicio ──────────────────────────────────────────────
--   WHEN 'service' THEN
--     SELECT sv.*, app_servicio.can_see_service(sv.id) AS visible INTO r
--     FROM app_servicio.services sv WHERE sv.id = p_id AND sv.workspace_id = p_workspace_id;
--     IF FOUND AND r.visible THEN
--       v_visible := true;
--       v_contact := r.contact_id;
--       SELECT left(COALESCE(NULLIF(btrim(ct.display_name), ''), 'Cliente') || ' · '
--                   || COALESCE(NULLIF(btrim(r.product_snapshot ->> 'product_name'), ''), NULLIF(btrim(r.product_snapshot ->> 'name'), ''), 'Servicio'), 300)
--         INTO v_label FROM public.contacts ct WHERE ct.id = r.contact_id;
--       v_roots := jsonb_build_array(jsonb_build_object('t', 'app_servicio.services', 'ids', jsonb_build_array(p_id)));
--     END IF;
--
--   -- ── Grabacion ─────────────────────────────────────────────
--   WHEN 'call' THEN
--     SELECT c.*, public.can_see_call_id(c.id) AS visible INTO r
--     FROM public.calls c WHERE c.id = p_id AND c.workspace_id = p_workspace_id;
--     IF FOUND AND r.visible THEN
--       v_visible := true;
--       v_contact := r.contact_id;
--       v_label := left(COALESCE(NULLIF(btrim(r.title), ''), 'Grabación') || ' · '
--                       || to_char(COALESCE(r.recorded_at, r.created_at), 'DD/MM/YYYY'), 300);
--       v_roots := jsonb_build_array(jsonb_build_object('t', 'public.calls', 'ids', jsonb_build_array(p_id)));
--       IF r.external_id IS NOT NULL THEN
--         v_external := jsonb_build_object('source', r.source, 'external_id', r.external_id);
--         v_warnings := array_append(v_warnings, 'call_wont_return');
--       END IF;
--     END IF;
--
--   -- ── Formulario ────────────────────────────────────────────
--   WHEN 'form' THEN
--     SELECT f.* INTO r FROM public.forms f WHERE f.id = p_id AND f.workspace_id = p_workspace_id;
--     IF FOUND AND public.can_view_forms(p_workspace_id) THEN
--       v_visible := true;
--       v_label := left(COALESCE(NULLIF(btrim(r.name), ''), 'Formulario'), 300);
--       SELECT COALESCE(array_agg(s.id ORDER BY s.created_at, s.id), ARRAY[]::uuid[]) INTO v_ids
--       FROM public.form_submissions s WHERE s.form_id = p_id;
--       v_roots := jsonb_build_array(
--         jsonb_build_object('t', 'public.forms', 'ids', jsonb_build_array(p_id)),
--         jsonb_build_object('t', 'public.form_submissions', 'ids', to_jsonb(v_ids)));
--       IF EXISTS (SELECT 1 FROM public.contract_signatures cs WHERE cs.form_id = p_id) THEN
--         v_blockers := array_append(v_blockers, 'contract_signed');
--       END IF;
--       IF cardinality(v_ids) > 0 THEN
--         v_warnings := array_append(v_warnings, 'responses_go');
--       END IF;
--     END IF;
--
--   -- ── Respuesta de formulario ───────────────────────────────
--   WHEN 'form_submission' THEN
--     SELECT s.*, public.can_see_form_submission(s) AS visible INTO r
--     FROM public.form_submissions s WHERE s.id = p_id AND s.workspace_id = p_workspace_id;
--     IF FOUND AND r.visible THEN
--       v_visible := true;
--       v_contact := r.contact_id;
--       SELECT left(COALESCE(NULLIF(btrim(f.name), ''), 'Formulario') || ' · '
--                   || COALESCE(NULLIF(btrim(ct.display_name), ''), 'Sin contacto') || ' · ' || to_char(r.created_at, 'DD/MM/YYYY'), 300)
--         INTO v_label
--       FROM public.forms f LEFT JOIN public.contacts ct ON ct.id = r.contact_id
--       WHERE f.id = r.form_id;
--       v_roots := jsonb_build_array(jsonb_build_object('t', 'public.form_submissions', 'ids', jsonb_build_array(p_id)));
--       IF EXISTS (SELECT 1 FROM public.contract_signatures cs WHERE cs.submission_id = p_id) THEN
--         v_blockers := array_append(v_blockers, 'contract_signed');
--       END IF;
--       IF r.contact_id IS NOT NULL THEN
--         v_warnings := array_append(v_warnings, 'contact_stays');
--       END IF;
--     END IF;
--
--   -- ── Reporte de fin de dia ─────────────────────────────────
--   WHEN 'eod_report' THEN
--     SELECT e.* INTO r FROM public.eod_reports e WHERE e.id = p_id AND e.workspace_id = p_workspace_id;
--     IF FOUND THEN
--       v_visible := true;
--       SELECT left('Fin de día · ' || COALESCE(NULLIF(btrim(u.raw_user_meta_data ->> 'full_name'), ''), 'Persona del equipo')
--                   || ' · ' || to_char(r.report_date, 'DD/MM/YYYY'), 300)
--         INTO v_label FROM auth.users u WHERE u.id = r.user_id;
--       v_label := COALESCE(v_label, 'Fin de día · ' || to_char(r.report_date, 'DD/MM/YYYY'));
--       v_roots := jsonb_build_array(jsonb_build_object('t', 'public.eod_reports', 'ids', jsonb_build_array(p_id)));
--     END IF;
--
--   -- ── Gasto ─────────────────────────────────────────────────
--   WHEN 'expense' THEN
--     SELECT x.* INTO r FROM public.expenses x WHERE x.id = p_id AND x.workspace_id = p_workspace_id;
--     IF FOUND THEN
--       v_visible := true;
--       v_label := left(COALESCE(NULLIF(btrim(r.concept), ''), 'Gasto') || ' · USD ' || to_char(r.amount, 'FM999G999G990D00'), 300);
--       v_roots := jsonb_build_array(jsonb_build_object('t', 'public.expenses', 'ids', jsonb_build_array(p_id)));
--       IF r.origin NOT IN ('manual', 'adjustment') THEN
--         v_blockers := array_append(v_blockers, 'expense_automatic');
--       END IF;
--     END IF;
--
--   -- ── Comision ──────────────────────────────────────────────
--   WHEN 'commission' THEN
--     SELECT c.*, public.can_see_commission(c) AS visible INTO r
--     FROM public.commissions c WHERE c.id = p_id AND c.workspace_id = p_workspace_id;
--     IF FOUND AND r.visible THEN
--       v_visible := true;
--       v_label := left('Comisión · ' || COALESCE(NULLIF(btrim(r.role), ''), 'ajuste') || ' · USD ' || to_char(r.amount, 'FM999G999G990D00'), 300);
--       v_roots := jsonb_build_array(jsonb_build_object('t', 'public.commissions', 'ids', jsonb_build_array(p_id)));
--       IF r.expense_id IS NOT NULL THEN
--         v_blockers := array_append(v_blockers, 'commission_in_expense');
--       END IF;
--       IF r.kind = 'earned' AND r.voided_at IS NULL THEN
--         v_warnings := array_append(v_warnings, 'commission_may_return');
--       END IF;
--     END IF;
--
--   -- ── Producto ──────────────────────────────────────────────
--   WHEN 'product' THEN
--     SELECT pr.* INTO r FROM public.products pr WHERE pr.id = p_id AND pr.workspace_id = p_workspace_id;
--     IF FOUND THEN
--       v_visible := true;
--       v_label := left(COALESCE(NULLIF(btrim(r.name), ''), 'Producto'), 300);
--       SELECT COALESCE(array_agg(v.id ORDER BY v.display_order, v.id), ARRAY[]::uuid[]) INTO v_ids
--       FROM public.product_variants v WHERE v.product_id = p_id;
--       v_roots := jsonb_build_array(
--         jsonb_build_object('t', 'public.products', 'ids', jsonb_build_array(p_id)),
--         jsonb_build_object('t', 'public.product_variants', 'ids', to_jsonb(v_ids)));
--       IF EXISTS (SELECT 1 FROM public.sales s WHERE s.product_variant_id = ANY (v_ids)) THEN
--         v_blockers := array_append(v_blockers, 'product_sold');
--       END IF;
--       -- El producto de interes de un contacto se suelta (y vuelve al restaurar).
--       v_nullify := jsonb_build_array(
--         jsonb_build_object('t', 'public.contacts', 'col', 'interest_variant_id', 'match', to_jsonb(v_ids)),
--         jsonb_build_object('t', 'public.contacts', 'col', 'interest_product_id', 'match', jsonb_build_array(p_id)));
--     END IF;
--
--   -- ── Pieza e idea de contenido ─────────────────────────────
--   WHEN 'content_post' THEN
--     SELECT cp.* INTO r FROM public.content_posts cp WHERE cp.id = p_id AND cp.workspace_id = p_workspace_id;
--     IF FOUND THEN
--       v_visible := true;
--       v_label := left(COALESCE(NULLIF(btrim(r.title), ''), 'Pieza de contenido'), 300);
--       v_roots := jsonb_build_array(jsonb_build_object('t', 'public.content_posts', 'ids', jsonb_build_array(p_id)));
--       IF EXISTS (SELECT 1 FROM public.social_posts sp WHERE sp.content_post_id = p_id AND sp.status IN ('scheduled', 'publishing', 'uploading')) THEN
--         v_blockers := array_append(v_blockers, 'content_scheduled');
--       END IF;
--       IF EXISTS (SELECT 1 FROM public.social_posts sp WHERE sp.content_post_id = p_id AND sp.status = 'published') THEN
--         v_warnings := array_append(v_warnings, 'content_published');
--       END IF;
--     END IF;
--
--   WHEN 'content_idea' THEN
--     SELECT ci.* INTO r FROM public.content_ideas ci WHERE ci.id = p_id AND ci.workspace_id = p_workspace_id;
--     IF FOUND THEN
--       v_visible := true;
--       v_label := left(COALESCE(NULLIF(btrim(r.title), ''), 'Idea de contenido'), 300);
--       v_roots := jsonb_build_array(jsonb_build_object('t', 'public.content_ideas', 'ids', jsonb_build_array(p_id)));
--     END IF;
--
--   -- ── Conversacion ──────────────────────────────────────────
--   WHEN 'conversation' THEN
--     SELECT cv.*, public.can_see_conversation(cv) AS visible INTO r
--     FROM public.conversations cv WHERE cv.id = p_id AND cv.workspace_id = p_workspace_id;
--     IF FOUND AND r.visible THEN
--       v_visible := true;
--       v_contact := r.contact_id;
--       SELECT left(COALESCE(NULLIF(btrim(ct.display_name), ''), 'Contacto') || ' · ' || COALESCE(r.platform, 'chat'), 300)
--         INTO v_label FROM public.contacts ct WHERE ct.id = r.contact_id;
--       v_roots := jsonb_build_array(jsonb_build_object('t', 'public.conversations', 'ids', jsonb_build_array(p_id)));
--       v_warnings := array_append(v_warnings, 'conversation_reopens');
--     END IF;
--
--   ELSE
--     RETURN jsonb_build_object('found', false);
--   END CASE;
--
--   IF NOT v_visible THEN
--     RETURN jsonb_build_object('found', false);
--   END IF;
--
--   RETURN jsonb_build_object(
--     'found', true,
--     'label', COALESCE(v_label, p_entity),
--     'roots', v_roots,
--     'nullify', v_nullify,
--     'blockers', to_jsonb(v_blockers),
--     'warnings', to_jsonb(v_warnings),
--     'contact_id', v_contact,
--     'sale_id', v_sale,
--     'external', v_external);
-- END;
-- $function$;

-- ------------------------------------------------------------
-- 1. Ayudantes
-- ------------------------------------------------------------

-- Hay algo en la Papelera (sin restaurar) cuya fila de p_table tiene p_col en p_ids. Si se eliminara lo que
-- esa fila nombra, restaurarla fallaria por la clave foranea.
CREATE OR REPLACE FUNCTION private.trash_snapshot_refs(p_workspace_id uuid, p_table text, p_col text, p_ids uuid[])
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT cardinality(COALESCE(p_ids, ARRAY[]::uuid[])) > 0 AND EXISTS (
    SELECT 1
    FROM private.trash_items ti
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(ti.snapshot -> 'entries', '[]'::jsonb)) AS e
    WHERE ti.workspace_id = p_workspace_id
      AND ti.restored_at IS NULL
      AND e ->> 't' = p_table
      AND (e -> 'r' ->> p_col) = ANY (p_ids::text[]));
$$;

-- Alguna automatizacion (publicada, borrador o disparador) nombra este id. Un uuid no se repite, asi que
-- alcanza con buscarlo en el texto: no depende del nombre de la clave (variant_ids, variantId, area_ids...).
CREATE OR REPLACE FUNCTION private.trash_named_in_automations(p_workspace_id uuid, p_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
      SELECT 1 FROM public.triggers t
      WHERE t.workspace_id = p_workspace_id AND position(p_id::text IN COALESCE(t.config::text, '')) > 0)
    OR EXISTS (
      SELECT 1 FROM public.flows f
      WHERE f.workspace_id = p_workspace_id
        AND (position(p_id::text IN COALESCE(f.nodes::text, '')) > 0
             OR position(p_id::text IN COALESCE(f.draft_nodes::text, '')) > 0));
$$;

REVOKE ALL ON FUNCTION private.trash_snapshot_refs(uuid, text, text, uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.trash_named_in_automations(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.trash_snapshot_refs(uuid, text, text, uuid[]) TO service_role;
GRANT EXECUTE ON FUNCTION private.trash_named_in_automations(uuid, uuid) TO service_role;

-- ------------------------------------------------------------
-- 2. Quien puede eliminar cada tipo
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.trash_can(p_workspace_id uuid, p_entity text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  SELECT COALESCE(CASE p_entity
    WHEN 'booking'         THEN public.has_permission(p_workspace_id, 'bookings.delete')
    WHEN 'sale'            THEN public.has_permission(p_workspace_id, 'sales.delete')
    WHEN 'payment'         THEN public.has_permission(p_workspace_id, 'payments.delete')
    WHEN 'product'         THEN public.has_permission(p_workspace_id, 'products.delete')
    WHEN 'service'         THEN public.has_permission(p_workspace_id, 'services.delete')
    WHEN 'call'            THEN public.has_permission(p_workspace_id, 'calls.delete')
    WHEN 'form'            THEN public.has_permission(p_workspace_id, 'forms.delete')
    WHEN 'form_submission' THEN public.has_permission(p_workspace_id, 'forms.delete_responses')
    WHEN 'eod_report'      THEN public.has_permission(p_workspace_id, 'eod.delete')
    WHEN 'expense'         THEN public.has_permission(p_workspace_id, 'expenses.delete')
    WHEN 'commission'      THEN public.has_permission(p_workspace_id, 'commissions.delete')
    WHEN 'content_post'    THEN public.has_permission(p_workspace_id, 'content.delete')
    WHEN 'content_idea'    THEN public.has_permission(p_workspace_id, 'content.delete')
    WHEN 'conversation'    THEN public.has_permission(p_workspace_id, 'conversations.delete')
    WHEN 'variant'           THEN public.has_permission(p_workspace_id, 'products.delete')
    WHEN 'vendor'            THEN public.has_permission(p_workspace_id, 'expenses.delete')
    WHEN 'commission_rule'   THEN public.has_permission(p_workspace_id, 'commissions.delete')
    WHEN 'pillar'            THEN public.has_permission(p_workspace_id, 'content.delete')
    WHEN 'booking_category'  THEN public.has_permission(p_workspace_id, 'scheduling.manage_categories')
    WHEN 'conversation_rule' THEN public.has_permission(p_workspace_id, 'assignment.manage')
    ELSE false
  END, false);
$$;

-- ------------------------------------------------------------
-- 3. Que se lleva, que frena y que avisa
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.trash_plan(p_workspace_id uuid, p_entity text, p_id uuid, p_options jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
DECLARE
  v_label text;
  v_roots jsonb := '[]'::jsonb;
  v_nullify jsonb := '[]'::jsonb;
  v_blockers text[] := ARRAY[]::text[];
  v_warnings text[] := ARRAY[]::text[];
  v_contact uuid;
  v_sale uuid;
  v_external jsonb;
  v_payment_ids uuid[];
  v_commission_ids uuid[];
  v_ids uuid[];
  v_visible boolean := false;
  v_with_service boolean := COALESCE((p_options ->> 'with_service')::boolean, false);
  r record;
BEGIN
  CASE p_entity
  -- ── Reunion ───────────────────────────────────────────────
  WHEN 'booking' THEN
    SELECT b.*, public.can_see_booking(b) AS visible INTO r
    FROM public.bookings b WHERE b.id = p_id AND b.workspace_id = p_workspace_id;
    IF FOUND AND r.visible THEN
      v_visible := true;
      v_contact := r.contact_id;
      v_label := left(COALESCE(NULLIF(btrim(r.booker_name), ''), NULLIF(btrim(r.title), ''), 'Reunión')
                      || ' · ' || to_char(r.start_at AT TIME ZONE COALESCE(NULLIF(r.host_timezone, ''), 'UTC'), 'DD/MM/YYYY HH24:MI'), 300);
      v_roots := jsonb_build_array(jsonb_build_object('t', 'public.bookings', 'ids', jsonb_build_array(p_id)));
      IF r.status_group = 'active' AND r.start_at > now() THEN
        v_warnings := array_append(v_warnings, 'booking_active');
      END IF;
    END IF;

  -- ── Venta ─────────────────────────────────────────────────
  WHEN 'sale' THEN
    SELECT s.*, public.can_see_sale_id(s.id) AS visible INTO r
    FROM public.sales s WHERE s.id = p_id AND s.workspace_id = p_workspace_id;
    IF FOUND AND r.visible THEN
      v_visible := true;
      v_contact := r.contact_id;
      v_sale := r.id;
      SELECT left(COALESCE(NULLIF(btrim(ct.display_name), ''), 'Venta') || ' · '
                  || COALESCE(NULLIF(btrim(r.product_snapshot ->> 'product_name'), ''), NULLIF(btrim(r.product_snapshot ->> 'name'), ''), 'Producto')
                  || ' · ' || to_char(r.sale_date, 'DD/MM/YYYY'), 300)
        INTO v_label FROM public.contacts ct WHERE ct.id = r.contact_id;
      SELECT COALESCE(array_agg(p.id ORDER BY p.created_at, p.id), ARRAY[]::uuid[]) INTO v_payment_ids
      FROM public.payments p WHERE p.sale_id = p_id;
      SELECT COALESCE(array_agg(c.id ORDER BY c.created_at, c.id), ARRAY[]::uuid[]) INTO v_commission_ids
      FROM public.commissions c WHERE c.sale_id = p_id OR c.payment_id = ANY (v_payment_ids);
      v_roots := jsonb_build_array(
        jsonb_build_object('t', 'public.sales', 'ids', jsonb_build_array(p_id)),
        jsonb_build_object('t', 'public.payments', 'ids', to_jsonb(v_payment_ids)),
        jsonb_build_object('t', 'public.commissions', 'ids', to_jsonb(v_commission_ids)));
      IF EXISTS (SELECT 1 FROM public.contract_signatures cs WHERE cs.sale_id = p_id) THEN
        v_blockers := array_append(v_blockers, 'contract_signed');
      END IF;
      IF EXISTS (SELECT 1 FROM public.commissions c WHERE c.id = ANY (v_commission_ids) AND c.expense_id IS NOT NULL) THEN
        v_blockers := array_append(v_blockers, 'commission_in_expense');
      END IF;
      IF EXISTS (SELECT 1 FROM public.meta_capi_events m
                 WHERE m.workspace_id = p_workspace_id AND m.source_type = 'payment'
                   AND m.source_id = ANY (v_payment_ids) AND m.status = 'sent') THEN
        v_warnings := array_append(v_warnings, 'meta_sent');
      END IF;
      SELECT COALESCE(array_agg(sv.id), ARRAY[]::uuid[]) INTO v_ids FROM app_servicio.services sv WHERE sv.sale_id = p_id;
      IF cardinality(v_ids) > 0 THEN
        IF v_with_service THEN
          IF NOT private.trash_can(p_workspace_id, 'service') THEN
            v_blockers := array_append(v_blockers, 'service_needs_permission');
          ELSE
            v_roots := v_roots || jsonb_build_object('t', 'app_servicio.services', 'ids', to_jsonb(v_ids));
          END IF;
        ELSE
          v_warnings := array_append(v_warnings, 'service_stays');
        END IF;
        v_warnings := array_append(v_warnings, 'has_service');
      END IF;
      IF cardinality(v_commission_ids) > 0 THEN
        v_warnings := array_append(v_warnings, 'commissions_go');
      END IF;
    END IF;

  -- ── Pago ──────────────────────────────────────────────────
  WHEN 'payment' THEN
    SELECT p.*, public.can_see_sale_id(p.sale_id) AS visible INTO r
    FROM public.payments p WHERE p.id = p_id AND p.workspace_id = p_workspace_id;
    IF FOUND AND r.visible THEN
      v_visible := true;
      v_sale := r.sale_id;
      SELECT s.contact_id INTO v_contact FROM public.sales s WHERE s.id = r.sale_id;
      SELECT left('Pago · ' || COALESCE(NULLIF(btrim(ct.display_name), ''), 'Contacto') || ' · USD '
                  || to_char(r.amount, 'FM999G999G990D00') || ' · ' || to_char(COALESCE(r.paid_on, r.due_date), 'DD/MM/YYYY'), 300)
        INTO v_label FROM public.contacts ct WHERE ct.id = v_contact;
      -- El pago y sus reembolsos.
      SELECT COALESCE(array_agg(p.id ORDER BY p.created_at, p.id), ARRAY[]::uuid[]) INTO v_payment_ids
      FROM public.payments p WHERE p.id = p_id OR p.refund_of_payment_id = p_id;
      SELECT COALESCE(array_agg(c.id ORDER BY c.created_at, c.id), ARRAY[]::uuid[]) INTO v_commission_ids
      FROM public.commissions c WHERE c.payment_id = ANY (v_payment_ids);
      v_roots := jsonb_build_array(
        jsonb_build_object('t', 'public.payments', 'ids', to_jsonb(v_payment_ids)),
        jsonb_build_object('t', 'public.commissions', 'ids', to_jsonb(v_commission_ids)));
      IF EXISTS (SELECT 1 FROM public.commissions c WHERE c.id = ANY (v_commission_ids) AND c.expense_id IS NOT NULL) THEN
        v_blockers := array_append(v_blockers, 'commission_in_expense');
      END IF;
      IF EXISTS (SELECT 1 FROM public.meta_capi_events m
                 WHERE m.workspace_id = p_workspace_id AND m.source_type = 'payment'
                   AND m.source_id = ANY (v_payment_ids) AND m.status = 'sent') THEN
        v_warnings := array_append(v_warnings, 'meta_sent');
      END IF;
      IF cardinality(v_commission_ids) > 0 THEN
        v_warnings := array_append(v_warnings, 'commissions_go');
      END IF;
      IF cardinality(v_payment_ids) > 1 THEN
        v_warnings := array_append(v_warnings, 'refunds_go');
      END IF;
    END IF;

  -- ── Servicio ──────────────────────────────────────────────
  WHEN 'service' THEN
    SELECT sv.*, app_servicio.can_see_service(sv.id) AS visible INTO r
    FROM app_servicio.services sv WHERE sv.id = p_id AND sv.workspace_id = p_workspace_id;
    IF FOUND AND r.visible THEN
      v_visible := true;
      v_contact := r.contact_id;
      SELECT left(COALESCE(NULLIF(btrim(ct.display_name), ''), 'Cliente') || ' · '
                  || COALESCE(NULLIF(btrim(r.product_snapshot ->> 'product_name'), ''), NULLIF(btrim(r.product_snapshot ->> 'name'), ''), 'Servicio'), 300)
        INTO v_label FROM public.contacts ct WHERE ct.id = r.contact_id;
      v_roots := jsonb_build_array(jsonb_build_object('t', 'app_servicio.services', 'ids', jsonb_build_array(p_id)));
    END IF;

  -- ── Grabacion ─────────────────────────────────────────────
  WHEN 'call' THEN
    SELECT c.*, public.can_see_call_id(c.id) AS visible INTO r
    FROM public.calls c WHERE c.id = p_id AND c.workspace_id = p_workspace_id;
    IF FOUND AND r.visible THEN
      v_visible := true;
      v_contact := r.contact_id;
      v_label := left(COALESCE(NULLIF(btrim(r.title), ''), 'Grabación') || ' · '
                      || to_char(COALESCE(r.recorded_at, r.created_at), 'DD/MM/YYYY'), 300);
      v_roots := jsonb_build_array(jsonb_build_object('t', 'public.calls', 'ids', jsonb_build_array(p_id)));
      IF r.external_id IS NOT NULL THEN
        v_external := jsonb_build_object('source', r.source, 'external_id', r.external_id);
        v_warnings := array_append(v_warnings, 'call_wont_return');
      END IF;
    END IF;

  -- ── Formulario ────────────────────────────────────────────
  WHEN 'form' THEN
    SELECT f.* INTO r FROM public.forms f WHERE f.id = p_id AND f.workspace_id = p_workspace_id;
    IF FOUND AND public.can_view_forms(p_workspace_id) THEN
      v_visible := true;
      v_label := left(COALESCE(NULLIF(btrim(r.name), ''), 'Formulario'), 300);
      SELECT COALESCE(array_agg(s.id ORDER BY s.created_at, s.id), ARRAY[]::uuid[]) INTO v_ids
      FROM public.form_submissions s WHERE s.form_id = p_id;
      v_roots := jsonb_build_array(
        jsonb_build_object('t', 'public.forms', 'ids', jsonb_build_array(p_id)),
        jsonb_build_object('t', 'public.form_submissions', 'ids', to_jsonb(v_ids)));
      IF EXISTS (SELECT 1 FROM public.contract_signatures cs WHERE cs.form_id = p_id) THEN
        v_blockers := array_append(v_blockers, 'contract_signed');
      END IF;
      IF cardinality(v_ids) > 0 THEN
        v_warnings := array_append(v_warnings, 'responses_go');
      END IF;
    END IF;

  -- ── Respuesta de formulario ───────────────────────────────
  WHEN 'form_submission' THEN
    SELECT s.*, public.can_see_form_submission(s) AS visible INTO r
    FROM public.form_submissions s WHERE s.id = p_id AND s.workspace_id = p_workspace_id;
    IF FOUND AND r.visible THEN
      v_visible := true;
      v_contact := r.contact_id;
      SELECT left(COALESCE(NULLIF(btrim(f.name), ''), 'Formulario') || ' · '
                  || COALESCE(NULLIF(btrim(ct.display_name), ''), 'Sin contacto') || ' · ' || to_char(r.created_at, 'DD/MM/YYYY'), 300)
        INTO v_label
      FROM public.forms f LEFT JOIN public.contacts ct ON ct.id = r.contact_id
      WHERE f.id = r.form_id;
      v_roots := jsonb_build_array(jsonb_build_object('t', 'public.form_submissions', 'ids', jsonb_build_array(p_id)));
      IF EXISTS (SELECT 1 FROM public.contract_signatures cs WHERE cs.submission_id = p_id) THEN
        v_blockers := array_append(v_blockers, 'contract_signed');
      END IF;
      IF r.contact_id IS NOT NULL THEN
        v_warnings := array_append(v_warnings, 'contact_stays');
      END IF;
    END IF;

  -- ── Reporte de fin de dia ─────────────────────────────────
  WHEN 'eod_report' THEN
    SELECT e.* INTO r FROM public.eod_reports e WHERE e.id = p_id AND e.workspace_id = p_workspace_id;
    IF FOUND THEN
      v_visible := true;
      SELECT left('Fin de día · ' || COALESCE(NULLIF(btrim(u.raw_user_meta_data ->> 'full_name'), ''), 'Persona del equipo')
                  || ' · ' || to_char(r.report_date, 'DD/MM/YYYY'), 300)
        INTO v_label FROM auth.users u WHERE u.id = r.user_id;
      v_label := COALESCE(v_label, 'Fin de día · ' || to_char(r.report_date, 'DD/MM/YYYY'));
      v_roots := jsonb_build_array(jsonb_build_object('t', 'public.eod_reports', 'ids', jsonb_build_array(p_id)));
    END IF;

  -- ── Gasto ─────────────────────────────────────────────────
  WHEN 'expense' THEN
    SELECT x.* INTO r FROM public.expenses x WHERE x.id = p_id AND x.workspace_id = p_workspace_id;
    IF FOUND THEN
      v_visible := true;
      v_label := left(COALESCE(NULLIF(btrim(r.concept), ''), 'Gasto') || ' · USD ' || to_char(r.amount, 'FM999G999G990D00'), 300);
      v_roots := jsonb_build_array(jsonb_build_object('t', 'public.expenses', 'ids', jsonb_build_array(p_id)));
      IF r.origin NOT IN ('manual', 'adjustment') THEN
        v_blockers := array_append(v_blockers, 'expense_automatic');
      END IF;
    END IF;

  -- ── Comision ──────────────────────────────────────────────
  WHEN 'commission' THEN
    SELECT c.*, public.can_see_commission(c) AS visible INTO r
    FROM public.commissions c WHERE c.id = p_id AND c.workspace_id = p_workspace_id;
    IF FOUND AND r.visible THEN
      v_visible := true;
      v_label := left('Comisión · ' || COALESCE(NULLIF(btrim(r.role), ''), 'ajuste') || ' · USD ' || to_char(r.amount, 'FM999G999G990D00'), 300);
      v_roots := jsonb_build_array(jsonb_build_object('t', 'public.commissions', 'ids', jsonb_build_array(p_id)));
      IF r.expense_id IS NOT NULL THEN
        v_blockers := array_append(v_blockers, 'commission_in_expense');
      END IF;
      IF r.kind = 'earned' AND r.voided_at IS NULL THEN
        v_warnings := array_append(v_warnings, 'commission_may_return');
      END IF;
    END IF;

  -- ── Producto ──────────────────────────────────────────────
  WHEN 'product' THEN
    SELECT pr.* INTO r FROM public.products pr WHERE pr.id = p_id AND pr.workspace_id = p_workspace_id;
    IF FOUND THEN
      v_visible := true;
      v_label := left(COALESCE(NULLIF(btrim(r.name), ''), 'Producto'), 300);
      SELECT COALESCE(array_agg(v.id ORDER BY v.display_order, v.id), ARRAY[]::uuid[]) INTO v_ids
      FROM public.product_variants v WHERE v.product_id = p_id;
      v_roots := jsonb_build_array(
        jsonb_build_object('t', 'public.products', 'ids', jsonb_build_array(p_id)),
        jsonb_build_object('t', 'public.product_variants', 'ids', to_jsonb(v_ids)));
      IF EXISTS (SELECT 1 FROM public.sales s WHERE s.product_variant_id = ANY (v_ids)) THEN
        v_blockers := array_append(v_blockers, 'product_sold');
      END IF;
      -- 00550: una venta o un servicio en la Papelera que apunta a una variante no se podria restaurar.
      IF private.trash_snapshot_refs(p_workspace_id, 'public.sales', 'product_variant_id', v_ids)
         OR private.trash_snapshot_refs(p_workspace_id, 'app_servicio.services', 'product_variant_id', v_ids) THEN
        v_blockers := array_append(v_blockers, 'used_in_trash');
      END IF;
      -- El producto de interes de un contacto se suelta (y vuelve al restaurar).
      v_nullify := jsonb_build_array(
        jsonb_build_object('t', 'public.contacts', 'col', 'interest_variant_id', 'match', to_jsonb(v_ids)),
        jsonb_build_object('t', 'public.contacts', 'col', 'interest_product_id', 'match', jsonb_build_array(p_id)));
    END IF;

  -- ── Pieza e idea de contenido ─────────────────────────────
  WHEN 'content_post' THEN
    SELECT cp.* INTO r FROM public.content_posts cp WHERE cp.id = p_id AND cp.workspace_id = p_workspace_id;
    IF FOUND THEN
      v_visible := true;
      v_label := left(COALESCE(NULLIF(btrim(r.title), ''), 'Pieza de contenido'), 300);
      v_roots := jsonb_build_array(jsonb_build_object('t', 'public.content_posts', 'ids', jsonb_build_array(p_id)));
      IF EXISTS (SELECT 1 FROM public.social_posts sp WHERE sp.content_post_id = p_id AND sp.status IN ('scheduled', 'publishing', 'uploading')) THEN
        v_blockers := array_append(v_blockers, 'content_scheduled');
      END IF;
      IF EXISTS (SELECT 1 FROM public.social_posts sp WHERE sp.content_post_id = p_id AND sp.status = 'published') THEN
        v_warnings := array_append(v_warnings, 'content_published');
      END IF;
    END IF;

  WHEN 'content_idea' THEN
    SELECT ci.* INTO r FROM public.content_ideas ci WHERE ci.id = p_id AND ci.workspace_id = p_workspace_id;
    IF FOUND THEN
      v_visible := true;
      v_label := left(COALESCE(NULLIF(btrim(r.title), ''), 'Idea de contenido'), 300);
      v_roots := jsonb_build_array(jsonb_build_object('t', 'public.content_ideas', 'ids', jsonb_build_array(p_id)));
    END IF;

  -- ── Conversacion ──────────────────────────────────────────
  WHEN 'conversation' THEN
    SELECT cv.*, public.can_see_conversation(cv) AS visible INTO r
    FROM public.conversations cv WHERE cv.id = p_id AND cv.workspace_id = p_workspace_id;
    IF FOUND AND r.visible THEN
      v_visible := true;
      v_contact := r.contact_id;
      SELECT left(COALESCE(NULLIF(btrim(ct.display_name), ''), 'Contacto') || ' · ' || COALESCE(r.platform, 'chat'), 300)
        INTO v_label FROM public.contacts ct WHERE ct.id = r.contact_id;
      v_roots := jsonb_build_array(jsonb_build_object('t', 'public.conversations', 'ids', jsonb_build_array(p_id)));
      v_warnings := array_append(v_warnings, 'conversation_reopens');
    END IF;


  -- ── Variante de producto (00550) ──────────────────────────
  -- Solo la que nunca se uso: sin ventas ni servicios (vivos o en la Papelera), no la unica del producto y sin
  -- configuracion que la nombre y se romperia al guardar. Lo que solo deja de coincidir (automatizaciones,
  -- reglas de comision) avisa.
  WHEN 'variant' THEN
    SELECT v.*, pr.name AS product_name, pr.links AS product_links INTO r
    FROM public.product_variants v JOIN public.products pr ON pr.id = v.product_id
    WHERE v.id = p_id AND v.workspace_id = p_workspace_id;
    IF FOUND THEN
      v_visible := true;
      v_label := left(COALESCE(NULLIF(btrim(r.product_name), ''), 'Producto') || ' · '
                      || COALESCE(NULLIF(btrim(r.name), ''), 'Variante'), 300);
      v_roots := jsonb_build_array(jsonb_build_object('t', 'public.product_variants', 'ids', jsonb_build_array(p_id)));
      IF EXISTS (SELECT 1 FROM public.sales s WHERE s.product_variant_id = p_id) THEN
        v_blockers := array_append(v_blockers, 'variant_sold');
      END IF;
      IF EXISTS (SELECT 1 FROM app_servicio.services sv WHERE sv.product_variant_id = p_id) THEN
        v_blockers := array_append(v_blockers, 'variant_has_service');
      END IF;
      IF private.trash_snapshot_refs(p_workspace_id, 'public.sales', 'product_variant_id', ARRAY[p_id])
         OR private.trash_snapshot_refs(p_workspace_id, 'app_servicio.services', 'product_variant_id', ARRAY[p_id]) THEN
        v_blockers := array_append(v_blockers, 'used_in_trash');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM public.product_variants o WHERE o.product_id = r.product_id AND o.id <> p_id) THEN
        v_blockers := array_append(v_blockers, 'variant_last');
      END IF;
      IF position(p_id::text IN COALESCE(r.product_links::text, '')) > 0
         OR EXISTS (SELECT 1 FROM public.product_variants o
                    WHERE o.workspace_id = p_workspace_id AND o.id <> p_id
                      AND position(p_id::text IN COALESCE(o.service_settings::text, '')) > 0)
         OR EXISTS (SELECT 1 FROM app_servicio.live_sessions ls
                    WHERE ls.workspace_id = p_workspace_id
                      AND (p_id = ANY (COALESCE(ls.variant_ids, ARRAY[]::uuid[]))
                           OR ls.attendance_base ->> 'variant_id' = p_id::text))
         OR EXISTS (SELECT 1 FROM app_servicio.live_session_dates ld
                    WHERE ld.workspace_id = p_workspace_id AND p_id = ANY (COALESCE(ld.extra_variant_ids, ARRAY[]::uuid[]))) THEN
        v_blockers := array_append(v_blockers, 'variant_in_config');
      END IF;
      IF private.trash_named_in_automations(p_workspace_id, p_id) THEN
        v_warnings := array_append(v_warnings, 'named_in_automations');
      END IF;
      IF EXISTS (SELECT 1 FROM public.commission_rules cr
                 WHERE cr.workspace_id = p_workspace_id AND position(p_id::text IN COALESCE(cr.conditions::text, '')) > 0) THEN
        v_warnings := array_append(v_warnings, 'variant_in_commission_rules');
      END IF;
      -- El producto de interes de un contacto se suelta (y vuelve al restaurar).
      v_nullify := jsonb_build_array(
        jsonb_build_object('t', 'public.contacts', 'col', 'interest_variant_id', 'match', jsonb_build_array(p_id)));
    END IF;

  -- ── Proveedor (00550) ─────────────────────────────────────
  WHEN 'vendor' THEN
    SELECT vd.* INTO r FROM public.vendors vd WHERE vd.id = p_id AND vd.workspace_id = p_workspace_id;
    IF FOUND THEN
      v_visible := true;
      v_label := left(COALESCE(NULLIF(btrim(r.name), ''), 'Proveedor'), 300);
      v_roots := jsonb_build_array(jsonb_build_object('t', 'public.vendors', 'ids', jsonb_build_array(p_id)));
      -- El de una persona del equipo o de un afiliado lo vuelve a crear el sistema.
      IF r.user_id IS NOT NULL OR r.contact_id IS NOT NULL THEN
        v_blockers := array_append(v_blockers, 'vendor_auto');
      END IF;
      IF EXISTS (SELECT 1 FROM public.expenses e WHERE e.vendor_id = p_id)
         OR EXISTS (SELECT 1 FROM public.recurring_expenses re WHERE re.vendor_id = p_id)
         OR EXISTS (SELECT 1 FROM public.workspaces w
                    WHERE w.id = p_workspace_id AND position(p_id::text IN COALESCE(w.finance_settings::text, '')) > 0) THEN
        v_blockers := array_append(v_blockers, 'vendor_used');
      END IF;
      IF private.trash_snapshot_refs(p_workspace_id, 'public.expenses', 'vendor_id', ARRAY[p_id]) THEN
        v_blockers := array_append(v_blockers, 'used_in_trash');
      END IF;
    END IF;

  -- ── Regla de comision (00550) ─────────────────────────────
  WHEN 'commission_rule' THEN
    SELECT cr.* INTO r FROM public.commission_rules cr WHERE cr.id = p_id AND cr.workspace_id = p_workspace_id;
    IF FOUND THEN
      v_visible := true;
      v_label := left(COALESCE(NULLIF(btrim(r.name), ''), 'Regla de comisión'), 300);
      v_roots := jsonb_build_array(jsonb_build_object('t', 'public.commission_rules', 'ids', jsonb_build_array(p_id)));
      IF EXISTS (SELECT 1 FROM public.commissions c WHERE c.rule_id = p_id) THEN
        v_blockers := array_append(v_blockers, 'commission_rule_used');
      END IF;
      IF private.trash_snapshot_refs(p_workspace_id, 'public.commissions', 'rule_id', ARRAY[p_id]) THEN
        v_blockers := array_append(v_blockers, 'used_in_trash');
      END IF;
    END IF;

  -- ── Pilar de contenido (00550) ────────────────────────────
  WHEN 'pillar' THEN
    SELECT cp.* INTO r FROM public.content_pillars cp WHERE cp.id = p_id AND cp.workspace_id = p_workspace_id;
    IF FOUND THEN
      v_visible := true;
      v_label := left(COALESCE(NULLIF(btrim(r.name), ''), 'Pilar'), 300);
      v_roots := jsonb_build_array(jsonb_build_object('t', 'public.content_pillars', 'ids', jsonb_build_array(p_id)));
      IF EXISTS (SELECT 1 FROM public.content_posts p WHERE p.pillar_id = p_id)
         OR EXISTS (SELECT 1 FROM public.content_ideas i WHERE i.pillar_id = p_id) THEN
        v_blockers := array_append(v_blockers, 'pillar_used');
      END IF;
      IF private.trash_snapshot_refs(p_workspace_id, 'public.content_posts', 'pillar_id', ARRAY[p_id])
         OR private.trash_snapshot_refs(p_workspace_id, 'public.content_ideas', 'pillar_id', ARRAY[p_id]) THEN
        v_blockers := array_append(v_blockers, 'used_in_trash');
      END IF;
    END IF;

  -- ── Area o tipo de la agenda (00550) ──────────────────────
  -- Las de sistema nunca. Un area se va con sus tipos (CASCADE), asi que se mira el uso de todos.
  WHEN 'booking_category' THEN
    SELECT bc.* INTO r FROM public.booking_categories bc WHERE bc.id = p_id AND bc.workspace_id = p_workspace_id;
    IF FOUND THEN
      v_visible := true;
      v_label := left(COALESCE(NULLIF(btrim(r.name), ''), 'Categoría'), 300);
      v_roots := jsonb_build_array(jsonb_build_object('t', 'public.booking_categories', 'ids', jsonb_build_array(p_id)));
      SELECT COALESCE(array_agg(bc.id), ARRAY[]::uuid[]) INTO v_ids
      FROM public.booking_categories bc WHERE bc.id = p_id OR bc.parent_id = p_id;
      IF EXISTS (SELECT 1 FROM public.booking_categories bc
                 WHERE bc.id = ANY (v_ids) AND (bc.is_system OR bc.system_key IS NOT NULL)) THEN
        v_blockers := array_append(v_blockers, 'category_system');
      END IF;
      IF EXISTS (SELECT 1 FROM public.event_types et WHERE et.category_id = ANY (v_ids))
         OR EXISTS (SELECT 1 FROM public.bookings b WHERE b.category_id = ANY (v_ids))
         OR EXISTS (SELECT 1 FROM public.calls c
                    WHERE c.area_id = ANY (v_ids) OR c.category_id = ANY (v_ids) OR c.analyzed_category_id = ANY (v_ids))
         OR EXISTS (SELECT 1 FROM public.workspace_roles wr, unnest(v_ids) AS x(id)
                    WHERE wr.workspace_id = p_workspace_id AND position(x.id::text IN COALESCE(wr.permissions::text, '')) > 0)
         OR EXISTS (SELECT 1 FROM public.oauth_connections oc, unnest(v_ids) AS x(id)
                    WHERE oc.workspace_id = p_workspace_id AND position(x.id::text IN COALESCE(oc.fathom_settings::text, '')) > 0)
         OR EXISTS (SELECT 1 FROM unnest(v_ids) AS x(id) WHERE private.trash_named_in_automations(p_workspace_id, x.id)) THEN
        v_blockers := array_append(v_blockers, 'category_used');
      END IF;
      IF private.trash_snapshot_refs(p_workspace_id, 'public.bookings', 'category_id', v_ids)
         OR private.trash_snapshot_refs(p_workspace_id, 'public.calls', 'area_id', v_ids)
         OR private.trash_snapshot_refs(p_workspace_id, 'public.calls', 'category_id', v_ids)
         OR private.trash_snapshot_refs(p_workspace_id, 'public.calls', 'analyzed_category_id', v_ids) THEN
        v_blockers := array_append(v_blockers, 'used_in_trash');
      END IF;
    END IF;

  -- ── Regla de asignacion de la bandeja (00550) ─────────────
  -- No tiene claves foraneas: "usada" es haber asignado alguna vez (queda en el historial).
  WHEN 'conversation_rule' THEN
    SELECT cr.* INTO r FROM public.conversation_assignment_rules cr WHERE cr.id = p_id AND cr.workspace_id = p_workspace_id;
    IF FOUND THEN
      v_visible := true;
      v_label := left(COALESCE(NULLIF(btrim(r.name), ''), 'Regla de asignación'), 300);
      v_roots := jsonb_build_array(jsonb_build_object('t', 'public.conversation_assignment_rules', 'ids', jsonb_build_array(p_id)));
      IF r.last_assigned_member_id IS NOT NULL
         OR EXISTS (SELECT 1 FROM public.audit_log al
                    WHERE al.workspace_id = p_workspace_id AND al.action = 'assign'
                      AND al.metadata @> jsonb_build_object('rule_id', p_id::text)) THEN
        v_blockers := array_append(v_blockers, 'conversation_rule_used');
      END IF;
    END IF;

  ELSE
    RETURN jsonb_build_object('found', false);
  END CASE;

  IF NOT v_visible THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'label', COALESCE(v_label, p_entity),
    'roots', v_roots,
    'nullify', v_nullify,
    'blockers', to_jsonb(v_blockers),
    'warnings', to_jsonb(v_warnings),
    'contact_id', v_contact,
    'sale_id', v_sale,
    'external', v_external);
END;
$$;

REVOKE ALL ON FUNCTION private.trash_can(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.trash_plan(uuid, text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
