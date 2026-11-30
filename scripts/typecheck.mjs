#!/usr/bin/env node
/**
 * `npm run typecheck`: la compilación de cada cierre (ver CLAUDE.md, «Cómo se compila y se corren los tests»).
 *
 *  - Una sola compilación a la vez en toda la máquina (candado `/private/tmp/ssa-tsc.lock`, o `SSA_TSC_LOCK`).
 *  - En una copia de `.claude/worktrees/<x>`, arranca con la memoria que dejó la última compilación de cualquier
 *    copia (scripts/lib/typecheck-cache.mjs), así solo vuelve a revisar lo que cambió.
 *  - Con 6 GB para node: sin eso, tsc se quedaba sin memoria en este proyecto y había que empezar de nuevo.
 *
 * Revisa lo mismo que `tsc --noEmit -p .` y sale con su mismo código.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, renameSync, statSync, utimesSync } from "node:fs";
import { dirname, join } from "node:path";
import { tscLockPath, withLockSync } from "./lib/heavy-lock.mjs";
import { canShareTscCache, shouldUseSharedCache, TSBUILDINFO, tscCacheFile } from "./lib/typecheck-cache.mjs";

const TSC_BIN = join("node_modules", "typescript", "bin", "tsc");

function mtimeOrNull(path) {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return null;
  }
}

function saveShared(shared) {
  try {
    mkdirSync(dirname(shared), { recursive: true });
    const tmp = `${shared}.${process.pid}.tmp`;
    copyFileSync(TSBUILDINFO, tmp);
    renameSync(tmp, shared);
    // Misma fecha que la propia: la próxima compilación de ESTA copia no la vuelve a traer (es la misma).
    const mtime = statSync(TSBUILDINFO).mtime;
    utimesSync(shared, mtime, mtime);
  } catch (err) {
    console.log(`[typecheck] No pude guardar la memoria compartida (${err?.code ?? "error"}); la compilación vale igual.`);
  }
}

if (!existsSync(TSC_BIN)) {
  console.error("[typecheck] No encuentro TypeScript en node_modules. Corré `npm install` (o enlazá node_modules) primero.");
  process.exit(1);
}

const canShare = canShareTscCache(process.cwd());
const shared = tscCacheFile();

const code = withLockSync(tscLockPath(), "una compilación", () => {
  let usedShared = false;
  const sharedMtimeMs = mtimeOrNull(shared);
  if (shouldUseSharedCache({ canShare, localMtimeMs: mtimeOrNull(TSBUILDINFO), sharedMtimeMs })) {
    try {
      copyFileSync(shared, TSBUILDINFO);
      usedShared = true;
    } catch {
      usedShared = false; // sin la compartida compila en frío: más lento, mismo resultado
    }
  }

  const memoryFlag = /max-old-space-size/.test(process.env.NODE_OPTIONS ?? "") ? [] : ["--max-old-space-size=6144"];
  console.log(
    `[typecheck] Compilando${usedShared ? " con la memoria compartida" : canShare && sharedMtimeMs === null ? " (sin memoria compartida todavía)" : ""}…`,
  );
  const started = Date.now();
  const r = spawnSync(process.execPath, [...memoryFlag, TSC_BIN, "--noEmit", "-p", "."], { stdio: "inherit" });
  const seconds = Math.round((Date.now() - started) / 1000);
  const status = r.status ?? 1;

  // tsc escribe el tsbuildinfo también cuando encuentra errores de tipos: igual sirve para la próxima.
  if (canShare && existsSync(TSBUILDINFO) && r.status !== null) saveShared(shared);

  console.log(`[typecheck] ${status === 0 ? "Sin errores" : "Con errores"} en ${seconds} s.`);
  return status;
});

process.exit(code);
