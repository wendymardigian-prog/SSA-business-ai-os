#!/usr/bin/env node
// @plantilla-quitar(servicios)
/**
 * Corregir los servicios de un Evento que arrancaron en otra fecha (00547). De una vez, por instalación.
 *
 * Desde la 00547 un servicio de un Evento con fecha cargada empieza SIEMPRE en la fecha del evento. Los que se crearon
 * antes pueden haber arrancado el día del pago. Este script los lista y, con --aplicar, les pone la fecha del evento
 * por el mismo camino que «Editar fechas» (`app_servicio.svc_set_dates`, motivo «Fecha del evento»): recalcula los
 * plazos del camino y queda en el historial. El fin conserva la misma duración que tenía.
 *
 *   node scripts/fix-event-service-starts.mjs --dry-run    # solo lista, no escribe nada
 *   node scripts/fix-event-service-starts.mjs --aplicar    # corrige (con el OK de quien administra el negocio)
 *
 * Solo toca servicios activos o pausados. Uno por confirmar se corrige solo al confirmarlo; uno terminado o
 * cancelado no se toca.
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
  SELECT s.id, p.name AS producto, v.name AS variante, s.status, s.starts_on, s.ends_on, v.event_date,
         CASE WHEN s.ends_on IS NOT NULL AND s.starts_on IS NOT NULL THEN v.event_date + (s.ends_on - s.starts_on) END AS new_end
    FROM app_servicio.services s
    JOIN public.products p ON p.id = s.product_id
    JOIN public.product_variants v ON v.id = s.product_variant_id
   WHERE p.product_type = 'evento' AND v.event_date IS NOT NULL
     AND s.status IN ('active', 'paused') AND s.starts_on IS DISTINCT FROM v.event_date`;

const QUERY = apply
  ? `
CREATE TEMP TABLE fix_result (id uuid, producto text, variante text, starts_on date, event_date date, ok boolean, error text);
DO $$
DECLARE r record;
BEGIN
  FOR r IN ${TARGETS} LOOP
    BEGIN
      PERFORM app_servicio.as_system();
      PERFORM app_servicio.svc_set_dates(r.id, jsonb_build_object('starts_on', r.event_date, 'ends_on', r.new_end, 'reason', 'Fecha del evento'));
      INSERT INTO fix_result VALUES (r.id, r.producto, r.variante, r.starts_on, r.event_date, true, NULL);
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO fix_result VALUES (r.id, r.producto, r.variante, r.starts_on, r.event_date, false, SQLERRM);
    END;
  END LOOP;
END $$;
SELECT * FROM fix_result ORDER BY producto, variante;`
  : `SELECT id, producto, variante, status, starts_on, event_date, new_end FROM (${TARGETS}) t ORDER BY producto, variante, starts_on;`;

try {
  const out = execFileSync("supabase", ["db", "query", ...dbTargetArgs(), QUERY], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 16 * 1024 * 1024, timeout: 600_000 });
  const rows = JSON.parse(out).rows ?? [];
  if (!rows.length) {
    console.log("No hay servicios de eventos con otra fecha de inicio.");
    process.exit(0);
  }
  console.log(apply ? "Aplicado:" : "Servicios a corregir (no se escribió nada):");
  for (const r of rows) {
    const what = `${r.producto} · ${r.variante}: ${r.starts_on} → ${r.event_date}`;
    console.log(apply ? `  ${r.ok ? "✓" : "✗"} ${what}${r.error ? ` (${r.error})` : ""}` : `  ${what} (${r.status}) [${r.id}]`);
  }
} catch (e) {
  console.error("No pude correr la corrección:", `${e.stderr ?? ""}${e.message ?? ""}`.slice(0, 600));
  process.exit(1);
}
