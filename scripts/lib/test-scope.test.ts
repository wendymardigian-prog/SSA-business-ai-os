import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { changedSourceFiles, isGuardTest, isSuiteTest, sharedBaseChanges } from "./test-scope.mjs";

/**
 * `npm test` (scripts/test.mjs) corre lo cambiado + guardias + básicos. Esto fija cómo se elige cada parte y que la
 * lista de básicos apunte a archivos que existen.
 */
describe("isGuardTest", () => {
  it("es guardia si lee archivos con fs", () => {
    expect(isGuardTest('import { readFileSync } from "node:fs";\nreadFileSync("x")')).toBe(true);
    expect(isGuardTest('import { readdirSync } from "fs";\nreaddirSync("lib")')).toBe(true);
    expect(isGuardTest('import { readFile } from "node:fs/promises";\nawait readFile("x")')).toBe(true);
  });

  it("no es guardia si solo importa código o usa fs sin leer", () => {
    expect(isGuardTest('import { sum } from "./sum";\nexpect(sum(1, 2)).toBe(3)')).toBe(false);
    expect(isGuardTest('import { mkdtempSync } from "node:fs";\nmkdtempSync("x")')).toBe(false);
    expect(isGuardTest('// readFileSync( en un comentario sin importar fs')).toBe(false);
  });
});

describe("changedSourceFiles", () => {
  const exists = (p: string) => !p.includes("borrado");

  it("deja solo código existente, sin repetir y sin carpetas excluidas", () => {
    expect(
      changedSourceFiles(
        [
          "lib/a.ts",
          "lib/a.ts",
          "components/b.tsx",
          "scripts/c.mjs",
          "lib/catalogo.json",
          "supabase/migrations/00001_x.sql",
          "docs/algo.md",
          "node_modules/x/index.js",
          ".claude/worktrees/otra/lib/a.ts",
          "docs/referencia/viejo.ts",
          "lib/borrado.ts",
          "",
        ],
        exists,
      ),
    ).toEqual(["components/b.tsx", "lib/a.ts", "lib/catalogo.json", "scripts/c.mjs"]);
  });
});

describe("sharedBaseChanges", () => {
  it("avisa solo por los archivos que cambian toda la batería", () => {
    expect(sharedBaseChanges(["lib/a.ts", "package.json", "vitest.config.ts", "package.json"])).toEqual([
      "package.json",
      "vitest.config.ts",
    ]);
    expect(sharedBaseChanges(["lib/a.ts"])).toEqual([]);
  });
});

describe("isSuiteTest", () => {
  it("sigue el include y exclude de vitest.config.ts", () => {
    expect(isSuiteTest("lib/a.test.ts")).toBe(true);
    expect(isSuiteTest("render/server.test.mjs")).toBe(false);
    expect(isSuiteTest(".claude/worktrees/x/lib/a.test.ts")).toBe(false);
  });
});

describe("scripts/test-basicos.json", () => {
  const basicos = JSON.parse(readFileSync("scripts/test-basicos.json", "utf8")) as Record<string, unknown>;
  const files = Object.entries(basicos)
    .filter(([k]) => !k.startsWith("_"))
    .flatMap(([, v]) => v as string[]);

  it("tiene las cuatro áreas", () => {
    expect(Object.keys(basicos).filter((k) => !k.startsWith("_"))).toEqual([
      "permisos",
      "contactos_y_bandeja",
      "automatizaciones",
      "ventas_pagos_y_servicios",
    ]);
  });

  it("cada básico existe y es un test de la suite", () => {
    for (const f of files) {
      expect(isSuiteTest(f), f).toBe(true);
      expect(existsSync(f), `${f} no existe: actualizá scripts/test-basicos.json`).toBe(true);
    }
  });
});
