#!/usr/bin/env node
/**
 * Recuperar en la bandeja los WhatsApp que mandó «Enviar WhatsApp a un número» a un contacto que todavía no tenía chat.
 * De una vez.
 *
 * Hasta este arreglo, si el número era de un contacto sin conversación en ese canal (agendó o llenó un formulario y
 * nunca escribió), el mensaje salía «por afuera» y solo quedaba en el historial del flujo
 * (`analytics_events.whatsapp_number_sent`, con el número, el texto y el canal). Cuando la persona contestaba, el chat
 * arrancaba con su respuesta, sin lo que le habíamos mandado.
 *
 * Por cada envío así de los últimos N días (60 por defecto) que no tiene un saliente guardado que empiece igual en
 * ±3 minutos (el historial guarda el texto cortado a 500 caracteres: uno que pudo quedar cortado no se recupera):
 *   - si el contacto no estaba vinculado al número, lo vincula (`contact_channels`) con el número al que se mandó; si ese
 *     número ya es de OTRO contacto en el canal, no toca nada y lo cuenta aparte;
 *   - si no tenía conversación en el canal, se la abre como historia: sin no leídos, sin responsable y cerrada si el
 *     último mensaje recuperado tiene más de 7 días (como la importación del historial);
 *   - guarda el mensaje en su hora real como un saliente de la automatización (`origin = 'flow'`, `status = 'sent'`).
 * Correrlo dos veces no repite nada.
 *
 *   node scripts/backfill-whatsapp-number-sends.mjs --dry-run      # no escribe nada: lo corre en una transacción que se deshace
 *   node scripts/backfill-whatsapp-number-sends.mjs --aplicar
 *   node scripts/backfill-whatsapp-number-sends.mjs --dry-run --dias=90
 */
import { execFileSync } from "node:child_process";
import { dbTargetArgs } from "./lib/db-target.mjs";

const apply = process.argv.includes("--aplicar");
const dry = process.argv.includes("--dry-run");
if (apply === dry) {
  console.error("Usá --dry-run (no escribe) o --aplicar.");
  process.exit(2);
}
const daysArg = process.argv.find((a) => a.startsWith("--dias="));
const days = daysArg ? Number(daysArg.slice("--dias=".length)) : 60;
if (!Number.isInteger(days) || days < 1 || days > 365) {
  console.error("--dias tiene que ser un número entero entre 1 y 365.");
  process.exit(2);
}

