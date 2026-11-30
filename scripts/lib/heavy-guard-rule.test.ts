import { describe, expect, it } from "vitest";
import { shouldBlockTsc, shouldBlockVitest, splitSegments } from "../../.claude/hooks/heavy-guard-rule.mjs";

/**
 * El hook `.claude/hooks/heavy-guard.mjs` frena la batería completa cuando nadie la pidió y la compilación por fuera
 * de `npm run typecheck`. Esto fija qué frena y
 * qué deja pasar: si dejara pasar la completa, la máquina vuelve a colapsar con varias sesiones; si frenara de más,
 * traba el trabajo.
 */
describe("shouldBlockVitest", () => {
  it.each([
    "npx vitest run",
    "npx vitest",
    "npx vitest run 2>&1 | tail -20",
    "cd /x && npx vitest run --reporter=dot",
    "NODE_OPTIONS=--max-old-space-size=6144 npx vitest run",
    "npx vitest run --maxWorkers 4",
    "npx vitest run -t 'algo'",
    "node_modules/.bin/vitest run",
    "npx vitest run > /tmp/salida.txt",
    'echo "a|b" && npx vitest run',
    "echo 'x; y' ; npx vitest run",
  ])("frena la completa: %s", (cmd) => {
    expect(shouldBlockVitest(cmd)).toBe(true);
  });

  it.each([
    "npx vitest run lib/shared/money.test.ts",
    "npx vitest run lib/dashboards",
    "npx vitest run lib/a.test.ts 2>&1 | tail",
    "npx vitest related --run lib/a.ts",
    "npx vitest run --changed main",
    "npx vitest list",
    "npm test",
    "npm run test:base",
    "npm run test:completa",
    "node scripts/test.mjs lib/a.test.ts",
    "grep -n vitest package.json",
    "ps aux | grep vitest",
    // Un `|` dentro de comillas es parte de la búsqueda, no un separador (antes frenaba estos).
    'ps aux | grep -E "x|vitest|y"',
    "grep -E 'tsc|vitest' archivo.txt",
    'pgrep -fl "SSA-business-ai-os.*(tsc|vitest|next)"',
    'git commit -m "fix: el aviso ya no confunde | vitest"',
    "cat vitest.config.ts",
    "git status",
    "",
  ])("deja pasar: %s", (cmd) => {
    expect(shouldBlockVitest(cmd)).toBe(false);
  });

  it("nunca lanza con entrada rara", () => {
    expect(shouldBlockVitest(undefined as unknown as string)).toBe(false);
    expect(() => shouldBlockVitest("vitest '")).not.toThrow();
  });

  it("con una comilla sin cerrar deja pasar (nunca traba a la persona)", () => {
    expect(shouldBlockVitest('npx vitest run "sin cerrar')).toBe(false);
  });
});

describe("splitSegments", () => {
  it("corta en los separadores de afuera de las comillas y respeta los de adentro", () => {
    expect(splitSegments('a | b && c || d ; e\nf')).toEqual(["a", "b", "c", "d", "e", "f"]);
    expect(splitSegments('grep -E "x|y" f | wc -l')).toEqual(['grep -E "x|y" f', "wc -l"]);
    expect(splitSegments("echo 'a && b' && ls")).toEqual(["echo 'a && b'", "ls"]);
    expect(splitSegments('echo "dice \\"a|b\\"" | cat')).toEqual(['echo "dice \\"a|b\\""', "cat"]);
    expect(splitSegments("echo a\\|b")).toEqual(["echo a\\|b"]);
    expect(splitSegments('npx "abierta')).toEqual([]);
  });
});

describe("shouldBlockTsc", () => {
  it.each([
    "npx tsc --noEmit",
    "npx tsc --noEmit -p .",
    "NODE_OPTIONS=--max-old-space-size=6144 npx tsc --noEmit",
    "cd /x && npx tsc --noEmit 2>&1 | tail -20",
    "node_modules/.bin/tsc --noEmit",
    "pnpm tsc",
    "npx tsc",
  ])("frena la compilación directa: %s", (cmd) => {
    expect(shouldBlockTsc(cmd)).toBe(true);
  });

  it.each([
    "npm run typecheck",
    "node scripts/typecheck.mjs",
    "npx tsc --version",
    "npx tsc -v",
    "npx tsc --help",
    "grep -n tsc package.json",
    "cat tsconfig.json",
    "ls node_modules/.bin | grep tsc",
    'ps aux | grep -E "a|tsc|b"',
    "npm test",
    "",
  ])("deja pasar: %s", (cmd) => {
    expect(shouldBlockTsc(cmd)).toBe(false);
  });

  it("nunca lanza con entrada rara", () => {
    expect(shouldBlockTsc(undefined as unknown as string)).toBe(false);
    expect(() => shouldBlockTsc("npx tsc '")).not.toThrow();
  });
});
