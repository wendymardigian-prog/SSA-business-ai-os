// Las gemelas del reparto de los eventos rotatorios (00557) contra sus casos compartidos.
//
// `twinsSql()` arma UNA consulta que corre en la base cada caso de
// lib/scheduling/round-robin/{settings,state,pick}.cases.json y devuelve los resultados.
// `compareTwins(result, check)` los compara con lo esperado (que es lo mismo que exige vitest).
// La usan scripts/verify-round-robin.mjs y el ensayo de la migración.

import { readFileSync } from "node:fs";

const read = (name) => JSON.parse(readFileSync(new URL(`../../lib/scheduling/round-robin/${name}`, import.meta.url), "utf8"));

export const SETTINGS_CASES = read("settings.cases.json");
export const STATE_CASES = read("state.cases.json");
export const PICK_CASES = read("pick.cases.json");

const lit = (v) => (v === null || v === undefined ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
const jlit = (v) => `${lit(JSON.stringify(v))}::jsonb`;
const arr = (list) => `ARRAY[${list.map(lit).join(",")}]::text[]`;

export function twinsSql() {
  const settings = SETTINGS_CASES.map((c, i) => `'s${i}', to_jsonb(public.round_robin_settings_problems(${jlit(c.input)}))`);
  const state = STATE_CASES.map(
    (c, i) => `'t${i}', private.round_robin_state(${jlit(c.settings)}, ${jlit(c.rows)}, ${lit(c.now)}::timestamptz, ${lit(c.tz)})`,
  );
  const pick = PICK_CASES.map(
    (c, i) => `'p${i}', private.round_robin_order(${jlit(c.settings)}, ${jlit(c.state)}, ${arr(c.free)}, ${arr(c.reachable)}, ${c.anchor ? jlit(c.anchor) : "NULL"})`,
  );
  // jsonb_build_object acepta hasta 100 argumentos: se arma por partes.
  const chunks = [...settings, ...state, ...pick];
  const objects = [];
  for (let i = 0; i < chunks.length; i += 40) objects.push(`jsonb_build_object(${chunks.slice(i, i + 40).join(", ")})`);
  return `SELECT ${objects.join(" || ")} AS twins`;
}

const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const eq = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

export function compareTwins(result, check) {
  SETTINGS_CASES.forEach((c, i) => {
    check(eq(result[`s${i}`], c.problems), `forma (SQL): ${c.name}`, JSON.stringify(result[`s${i}`]));
  });
  STATE_CASES.forEach((c, i) => {
    const got = result[`t${i}`] ?? {};
    const norm = (o) =>
      Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { count: v.count, real: v.real, bonus: v.bonus, last_at: v.last_at ? Date.parse(v.last_at) : null }]));
    check(eq(norm(got), norm(c.expected)), `conteo (SQL): ${c.name}`, JSON.stringify(got));
  });
  PICK_CASES.forEach((c, i) => {
    check(eq(result[`p${i}`], c.expected), `a quién le toca (SQL): ${c.name}`, JSON.stringify(result[`p${i}`]));
  });
}

// Con --ensayo imprime la consulta, para correrla dentro de la transacción de ensayo.
if (process.argv.includes("--ensayo")) process.stdout.write(`${twinsSql()};\n`);