const QUERY = `
BEGIN;

CREATE TEMP TABLE bf ON COMMIT DROP AS
SELECT e.id AS event_id,
       e.workspace_id,
       e.flow_id,
       e.contact_id,
       (e.metadata ->> 'channelId')::uuid AS channel_id,
       e.metadata ->> 'nodeId' AS node_id,
       e.metadata ->> 'to' AS phone,
       e.metadata ->> 'text' AS text,
       e.created_at
  FROM public.analytics_events e
  JOIN public.contacts ct ON ct.id = e.contact_id AND ct.deleted_at IS NULL
  JOIN public.channels ch ON ch.id = (e.metadata ->> 'channelId')::uuid AND ch.workspace_id = e.workspace_id AND ch.platform = 'whatsapp'
 WHERE e.event_type = 'whatsapp_number_sent'
   AND e.contact_id IS NOT NULL
   AND e.created_at > now() - interval '${days} days'
   AND coalesce(e.metadata ->> 'text', '') <> ''
   AND coalesce(e.metadata ->> 'to', '') <> ''
   AND NOT EXISTS (
     SELECT 1
       FROM public.messages m
       JOIN public.conversations c ON c.id = m.conversation_id
      WHERE c.contact_id = e.contact_id
        AND c.channel_id = (e.metadata ->> 'channelId')::uuid
        AND m.direction = 'outbound'
        -- El historial guarda el texto cortado a 500: se compara por el comienzo.
        AND starts_with(coalesce(m.text, ''), left(e.metadata ->> 'text', 80))
        AND m.created_at BETWEEN e.created_at - interval '3 minutes' AND e.created_at + interval '3 minutes'
   );

-- Un texto que pudo quedar cortado (el historial guarda hasta 500 caracteres) no se recupera: guardaría medio mensaje.
CREATE TEMP TABLE bf_long ON COMMIT DROP AS SELECT b.* FROM bf b WHERE char_length(b.text) >= 480;
DELETE FROM bf b USING bf_long l WHERE l.event_id = b.event_id;

-- 1. El vínculo con el número, si no lo tenía. Un número que ya es de otro contacto en el canal no se toca.
INSERT INTO public.contact_channels (contact_id, channel_id, platform_sender_id)
SELECT DISTINCT ON (b.contact_id, b.channel_id) b.contact_id, b.channel_id, b.phone
  FROM bf b
 WHERE NOT EXISTS (SELECT 1 FROM public.contact_channels cc WHERE cc.contact_id = b.contact_id AND cc.channel_id = b.channel_id)
 ORDER BY b.contact_id, b.channel_id, b.created_at
ON CONFLICT DO NOTHING;

-- Lo que quedó sin vínculo (el número es de otro contacto) no se recupera.
CREATE TEMP TABLE bf_skip ON COMMIT DROP AS
SELECT b.* FROM bf b
 WHERE NOT EXISTS (SELECT 1 FROM public.contact_channels cc WHERE cc.contact_id = b.contact_id AND cc.channel_id = b.channel_id);
DELETE FROM bf b USING bf_skip s WHERE s.event_id = b.event_id;

-- 2. La conversación, si no la tenía: como historia.
CREATE TEMP TABLE bf_new_conv ON COMMIT DROP AS
SELECT b.workspace_id, b.channel_id, b.contact_id, max(b.created_at) AS last_at
  FROM bf b
 WHERE NOT EXISTS (SELECT 1 FROM public.conversations c WHERE c.contact_id = b.contact_id AND c.channel_id = b.channel_id)
 GROUP BY b.workspace_id, b.channel_id, b.contact_id;

INSERT INTO public.conversations (workspace_id, channel_id, contact_id, platform, status, closed_at, unread_count, last_message_at, last_message_preview, last_message_direction)
SELECT n.workspace_id, n.channel_id, n.contact_id, 'whatsapp',
       CASE WHEN n.last_at < now() - interval '7 days' THEN 'closed' ELSE 'open' END,
       CASE WHEN n.last_at < now() - interval '7 days' THEN now() ELSE NULL END,
       0, n.last_at, NULL, NULL
  FROM bf_new_conv n
ON CONFLICT DO NOTHING;

-- 3. Los mensajes, en su hora real.
INSERT INTO public.messages (workspace_id, conversation_id, direction, text, status, origin, sent_by_flow_id, sent_by_node_id, created_at)
SELECT b.workspace_id, c.id, 'outbound', b.text, 'sent', 'flow', b.flow_id, b.node_id, b.created_at
  FROM bf b
  JOIN public.conversations c ON c.contact_id = b.contact_id AND c.channel_id = b.channel_id
 ORDER BY b.created_at;

SELECT (SELECT count(*) FROM bf) AS mensajes,
       (SELECT count(DISTINCT contact_id) FROM bf) AS personas,
       (SELECT count(*) FROM bf_new_conv) AS chats_nuevos,
       (SELECT count(*) FROM bf_new_conv WHERE last_at < now() - interval '7 days') AS chats_nuevos_cerrados,
       (SELECT count(*) FROM bf_skip) AS salteados_numero_de_otro,
       (SELECT count(*) FROM bf_long) AS salteados_texto_cortado,
       (SELECT coalesce(json_agg(json_build_object('cuando', b.created_at, 'contacto', ct.display_name, 'chat_nuevo', n.contact_id IS NOT NULL) ORDER BY b.created_at), '[]'::json)
          FROM bf b
          JOIN public.contacts ct ON ct.id = b.contact_id
          LEFT JOIN bf_new_conv n ON n.contact_id = b.contact_id AND n.channel_id = b.channel_id) AS detalle;

${apply ? "COMMIT;" : "ROLLBACK;"}
`;

try {
  const out = execFileSync("supabase", ["db", "query", ...dbTargetArgs(), QUERY], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 16 * 1024 * 1024, timeout: 600_000 });
  const rows = JSON.parse(out).rows ?? [];
  const r = rows[rows.length - 1] ?? {};
  console.log(apply ? "Aplicado:" : "Ensayo (no se escribió nada):");
  console.log(`  mensajes recuperados: ${r.mensajes ?? 0} (a ${r.personas ?? 0} personas)`);
  console.log(`  chats nuevos: ${r.chats_nuevos ?? 0} (cerrados por tener más de 7 días: ${r.chats_nuevos_cerrados ?? 0})`);
  console.log(`  salteados porque el número es de otro contacto: ${r.salteados_numero_de_otro ?? 0}`);
  console.log(`  salteados porque el texto pudo quedar cortado: ${r.salteados_texto_cortado ?? 0}`);
  const detail = typeof r.detalle === "string" ? JSON.parse(r.detalle) : (r.detalle ?? []);
  for (const d of detail) console.log(`    ${String(d.cuando).slice(0, 16)}  ${d.contacto}${d.chat_nuevo ? "  (chat nuevo)" : ""}`);
} catch (e) {
  console.error("No pude correr el backfill:", `${e.stderr ?? ""}${e.message ?? ""}`.slice(0, 800));
  process.exit(1);
}
