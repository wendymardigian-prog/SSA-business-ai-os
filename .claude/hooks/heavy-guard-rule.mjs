// Las reglas del hook heavy-guard.mjs, aparte para poder probarlas (scripts/lib/heavy-guard-rule.test.ts).
//
// shouldBlockVitest: bloquea un `vitest run` (o `vitest` a secas, o `npm run test:watch`) que no nombra ningun archivo ni
// carpeta: eso es la bateria completa. Deja pasar todo lo demas: `vitest run <rutas>`, `vitest related`,
// `npm test`, `npm run test:base`, `npm run test:completa`, `node scripts/test.mjs ...`.
//
// shouldBlockTsc: bloquea `tsc` ejecutado directo (`npx tsc --noEmit`, `node_modules/.bin/tsc`). La
// compilacion va por `npm run typecheck` (scripts/typecheck.mjs): una a la vez en la maquina y con la
// memoria compartida entre copias. Deja pasar `tsc --version`, `-v` y `--help`.

/**
 * Separa el comando en tramos (`;`, `&&`, `||`, `|`, salto de línea). Los separadores dentro de comillas no cuentan:
 * `grep -E "a|vitest|b"` es una búsqueda de texto, no correr los tests. Con una comilla sin cerrar no se sabe qué es
 * cada cosa: devuelve [] y el comando pasa (el aviso nunca traba a la persona).
 */
export function splitSegments(command) {
  const segments = [];
  let current = "";
  let quote = null;
  for (let i = 0; i < command.length; i++) {
    const ch = command[i];
    if (quote) {
      // Dentro de comillas dobles, `\"` no cierra; dentro de simples no hay escapes.
      if (ch === "\\" && quote === '"' && i + 1 < command.length) {
        current += ch + command[++i];
        continue;
      }
      if (ch === quote) quote = null;
      current += ch;
      continue;
    }
    if (ch === "\\" && i + 1 < command.length) {
      current += ch + command[++i];
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    const two = command.slice(i, i + 2);
    if (two === "&&" || two === "||") {
      segments.push(current);
      current = "";
      i++;
      continue;
    }
    if (ch === "|" || ch === ";" || ch === "\n") {
      segments.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  if (quote) return [];
  segments.push(current);
  return segments.map((s) => s.trim()).filter(Boolean);
}

export function shouldBlockVitest(command) {
  if (typeof command !== "string" || !/vitest/.test(command)) return false;
  return splitSegments(command).some(segmentRunsWholeSuite);
}

function segmentRunsWholeSuite(segment) {
  const tokens = segment.match(/"[^"]*"|'[^']*'|\S+/g) ?? [];
  const i = tokens.findIndex((t) => /(^|\/)vitest(\.mjs)?$/.test(t));
  if (i === -1) return false;
  // Solo si vitest es lo que se EJECUTA (`npx vitest`, `NODE_OPTIONS=x npx vitest`), no un argumento (`grep vitest`).
  if (!tokens.slice(0, i).every((t) => LAUNCHERS.has(t) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(t))) return false;
  const rest = tokens.slice(i + 1).map((t) => t.replace(/^["']|["']$/g, ""));
  const sub = rest[0];
  // `vitest related`, `vitest list`, `vitest --version`, etc.: no son la completa.
  if (sub && !sub.startsWith("-") && sub !== "run" && sub !== "watch" && sub !== "dev") return false;
  const afterSub = sub === "run" || sub === "watch" || sub === "dev" ? rest.slice(1) : rest;
  const filters = [];
  for (let k = 0; k < afterSub.length; k++) {
    const t = afterSub[k];
    // Redirecciones (`2>&1`, `> salida.txt`): no son filtros; si apuntan a un archivo, saltearlo tambien.
    if (/^\d*[<>]/.test(t) || t.startsWith("&")) {
      if (/^\d*[<>]+$/.test(t)) k++;
      continue;
    }
    // `--changed` ya limita a lo cambiado: no es la completa.
    if (t === "--changed" || t.startsWith("--changed=")) return false;
    if (t.startsWith("-")) {
      // Flags con valor aparte (`--project x`, `-t nombre`): saltear el valor.
      if (!t.includes("=") && FLAGS_WITH_VALUE.has(t)) k++;
      // `-t`/`--testNamePattern` filtra por nombre, pero igual carga toda la bateria: no cuenta como filtro.
      continue;
    }
    filters.push(t);
  }
  return filters.length === 0;
}

const LAUNCHERS = new Set(["npx", "pnpx", "bunx", "pnpm", "yarn", "npm", "exec", "dlx", "node", "env", "time", "nice", "-y", "--yes", "--"]);

const FLAGS_WITH_VALUE = new Set([
  "-t",
  "--testNamePattern",
  "--project",
  "--reporter",
  "--maxWorkers",
  "--minWorkers",
  "--pool",
  "--config",
  "-c",
  "--root",
  "-r",
  "--dir",
  "--shard",
  "--outputFile",
  "--environment",
]);

/** ¿El comando compila con `tsc` por fuera de `npm run typecheck`? */
export function shouldBlockTsc(command) {
  if (typeof command !== "string" || !/tsc/.test(command)) return false;
  return splitSegments(command).some(segmentRunsTsc);
}

const TSC_HARMLESS = new Set(["--version", "-v", "--help", "-h", "--all"]);

function segmentRunsTsc(segment) {
  const tokens = segment.match(/"[^"]*"|'[^']*'|\S+/g) ?? [];
  const i = tokens.findIndex((t) => /(^|\/)tsc$/.test(t));
  if (i === -1) return false;
  // Solo si tsc es lo que se EJECUTA (`npx tsc`, `NODE_OPTIONS=x npx tsc`), no un argumento (`grep tsc`).
  if (!tokens.slice(0, i).every((t) => LAUNCHERS.has(t) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(t))) return false;
  const rest = tokens.slice(i + 1).map((t) => t.replace(/^["']|["']$/g, ""));
  return !rest.some((t) => TSC_HARMLESS.has(t));
}
