import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseChapter, type ManualChapter } from "./parse";

/**
 * Lee los capítulos del manual desde `guias/manual/` (la app corre con `next start` desde la carpeta del repo, así
 * que los archivos están). Se leen una vez por proceso: cambian solo con un deploy. Un capítulo que no se puede leer
 * se saltea y se avisa en el log (nunca tumba la herramienta); el test de estructura frena eso antes de publicar.
 */

export const MANUAL_DIR = "guias/manual";

let cache: ManualChapter[] | null = null;

export function readManualChapters(root: string = process.cwd()): ManualChapter[] {
  const dir = join(root, MANUAL_DIR);
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".md") && f !== "README.md")
    .sort();
  const out: ManualChapter[] = [];
  for (const file of files) {
    try {
      out.push(parseChapter(file.slice(0, -3), readFileSync(join(dir, file), "utf8")));
    } catch (err) {
      console.error(`[manual] no pude leer el capítulo ${file}:`, err instanceof Error ? err.message : String(err));
    }
  }
  return out;
}

export function loadManual(): ManualChapter[] {
  if (cache) return cache;
  try {
    cache = readManualChapters();
  } catch (err) {
    console.error("[manual] no pude leer la carpeta del manual:", err instanceof Error ? err.message : String(err));
    return [];
  }
  return cache;
}
