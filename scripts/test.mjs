#!/usr/bin/env node
/**
 * Cómo se corren los tests (ver CLAUDE.md, «Cómo se compila y se corren los tests»).
 *
 *   npm test                      → lo cambiado en esta rama + guardias + básicos (lo de cada cierre)
 *   npm run test:base             → solo guardias + básicos
 *   npm run test:completa         → la batería entera, SOLO si la persona la pide (con candado: una a la vez)
 *   node scripts/test.mjs <rutas> → solo esos tests o carpetas
 *
 * Todo corre con el tope de procesos de vitest.config.ts (3 por corrida, `VITEST_MAX_WORKERS` lo cambia).
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { changedSourceFiles, isGuardTest, isSuiteTest, sharedBaseChanges } from "./lib/test-scope.mjs";
import { fullRunLockPath, withLockSync } from "./lib/heavy-lock.mjs";
import { shouldBlockVitest } from "../.claude/hooks/heavy-guard-rule.mjs";

const args = process.argv.slice(2);
const MODES = new Set(["base", "completa", "cambio"]);
// Solo opciones (`--reporter=dot`) NO es «rutas»: sin al menos un archivo o carpeta, `vitest run` es la completa.
// Misma regla que el hook que frena la completa (cuenta `-t nombre` como opción, no como ruta).
const namesPaths = args.length > 0 && !shouldBlockVitest(["vitest", "run", ...args].join(" "));
const mode = MODES.has(args[0]) ? args.shift() : namesPaths ? "rutas" : "cambio";
const extra = args; // opciones o rutas que se pasan tal cual a vitest

function git(cmd) {
  const r = spawnSync("git", cmd, { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : null;
}

function lines(text) {
  return text ? text.split("\n").filter(Boolean) : [];
}

function vitest(vitestArgs) {
  // En Windows, Node no puede lanzar `npx` (ni `npx.cmd`) sin shell (ENOENT/EINVAL); hace falta `shell: true`.
  // En Linux/Mac (CI) se queda sin shell, idéntico a antes. Las rutas del repo no llevan espacios, así que el
  // armado del comando por el shell en Windows es seguro.
  const r = spawnSync("npx", ["vitest", ...vitestArgs], { stdio: "inherit", shell: process.platform === "win32" });
  return r.status ?? 1;
}

function guardTests() {
  return lines(git(["ls-files", "*.test.ts"]))
    .filter(isSuiteTest)
    .filter((f) => existsSync(f) && isGuardTest(readFileSync(f, "utf8")));
}

function basicTests() {
  const json = JSON.parse(readFileSync("scripts/test-basicos.json", "utf8"));
  return Object.entries(json)
    .filter(([k]) => !k.startsWith("_"))
    .flatMap(([, v]) => v)
    .filter((f) => existsSync(f));
}

/** La base contra la que se mide «lo cambiado»: donde esta rama se separó de main. */
function mergeBase() {
  for (const ref of ["origin/main", "main"]) {
    const base = git(["merge-base", "HEAD", ref]);
    if (base) return { base, ref };
  }
  return null;
}

function changedFiles() {
  const mb = mergeBase();
  const committed = mb ? lines(git(["diff", "--name-only", `${mb.base}...HEAD`])) : [];
  const uncommitted = lines(git(["diff", "--name-only", "HEAD"]));
  const untracked = lines(git(["ls-files", "--others", "--exclude-standard"]));
  return { all: [...committed, ...uncommitted, ...untracked], ref: mb?.ref ?? null };
}

function runAlways(label, files) {
  const always = [...new Set(files)].sort();
  console.log(`\n[tests] ${label}: ${always.length} archivos.\n`);
  return vitest(["run", ...always, ...extra]);
}

if (mode === "rutas") {
  process.exit(vitest(["run", ...extra]));
}

if (mode === "base") {
  const guards = guardTests();
  const basics = basicTests();
  console.log(`[tests] Guardias: ${guards.length} · Básicos: ${basics.length}`);
  process.exit(runAlways("Guardias + básicos", [...guards, ...basics]));
}

if (mode === "completa") {
  process.exit(
    withLockSync(fullRunLockPath(), "la batería completa", () => {
      console.log("[tests] Batería completa (pedida por la persona).\n");
      return vitest(["run", ...extra]);
    }),
  );
}

// mode === "cambio"
const { all, ref } = changedFiles();
const sources = changedSourceFiles(all, existsSync);
const shared = sharedBaseChanges(all);
const guards = guardTests();
const basics = basicTests();

console.log(
  `[tests] Cambiado ${ref ? `desde ${ref}` : "(sin main para comparar: solo lo sin commitear)"}: ${sources.length} archivos de código.`,
);
console.log(`[tests] Siempre: ${guards.length} guardias + ${basics.length} básicos.`);
if (shared.length) {
  console.log(
    `[tests] OJO: cambió ${shared.join(", ")}, que afecta a toda la batería. ` +
      "Recomendale a la persona correr la completa (npm run test:completa).",
  );
}

if (!sources.length) {
  process.exit(runAlways("Sin código cambiado: guardias + básicos", [...guards, ...basics]));
}

console.log(`\n[tests] Relacionados con lo cambiado + guardias + básicos.\n`);
process.exit(vitest(["related", "--run", ...sources, ...new Set([...guards, ...basics]), ...extra]));
