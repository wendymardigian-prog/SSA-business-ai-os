#!/usr/bin/env node
/**
 * Volver a escribir la descripción de Google de las reuniones que vienen (1/12/2026): el teléfono como link a WhatsApp,
 * el texto de cada pregunta de la agenda y las respuestas del formulario del que viene cada reunión.
 *
 * Las reuniones nuevas ya salen así; las que ya estaban en Google no cambian solas. Este script encola un
 * `booking_google_sync` con `refresh_description` (solo la descripción, `sendUpdates=none`: Google NO avisa a los
 * invitados) para cada reunión:
 *   - que todavía no empezó (`start_at >= now()`),
 *   - no cancelada,
 *   - con evento en Google (`google_event_id`),
 *   - que no vino desde Google (`metadata.google_import`: esas conservan la descripción escrita allá).
 * La clave de dedupe `booking-desc:<id>` evita dos iguales pendientes (correrlo dos veces no duplica).
 *
 *   node scripts/refresh-booking-descriptions.mjs --dry-run    # solo cuenta: no escribe nada
 *   node scripts/refresh-booking-descriptions.mjs --aplicar    # encola los refrescos
 */
import { execFileSync } from "node:child_process";
import { dbTargetArgs } from "./lib/db-target.mjs";

const apply = process.argv.includes("--aplicar");
const dry = process.argv.includes("--dry-run");
if (apply === dry) {
  console.error("Usá --dry-run (no escribe) o --aplicar.");
  process.exit(2);
}

const TARGETS = `
  SELECT b.id, b.form_submission_id
    FROM public.bookings b
   WHERE b.start_at >= now()
     AND b.status_group <> 'cancelled'
     AND b.google_event_id IS NOT NULL
     AND NOT (coalesce(b.metadata, '{}'::jsonb) ? 'google_import')
`;

const QUERY = apply
  ? `
WITH targets AS (${TARGETS}),
inserted AS (
  INSERT INTO public.scheduled_jobs (type, payload, run_at, status, dedupe_key)
  SELECT 'booking_google_sync',
         jsonb_build_object('booking_id', t.id, 'action', 'refresh_description'),
         now(),
         'pending',
         'booking-desc:' || t.id
    FROM targets t
   WHERE NOT EXISTS (
     SELECT 1 FROM public.scheduled_jobs j
      WHERE j.dedupe_key = 'booking-desc:' || t.id AND j.status = 'pending'
   )
  RETURNING 1
)
SELECT (SELECT count(*) FROM targets) AS reuniones,
       (SELECT count(*) FROM targets WHERE form_submission_id IS NOT NULL) AS con_formulario,
       (SELECT count(*) FROM inserted) AS encoladas;
`
  : `
WITH targets AS (${TARGETS})
SELECT count(*) AS reuniones,
       count(*) FILTER (WHERE form_submission_id IS NOT NULL) AS con_formulario,
       0 AS encoladas
  FROM targets;
`;

try {
  const out = execFileSync("supabase", ["db", "query", ...dbTargetArgs(), QUERY], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 16 * 1024 * 1024, timeout: 300_000 });
  const rows = JSON.parse(out).rows ?? [];
  const r = rows[rows.length - 1] ?? {};
  console.log(apply ? "Aplicado:" : "Ensayo (no se escribió nada):");
  console.log(`  reuniones próximas con evento en Google: ${r.reuniones ?? 0}`);
  console.log(`  de esas, unidas a una respuesta de formulario: ${r.con_formulario ?? 0}`);
  if (apply) console.log(`  refrescos encolados: ${r.encoladas ?? 0} (salen en el próximo minuto, sin avisar a los invitados)`);
} catch (e) {
  console.error("No pude correr el script:", `${e.stderr ?? ""}${e.message ?? ""}`.slice(0, 600));
  process.exit(1);
}
