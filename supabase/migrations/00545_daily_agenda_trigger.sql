-- 00545_daily_agenda_trigger
--
-- «Agenda del día de cada persona» (`daily_agenda`): un disparador programado que corre una vez por cada persona del
-- equipo que tiene reuniones ese día (sujeto `member`). Lo agenda la cola igual que «En una fecha y hora» (00339): no
-- suma ningún cron, ninguna tabla ni ninguna columna. Lo único que cambia en la base es el CHECK de `triggers.type`.
--
-- La lista es la que la base tenía el 3/12/2026 (pg_get_constraintdef) + 'daily_agenda'. Nada se saca.
-- Aditiva: va ANTES de desplegar el código (publicar una automatización con este disparador inserta su fila).
--
-- Para volver atrás: la misma lista sin 'daily_agenda' (es la de la 00541), una vez que no quede ninguna fila con ese tipo.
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
    'service_metric_reached'::text, 'form_abandoned'::text,
    'daily_agenda'::text
  ]));
END $$;
