-- 00544_whatsapp_late_inbound
-- Reconectar un numero de WhatsApp sin que todo quede «no leido».
--
-- Al reconectar, WhatsApp vuelve a mandar mensajes viejos, y la recuperacion del
-- hueco (lib/whatsapp-history/gap-sync.ts) trae los que llegaron mientras estaba
-- desconectado. Esos mensajes se guardan con su fecha real y SIN pasar por
-- `increment_unread` (que pone `last_message_at = now()` y reabre siempre).
--
-- `note_late_inbound` decide, despues de guardarlos, si el chat queda «no leido»:
-- solo si el ultimo mensaje de la conversacion es uno de esos entrantes recien
-- guardados (nadie le contesto despues). Suma uno por cada entrante guardado que es
-- posterior a nuestra ultima respuesta, y reabre una conversacion cerrada (una
-- pospuesta no se toca). La fecha y el preview los sigue poniendo el trigger de la
-- 00265/00356 con el ultimo mensaje real.
--
-- Bloquea la conversacion: dos llegadas a la vez no cuentan de mas.
-- Aditiva: una funcion nueva, solo `service_role`. Va ANTES de desplegar el codigo.

CREATE OR REPLACE FUNCTION public.note_late_inbound(
  p_conversation_id uuid,
  p_platform_message_ids text[]
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_conv record;
  v_last record;
  v_last_out timestamptz;
  v_count integer := 0;
BEGIN
  IF p_conversation_id IS NULL OR COALESCE(cardinality(p_platform_message_ids), 0) = 0 THEN
    RETURN 0;
  END IF;

  SELECT c.id, c.deleted_at
  INTO v_conv
  FROM public.conversations c
  WHERE c.id = p_conversation_id
  FOR UPDATE;

  IF v_conv.id IS NULL OR v_conv.deleted_at IS NOT NULL THEN
    RETURN 0;
  END IF;

  -- El ultimo mensaje real (mismo criterio que messages_refresh_last_message).
  SELECT m.direction::text AS direction, m.platform_message_id
  INTO v_last
  FROM public.messages m
  WHERE m.conversation_id = p_conversation_id
    AND m.status IS DISTINCT FROM 'failed'
    AND m.status IS DISTINCT FROM 'pending'
  ORDER BY m.created_at DESC, m.id DESC
  LIMIT 1;

  IF v_last.direction IS DISTINCT FROM 'inbound'
     OR v_last.platform_message_id IS NULL
     OR NOT (v_last.platform_message_id = ANY (p_platform_message_ids)) THEN
    RETURN 0;
  END IF;

  SELECT max(m.created_at)
  INTO v_last_out
  FROM public.messages m
  WHERE m.conversation_id = p_conversation_id
    AND m.direction::text = 'outbound'
    AND m.status IS DISTINCT FROM 'failed'
    AND m.status IS DISTINCT FROM 'pending';

  SELECT count(*)::integer
  INTO v_count
  FROM public.messages m
  WHERE m.conversation_id = p_conversation_id
    AND m.direction::text = 'inbound'
    AND m.platform_message_id = ANY (p_platform_message_ids)
    AND (v_last_out IS NULL OR m.created_at > v_last_out);

  IF v_count > 0 THEN
    UPDATE public.conversations c
    SET unread_count = c.unread_count + v_count
    WHERE c.id = p_conversation_id;

    UPDATE public.conversations c
    SET status = 'open'
    WHERE c.id = p_conversation_id
      AND c.status = 'closed';
  END IF;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.note_late_inbound(uuid, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.note_late_inbound(uuid, text[]) TO service_role;
