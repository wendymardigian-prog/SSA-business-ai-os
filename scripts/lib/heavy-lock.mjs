/**
 * Candados de toda la máquina para las tareas pesadas (la batería completa de tests y la compilación).
 * Con varias sesiones de Claude a la vez, dos de estas tareas juntas ahogan la Mac. Ver CLAUDE.md,
 * «Cómo se compila y se corren los tests».
 *
 * Mismo patrón que el candado de los verify-* (`/private/tmp/ssa-verify.lock`): se toma con `mkdir` (atómico) y
 * se suelta borrando la carpeta. Son candados DISTINTOS: un verify-* casi no usa la máquina (habla con la base), así
 * que puede correr al mismo tiempo que una compilación o la batería completa; lo que no puede es correr junto a otro
 * verify-*.
 * Adentro queda un archivo `owner` con una marca propia: se suelta solo si la marca es la nuestra, así
 * una corrida que se cortó mientras esperaba, o a la que le liberaron el candado por viejo, nunca le
 * borra el candado a otra.
 */
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Un candado más viejo que esto se da por abandonado (una corrida que se cortó sin soltarlo). */
export const STALE_LOCK_MS = 45 * 60 * 1000;
/** Cuánto se espera el turno antes de rendirse. */
export const MAX_WAIT_MS = 30 * 60 * 1000;
/** Cada cuánto se vuelve a probar. */
export const POLL_MS = 15 * 1000;

/**
 * Dónde viven los candados: la misma carpeta que el de los verify-* (`/private/tmp/ssa-verify.lock`), así se ven
 * todos juntos. No se usa `os.tmpdir()` en la Mac porque depende de `TMPDIR`, y una sesión con otra carpeta
 * temporal no vería el candado de las demás. Fuera de la Mac (sin `/private/tmp`), la temporal del sistema.
 * `SSA_LOCK_DIR` la cambia.
 */
export function lockDir() {
  const custom = process.env.SSA_LOCK_DIR?.trim();
  if (custom) return custom;
  return existsSync("/private/tmp") ? "/private/tmp" : tmpdir();
}

export function fullRunLockPath() {
  return process.env.SSA_VITEST_LOCK?.trim() || join(lockDir(), "ssa-vitest-completa.lock");
}

export function tscLockPath() {
  return process.env.SSA_TSC_LOCK?.trim() || join(lockDir(), "ssa-tsc.lock");
}

const sleepSync = (ms) => {
  spawnSync("sleep", [String(ms / 1000)]);
};

/**
 * Toma el candado, esperando el turno si hace falta. Devuelve `{ ok: true, release }` o `{ ok: false }` si
 * pasó `maxWaitMs` sin conseguirlo. `now`, `sleep` y `log` se inyectan para poder probarlo.
 *
 * @returns {{ ok: true, release: () => boolean } | { ok: false }}
 */
export function acquireLock(
  path,
  {
    label = "esta tarea",
    now = Date.now,
    sleep = sleepSync,
    log = console.log,
    maxWaitMs = MAX_WAIT_MS,
    staleMs = STALE_LOCK_MS,
    pollMs = POLL_MS,
  } = {},
) {
  const token = `${process.pid}:${randomUUID()}`;
  const started = now();
  let warned = false;
  for (;;) {
    try {
      mkdirSync(path);
      try {
        writeFileSync(join(path, "owner"), token);
      } catch {
        /* sin la marca igual es nuestro; release lo suelta si no hay marca de otro */
      }
      return { ok: true, release: () => releaseLock(path, token) };
    } catch (err) {
      if (err?.code !== "EEXIST") throw err;
    }
    let age = 0;
    try {
      age = now() - statSync(path).mtimeMs;
    } catch {
      continue; // lo soltaron justo ahora: probar de nuevo
    }
    if (age > staleMs) {
      log(`[candado] El candado de ${label} estaba abandonado: lo libero.`);
      try {
        rmSync(path, { recursive: true, force: true });
      } catch {
        /* otra sesión lo liberó primero */
      }
      continue;
    }
    if (now() - started > maxWaitMs) return { ok: false };
    if (!warned) {
      log(`[candado] Otra sesión está corriendo ${label}. Espero mi turno (${path}).`);
      warned = true;
    }
    sleep(pollMs);
  }
}

/** Suelta el candado solo si sigue siendo nuestro. */
export function releaseLock(path, token) {
  try {
    let owner = null;
    try {
      owner = readFileSync(join(path, "owner"), "utf8");
    } catch {
      owner = null;
    }
    if (owner !== null && owner !== token) return false;
    rmSync(path, { recursive: true, force: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * Corre `fn` (sincrónica, devuelve el código de salida) con el candado tomado y lo suelta siempre, también
 * ante un error o Ctrl+C. Si no consigue el turno, devuelve 1 con un aviso.
 */
export function withLockSync(path, label, fn, opts = {}) {
  const lock = acquireLock(path, { label, ...opts });
  if (!lock.ok) {
    const minutes = Math.max(1, Math.round((opts.maxWaitMs ?? MAX_WAIT_MS) / 60_000));
    console.error(`[candado] Hace ${minutes} minutos que otra sesión corre ${label}. Probá más tarde.`);
    return 1;
  }
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"];
  const onSignal = () => {
    lock.release();
    process.exit(130);
  };
  for (const sig of signals) process.on(sig, onSignal);
  process.on("exit", lock.release);
  try {
    return fn();
  } finally {
    lock.release();
    for (const sig of signals) process.off(sig, onSignal);
    process.off("exit", lock.release);
  }
}
