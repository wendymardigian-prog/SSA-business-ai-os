#!/usr/bin/env node
// Hook de Claude Code (PreToolUse, Bash): frena las dos tareas pesadas cuando se corren por fuera
// de sus comandos. Con varias sesiones a la vez, colapsaban la maquina. Ver CLAUDE.md, «Como se
// compila y se corren los tests».
//  - `vitest run` sin archivos: es la bateria COMPLETA (~1.900 archivos). Solo si la persona la pide,
//    con `npm run test:completa` (con candado). Lo de cada cierre es `npm test`.
//  - `tsc` directo: la compilacion va por `npm run typecheck` (una a la vez y con memoria compartida).
//
// Regla de oro: este archivo NUNCA puede trabar a la persona. Cualquier cosa rara
// (sin entrada, JSON roto, otro tipo de comando) termina en silencio con exit 0.

import { shouldBlockTsc, shouldBlockVitest } from "./heavy-guard-rule.mjs";

const VITEST_REASON =
  "La bateria completa de tests solo se corre si la persona la pide. " +
  "Para cerrar un cambio usa `npm test` (lo cambiado + guardias + basicos); " +
  "para tests puntuales, `npx vitest run <archivos o carpetas>`; " +
  "si la persona pidio la completa, `npm run test:completa`.";

const TSC_REASON =
  "Compila con `npm run typecheck`: una sola compilacion a la vez en la maquina, con memoria " +
  "compartida entre copias y la memoria de node ya subida. No corras `tsc` directo.";

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (input += chunk));
process.stdin.on("error", () => process.exit(0));
process.stdin.on("end", () => {
  let command = "";
  try {
    const data = JSON.parse(input);
    if (data?.tool_name !== "Bash") process.exit(0);
    command = String(data?.tool_input?.command ?? "");
  } catch {
    process.exit(0);
  }
  let reason = null;
  try {
    if (shouldBlockVitest(command)) reason = VITEST_REASON;
    else if (shouldBlockTsc(command)) reason = TSC_REASON;
  } catch {
    process.exit(0);
  }
  if (!reason) process.exit(0);

  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: reason,
      },
    }),
  );
  process.exit(0);
});
