import { existsSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { acquireLock, releaseLock } from "./heavy-lock.mjs";
import { canShareTscCache, shouldUseSharedCache } from "./typecheck-cache.mjs";

/**
 * `npm run typecheck` (scripts/typecheck.mjs): una compilación a la vez en la máquina y con la memoria compartida
 * entre las copias de `.claude/worktrees`. Esto fija cuándo se comparte la memoria y cómo se comporta el candado
 * (el mismo que usa `npm run test:completa`).
 */
describe("canShareTscCache", () => {
  it("solo las copias de .claude/worktrees/<x> comparten la memoria", () => {
    expect(canShareTscCache("/Users/a/SSA-business-ai-os/.claude/worktrees/mi-copia")).toBe(true);
    expect(canShareTscCache("/Users/a/SSA-business-ai-os/.claude/worktrees/mi-copia/")).toBe(true);
    expect(canShareTscCache("/Users/a/SSA-business-ai-os")).toBe(false);
    expect(canShareTscCache("/Users/a/SSA-business-ai-os/.claude/worktrees/mi-copia/lib")).toBe(false);
    expect(canShareTscCache("/Users/a/SSA-business-ai-os/.claude/worktrees")).toBe(false);
    expect(canShareTscCache(undefined as unknown as string)).toBe(false);
  });
});

describe("shouldUseSharedCache", () => {
  it("trae la compartida si es más nueva o si la propia no existe", () => {
    expect(shouldUseSharedCache({ canShare: true, localMtimeMs: null, sharedMtimeMs: 5 })).toBe(true);
    expect(shouldUseSharedCache({ canShare: true, localMtimeMs: 4, sharedMtimeMs: 5 })).toBe(true);
  });

  it("no la trae si la propia es igual o más nueva, si no hay compartida o si no se puede compartir", () => {
    expect(shouldUseSharedCache({ canShare: true, localMtimeMs: 5, sharedMtimeMs: 5 })).toBe(false);
    expect(shouldUseSharedCache({ canShare: true, localMtimeMs: 6, sharedMtimeMs: 5 })).toBe(false);
    expect(shouldUseSharedCache({ canShare: true, localMtimeMs: null, sharedMtimeMs: null })).toBe(false);
    expect(shouldUseSharedCache({ canShare: false, localMtimeMs: null, sharedMtimeMs: 5 })).toBe(false);
  });
});

describe("el candado de las tareas pesadas", () => {
  const dirs: string[] = [];
  const tempLock = () => {
    const dir = mkdtempSync(join(tmpdir(), "ssa-lock-test-"));
    dirs.push(dir);
    return join(dir, "tarea.lock");
  };
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  const quiet = { log: () => {}, sleep: () => {} };

  it("se toma, se suelta y se puede volver a tomar", () => {
    const path = tempLock();
    const a = acquireLock(path, quiet);
    expect(a.ok).toBe(true);
    expect(existsSync(path)).toBe(true);
    if (a.ok) a.release();
    expect(existsSync(path)).toBe(false);
    const b = acquireLock(path, quiet);
    expect(b.ok).toBe(true);
    if (b.ok) b.release();
  });

  it("mientras otra lo tiene, espera y se rinde pasado el máximo sin tocar el ajeno", () => {
    const path = tempLock();
    const owner = acquireLock(path, quiet);
    expect(owner.ok).toBe(true);
    let t = Date.now();
    const logs: string[] = [];
    const waiter = acquireLock(path, {
      now: () => t,
      sleep: (ms: number) => {
        t += ms;
      },
      log: (m: string) => logs.push(m),
      maxWaitMs: 60_000,
      staleMs: 10 * 60_000,
    });
    expect(waiter.ok).toBe(false);
    expect(logs.some((m) => m.includes("Espero mi turno"))).toBe(true);
    expect(existsSync(path)).toBe(true);
    if (owner.ok) owner.release();
  });

  it("libera uno abandonado (más viejo que el límite) y lo toma", () => {
    const path = tempLock();
    const old = acquireLock(path, quiet);
    expect(old.ok).toBe(true);
    const anHourAgo = (Date.now() - 60 * 60_000) / 1000;
    utimesSync(path, anHourAgo, anHourAgo);
    const fresh = acquireLock(path, quiet);
    expect(fresh.ok).toBe(true);
    // La corrida vieja (a la que se lo liberaron) ya no puede soltar el candado nuevo.
    if (old.ok) old.release();
    expect(existsSync(path)).toBe(true);
    if (fresh.ok) fresh.release();
    expect(existsSync(path)).toBe(false);
  });

  it("no suelta un candado con la marca de otra corrida", () => {
    const path = tempLock();
    const a = acquireLock(path, quiet);
    expect(a.ok).toBe(true);
    writeFileSync(join(path, "owner"), "otra-corrida");
    expect(releaseLock(path, "mi-marca")).toBe(false);
    expect(readFileSync(join(path, "owner"), "utf8")).toBe("otra-corrida");
    expect(releaseLock(path, "otra-corrida")).toBe(true);
  });
});
