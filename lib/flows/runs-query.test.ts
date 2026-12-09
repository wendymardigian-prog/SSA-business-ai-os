import { describe, expect, it } from "vitest";
import { RUN_STATES, deriveRunState, type RunState, type RunStateInput } from "./runs";
import { runStatesFilter } from "./runs-query";

/**
 * El filtro de estados de las ejecuciones es un `or` de PostgREST. Para probar que dice lo mismo que `deriveRunState`
 * sin una base, se evalua aca con un lector chico de esa gramatica (`and(...)`, `or(...)`, `col.op.valor`).
 */
type Row = RunStateInput & Record<string, unknown>;

function splitTop(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") depth++;
    else if (s[i] === ")") depth--;
    else if (s[i] === "," && depth === 0) {
      parts.push(s.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(s.slice(start));
  return parts;
}

function literal(v: string): unknown {
  return v === "true" ? true : v === "false" ? false : v === "null" ? null : v;
}

function evalCond(cond: string, row: Row): boolean {
  const group = /^(and|or)\((.*)\)$/.exec(cond);
  if (group) {
    const parts = splitTop(group[2]).map((c) => evalCond(c, row));
    return group[1] === "and" ? parts.every(Boolean) : parts.some(Boolean);
  }
  const [col, ...rest] = cond.split(".");
  const value = row[col] ?? null;
  const negated = rest[0] === "not";
  const [op, raw] = negated ? [rest[1], rest[2]] : [rest[0], rest[1]];
  const expected = literal(raw);
  if (op !== "eq" && op !== "is" && op !== "neq") throw new Error(`operador desconocido: ${op}`);
  const result = op === "neq" ? value !== expected : value === expected;
  return negated ? !result : result;
}

const matches = (filter: string, row: Row) => evalCond(`or(${filter})`, row);

const base = { status: "active", waiting_for_input: false, waiting_until: null, error_message: null, has_failed_step: false };
const rows: Row[] = [
  { ...base },
  { ...base, waiting_for_input: true },
  { ...base, waiting_until: "2026-11-05T10:00:00Z" },
  { ...base, status: "completed" },
  { ...base, status: "completed", has_failed_step: true },
  { ...base, status: "cancelled", error_message: "algo fallo" },
  { ...base, status: "cancelled", has_failed_step: true },
  { ...base, status: "cancelled" },
  { ...base, status: "expired" },
];

describe("runStatesFilter", () => {
  it("sin estados elegidos no filtra", () => {
    expect(runStatesFilter([])).toBeNull();
  });

  it.each(RUN_STATES.map((s) => [s]))("un solo estado (%s) deja exactamente las que deriveRunState llama asi", (state) => {
    const filter = runStatesFilter([state as RunState])!;
    for (const row of rows) expect(matches(filter, row)).toBe(deriveRunState(row) === state);
  });

  it("varios estados son «cualquiera de estos», incluido «Terminó con fallos»", () => {
    const picked: RunState[] = ["con_fallos", "fallo", "esperando"];
    const filter = runStatesFilter(picked)!;
    for (const row of rows) expect(matches(filter, row)).toBe(picked.includes(deriveRunState(row)));
  });

  it("todos los estados juntos dejan todo", () => {
    const filter = runStatesFilter([...RUN_STATES])!;
    for (const row of rows) expect(matches(filter, row)).toBe(true);
  });

  it("un repetido no duplica la condicion", () => {
    expect(runStatesFilter(["termino", "termino"])).toBe(runStatesFilter(["termino"]));
  });
});
