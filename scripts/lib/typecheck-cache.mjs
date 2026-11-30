/**
 * La memoria compartida de la compilación (`npm run typecheck`, scripts/typecheck.mjs).
 *
 * `tsconfig.json` tiene `incremental: true`: tsc guarda en `tsconfig.tsbuildinfo` un hash del contenido de cada
 * archivo y qué le falta revisar. En las copias de `.claude/worktrees/<x>/`, `node_modules` es un symlink y tsc
 * anota sus rutas como `../../../node_modules/…` y las del código como `./lib/…`: todas las copias están a la
 * misma profundidad, así que el tsbuildinfo de una sirve igual para otra. Un archivo con el mismo hash no se
 * vuelve a revisar; uno distinto, sí. El de la carpeta principal NO sirve (ahí la ruta es `./node_modules`).
 */
import { join } from "node:path";
import { lockDir } from "./heavy-lock.mjs";

export const TSBUILDINFO = "tsconfig.tsbuildinfo";

/** ¿Esta carpeta es una copia de `.claude/worktrees/<x>`? Solo esas comparten la memoria. */
export function canShareTscCache(cwd) {
  return typeof cwd === "string" && /[\\/]\.claude[\\/]worktrees[\\/][^\\/]+[\\/]?$/.test(cwd);
}

/** Dónde vive la memoria compartida: junto a los candados (`SSA_TSC_CACHE` la cambia). */
export function tscCacheFile() {
  const dir = process.env.SSA_TSC_CACHE?.trim() || join(lockDir(), "ssa-tsc-cache");
  return join(dir, TSBUILDINFO);
}

/**
 * ¿Conviene traer la compartida antes de compilar? Solo si esta copia puede usarla y la compartida es más nueva
 * que la propia (o la propia no existe). `null` = el archivo no existe.
 */
export function shouldUseSharedCache({ canShare, localMtimeMs, sharedMtimeMs }) {
  if (!canShare || sharedMtimeMs === null) return false;
  return localMtimeMs === null || sharedMtimeMs > localMtimeMs;
}
