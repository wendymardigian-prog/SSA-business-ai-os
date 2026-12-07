-- ============================================================
-- 00558_message_receipts
--
-- Tildes de entregado y leido en la bandeja (7/12/2026).
--
-- WhatsApp (Evolution, `MESSAGES_UPDATE`) e Instagram (Zernio, `message.read`)
-- avisan cuando un mensaje NUESTRO le llego a la persona o lo leyo. Hasta hoy
-- nadie pedia esos avisos y `messages.status` = 'delivered' nunca se escribia.
--
-- 1. `messages.delivered_at` y `messages.read_at`. NO se toca `messages.status`:
--    sigue siendo el resultado del envio (lo leen reintentos, «Esperando
--    respuesta», el ultimo mensaje). Una nota de voz escuchada cuenta como leida.
-- 2. `record_message_receipts`: la unica puerta, solo `service_role`. Busca los
--    mensajes por su id de la plataforma DENTRO del canal (indice
--    `idx_messages_workspace_platform_message_id`, y uno nuevo para el id nativo
--    de Instagram), solo salientes que salieron. Solo avanza (leido implica
--    entregado) y no escribe si no cambia nada: los avisos repetidos o fuera de
--    orden no hacen nada.
-- 3. La guardia: con la sesion de una persona no se escriben esas columnas.
-- 4. `conversations.last_message_receipt` (las tildes de la lista): la mantiene
--    `messages_refresh_last_message`, copia de la 00356 (leida de la base el
--    7/12/2026, sin cambios desde entonces) con el cambio marcado «00558», y un
--    trigger nuevo que la recalcula cuando llega un aviso. Un mensaje nuevo
--    vuelve a dejarla en NULL solo (es el nuevo ultimo y no tiene avisos).
--
-- Ningun trigger existente de `messages` corre en un UPDATE de estas columnas
-- (todos tienen su lista `UPDATE OF ...`; comprobado en la base el 7/12/2026).
--
-- Aditiva e idempotente. Va ANTES de desplegar el codigo: la bandeja lee la
-- columna nueva de `conversations`.
-- ============================================================

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz,
  ADD COLUMN IF NOT EXISTS read_at timestamptz;

COMMENT ON COLUMN public.messages.delivered_at IS
  'Cuando la plataforma aviso que el mensaje saliente le llego a la persona (WhatsApp). Solo con record_message_receipts (00558).';
COMMENT ON COLUMN public.messages.read_at IS
  'Cuando la plataforma aviso que la persona lo leyo (o escucho una nota de voz). WhatsApp e Instagram. Solo con record_message_receipts (00558).';

ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS last_message_receipt text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversations_last_message_receipt_check') THEN
    ALTER TABLE public.conversations
      ADD CONSTRAINT conversations_last_message_receipt_check
      CHECK (last_message_receipt IS NULL OR last_message_receipt IN ('delivered', 'read'));
  END IF;
END $$;

COMMENT ON COLUMN public.conversations.last_message_receipt IS
  'Las tildes del ultimo mensaje si es nuestro: delivered, read o NULL (enviado, o el ultimo es del contacto). La mantiene messages_refresh_last_message (00558).';

-- Instagram: el aviso puede traer solo el id de Meta.
CREATE INDEX IF NOT EXISTS idx_messages_workspace_native_message_id
  ON public.messages (workspace_id, platform_native_message_id)
  WHERE platform_native_message_id IS NOT NULL;

-- ------------------------------------------------------------
-- La guardia: una persona no escribe los avisos
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.messages_guard_receipts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $$
BEGIN
  -- Sin JWT (migraciones, cron) o con service role, como siempre.
  IF coalesce(auth.role(), '') NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.delivered_at IS NOT NULL OR NEW.read_at IS NOT NULL THEN
      RAISE EXCEPTION 'un mensaje nuevo no puede nacer entregado ni leido' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.delivered_at IS DISTINCT FROM OLD.delivered_at OR NEW.read_at IS DISTINCT FROM OLD.read_at THEN
    RAISE EXCEPTION 'la entrega y la lectura de un mensaje solo las escribe el servidor' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.messages_guard_receipts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.messages_guard_receipts() TO service_role;

DROP TRIGGER IF EXISTS messages_guard_receipts ON public.messages;
CREATE TRIGGER messages_guard_receipts
  BEFORE INSERT OR UPDATE OF delivered_at, read_at ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.messages_guard_receipts();

