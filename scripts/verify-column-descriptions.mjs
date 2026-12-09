#!/usr/bin/env node
/**
 * Las tablas más consultadas por el MCP tienen una descripción en cada columna (00559, docs/mcp.md).
 *
 * El MCP le muestra a la IA esas descripciones con `describir_tabla` (salen de COMMENT ON, por el OpenAPI de
 * PostgREST). Una columna sin descripción la deja adivinando qué es. Este script SOLO LEE el catálogo de la base y
 * lista lo que falta. Sale con código 1 si falta algo.
 *
 *   node scripts/verify-column-descriptions.mjs          # la base vinculada (ver scripts/lib/db-target.mjs)
 *
 * Una tabla nueva que el MCP consulta mucho se suma acá y a una migración de descripciones.
 */

import { execFileSync } from "node:child_process";
import { dbTargetArgs } from "./lib/db-target.mjs";

export const DESCRIBED_TABLES = [
  ["public", "bookings"],
  ["public", "contacts"],
  ["public", "sales"],
  ["public", "payments"],
  ["public", "contact_touches"],
  ["public", "conversations"],
  ["public", "messages"],
  ["public", "calls"],
  ["public", "form_submissions"],
  ["public", "tasks"],
  ["public", "products"],
  ["public", "product_variants"],
  ["public", "expenses"],
  ["public", "commissions"],
  ["public", "meta_ads"],
  ["public", "meta_ads_insights_daily"],
  ["public", "social_posts"],
  ["public", "content_posts"],
  ["public", "broadcasts"],
  ["public", "flow_sessions"],
  ["public", "event_types"],
  ["public", "booking_categories"],
  ["public", "agent_runs"],
  ["public", "contact_status_changes"],
  ["public", "email_log"],
  ["app_servicio", "services"],
  ["app_servicio", "service_items"],
  ["app_servicio", "service_phases"],
];

function sql(query) {
  const out = execFileSync("supabase", ["db", "query", ...dbTargetArgs(), query], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  return JSON.parse(out).rows ?? [];
}

const values = DESCRIBED_TABLES.map(([s, t]) => `('${s}','${t}')`).join(",");
const rows = sql(`
  with t(sch, tbl) as (values ${values})
  select t.sch || '.' || t.tbl as tabla,
         to_regclass(t.sch || '.' || t.tbl) is not null as existe,
         case when to_regclass(t.sch || '.' || t.tbl) is null then null
              else obj_description(to_regclass(t.sch || '.' || t.tbl), 'pg_class') is not null end as tabla_descrita,
         (select coalesce(json_agg(a.attname order by a.attnum), '[]'::json)
            from pg_attribute a
           where a.attrelid = to_regclass(t.sch || '.' || t.tbl) and a.attnum > 0 and not a.attisdropped
             and col_description(a.attrelid, a.attnum) is null) as sin_descripcion
    from t
`);

let missing = 0;
for (const r of rows) {
  if (!r.existe) {
    console.log(`·  ${r.tabla}: no existe en esta base (se saltea)`);
    continue;
  }
  const cols = r.sin_descripcion ?? [];
  const problems = [...(r.tabla_descrita ? [] : ["(la tabla)"]), ...cols];
  missing += problems.length;
  console.log(`${problems.length === 0 ? "✓" : "✗"}  ${r.tabla}${problems.length ? `: ${problems.join(", ")}` : ""}`);
}
console.log(missing === 0 ? "\nTodas descriptas." : `\nFaltan ${missing} descripciones.`);
process.exit(missing === 0 ? 0 : 1);
