/**
 * Qué tests corre `npm test` (scripts/test.mjs). Reglas puras, probadas en test-scope.test.ts.
 *
 * - Relacionados: los tests que importan (directa o indirectamente) un archivo cambiado. Los elige vitest
 *   (`vitest related`) siguiendo los imports.
 * - Guardias: los tests que LEEN archivos del repo con `fs` (fronteras de Vault y del navegador, migraciones,
 *   catálogos que se recorren…). No dependen de los imports, así que `related` nunca los elegiría: van siempre.
 *   Se detectan solos (`isGuardTest`): una guardia nueva entra sin tocar nada.
 * - Básicos: una lista corta de las funciones principales (scripts/test-basicos.json). Van siempre.
 */

/** Carpetas que nunca se testean desde acá (lo mismo que excluye vitest.config.ts). */
const EXCLUDED_PREFIXES = ["node_modules/", "docs/referencia/", ".claude/worktrees/"];

/** Lo que puede tener importadores en el grafo de vitest. */
const SOURCE_EXTENSIONS = /\.(ts|tsx|mts|js|mjs|jsx|json)$/;

/**
 * Archivos que cambian cómo corre TODA la batería. Si uno de estos cambió, los tests dirigidos no alcanzan:
 * hay que pedirle a la persona la completa.
 */
const SHARED_BASE_FILES = new Set([
  "vitest.config.ts",
  "vitest.setup.ts",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
]);

/** ¿Este test lee archivos del repo con `fs`? (es una guardia). */
export function isGuardTest(text) {
  const usesFs = /from\s+["'](node:)?fs(\/promises)?["']|require\(\s*["'](node:)?fs(\/promises)?["']\s*\)/.test(text);
  if (!usesFs) return false;
  return /\b(readFileSync|readdirSync|globSync|readFile|readdir|opendirSync)\s*\(/.test(text);
}

/**
 * De una lista de rutas (salida de git), las que sirven para `vitest related`: sin repetir, sin las carpetas
 * excluidas, con extensión de código y que todavía existan (`exists` se inyecta para poder probarlo).
 */
export function changedSourceFiles(lines, exists) {
  const out = new Set();
  for (const raw of lines) {
    const path = raw.trim();
    if (!path) continue;
    if (EXCLUDED_PREFIXES.some((p) => path.startsWith(p))) continue;
    if (!SOURCE_EXTENSIONS.test(path)) continue;
    if (!exists(path)) continue;
    out.add(path);
  }
  return [...out].sort();
}

/** De los archivos cambiados, los que piden la batería completa. */
export function sharedBaseChanges(lines) {
  return [...new Set(lines.map((l) => l.trim()).filter((l) => SHARED_BASE_FILES.has(l)))].sort();
}

/** ¿Este archivo es un test de la suite principal? (mismo `include` que vitest.config.ts). */
export function isSuiteTest(path) {
  return path.endsWith(".test.ts") && !EXCLUDED_PREFIXES.some((p) => path.startsWith(p));
}