-- ------------------------------------------------------------
-- La unica puerta para registrar un aviso
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_message_receipts(
  p_workspace_id uuid,
  p_channel_id uuid,
  p_platform_ids text[],
  p_kind text,
  p_at timestamptz DEFAULT now()
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $$
DECLARE
  v_ids text[];
  v_at timestamptz := COALESCE(p_at, now());
  v_count integer;
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('delivered', 'read') THEN
    RAISE EXCEPTION 'tipo de aviso invalido: %', p_kind USING ERRCODE = '22023';
  END IF;
  SELECT array_agg(DISTINCT x) INTO v_ids
  FROM unnest(COALESCE(p_platform_ids, ARRAY[]::text[])) AS x
  WHERE COALESCE(x, '') <> '';
  IF v_ids IS NULL THEN
    RETURN 0;
  END IF;
  -- Un aviso con la hora del proveedor nunca puede quedar en el futuro.
  IF v_at > now() THEN
    v_at := now();
  END IF;

  UPDATE public.messages m
  SET delivered_at = COALESCE(m.delivered_at, v_at),
      read_at = CASE WHEN p_kind = 'read' THEN COALESCE(m.read_at, v_at) ELSE m.read_at END
  FROM public.conversations c
  WHERE m.workspace_id = p_workspace_id
    AND (m.platform_message_id = ANY (v_ids) OR m.platform_native_message_id = ANY (v_ids))
    AND m.direction = 'outbound'
    AND m.status IS DISTINCT FROM 'failed'
    AND m.status IS DISTINCT FROM 'pending'
    -- Sin cambios, sin escritura (avisos repetidos o un «entregado» despues del «leido»).
    AND (m.delivered_at IS NULL OR (p_kind = 'read' AND m.read_at IS NULL))
    AND c.id = m.conversation_id
    AND c.channel_id = p_channel_id;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.record_message_receipts(uuid, uuid, text[], text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_message_receipts(uuid, uuid, text[], text, timestamptz) TO service_role;

-- ------------------------------------------------------------
-- Las tildes de la lista: el ultimo mensaje
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.messages_refresh_last_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_last record;
  v_preview text;
  v_receipt text;  -- 00558
BEGIN
  BEGIN
    -- El ultimo mensaje que existe de verdad (ni fallido ni en vuelo). Incluye
    -- al que se acaba de guardar.
    SELECT m.id, m.direction::text AS direction, m.created_at, m.origin::text AS origin, m.sent_by_user_id,
           m.text, m.transcript, m.attachments,
           m.deleted_for_everyone_at,  -- 00356
           m.delivered_at, m.read_at   -- 00558
    INTO v_last
    FROM public.messages m
    WHERE m.conversation_id = NEW.conversation_id
      AND m.status IS DISTINCT FROM 'failed'
      AND m.status IS DISTINCT FROM 'pending'
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT 1;

    IF v_last.id IS NULL THEN
      RETURN NEW;
    END IF;

    -- 00356: un mensaje borrado "para todos" dice «Mensaje eliminado».
    v_preview := private.message_list_preview(v_last.text, v_last.transcript, v_last.attachments, v_last.deleted_for_everyone_at);

    -- 00558: las tildes, solo si el ultimo es nuestro y no se borro.
    v_receipt := CASE
      WHEN v_last.direction <> 'outbound' OR v_last.deleted_for_everyone_at IS NOT NULL THEN NULL
      WHEN v_last.read_at IS NOT NULL THEN 'read'
      WHEN v_last.delivered_at IS NOT NULL THEN 'delivered'
      ELSE NULL
    END;

    -- Fecha, direccion y preview salen SIEMPRE del ultimo mensaje, no del que
    -- se acaba de guardar. La fecha nunca va para atras.
    UPDATE public.conversations c
    SET last_message_at = GREATEST(c.last_message_at, v_last.created_at),
        last_message_direction = v_last.direction,
        last_message_preview = v_preview,
        last_message_receipt = v_receipt  -- 00558
    WHERE c.id = NEW.conversation_id
      AND (
        c.last_message_at IS NULL
        OR c.last_message_at < v_last.created_at
        OR c.last_message_direction IS DISTINCT FROM v_last.direction
        OR c.last_message_preview IS DISTINCT FROM v_preview
        OR c.last_message_receipt IS DISTINCT FROM v_receipt  -- 00558
      );

    -- El no leido: si lo ultimo que se dijo es nuestro, no hay nada sin leer.
    -- 00558: un aviso de entrega o lectura no es un mensaje nuevo: no toca el no leido.
    IF TG_NAME <> 'messages_zz_last_message_receipt'
       AND v_last.direction = 'outbound'
       AND (v_last.sent_by_user_id IS NOT NULL OR v_last.origin IN ('user', 'external')) THEN
      UPDATE public.conversations c
      SET unread_count = 0
      WHERE c.id = NEW.conversation_id
        AND c.unread_count > 0;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'messages_refresh_last_message: no pude actualizar la conversacion % (%)', NEW.conversation_id, SQLERRM;
  END;
  RETURN NEW;
END;
$$;

-- Un aviso nuevo recalcula las tildes de la lista. Solo cambia algo si el mensaje es el ultimo.
DROP TRIGGER IF EXISTS messages_zz_last_message_receipt ON public.messages;
CREATE TRIGGER messages_zz_last_message_receipt
  AFTER UPDATE OF delivered_at, read_at ON public.messages
  FOR EACH ROW
  WHEN (
    NEW.direction = 'outbound'
    AND (OLD.delivered_at IS DISTINCT FROM NEW.delivered_at OR OLD.read_at IS DISTINCT FROM NEW.read_at)
  )
  EXECUTE FUNCTION public.messages_refresh_last_message();
