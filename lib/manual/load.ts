import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseChapter, parseGuide, type ManualChapter } from "./parse";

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

/** Las guías sueltas que la ayuda busca junto con el manual (viajan a cada copia, como el manual). */
export const HELP_GUIDES = [
  {
    file: "guias/conexiones.md",
    slug: "conexiones",
    titulo: "Conectar servicios",
    resumen:
      "Cómo se conecta cada servicio externo: Google (Calendar, Meet, YouTube y Drive), WhatsApp, Instagram, el email (Resend), la inteligencia artificial, el render del Diseñador, Claude por MCP y qué cambiar al pasar a un dominio propio.",
  },
] as const;

let helpCache: ManualChapter[] | null = null;

/** Las guías sueltas, leídas desde `root`. Una que no se puede leer se saltea y se avisa en el log. */
export function readHelpGuides(root: string = process.cwd()): ManualChapter[] {
  const out: ManualChapter[] = [];
  for (const g of HELP_GUIDES) {
    try {
      out.push(parseGuide(g.slug, g.titulo, readFileSync(join(root, g.file), "utf8"), g.resumen));
    } catch (err) {
      console.error(`[manual] no pude leer la guía ${g.file}:`, err instanceof Error ? err.message : String(err));
    }
  }
  return out;
}

/**
 * Todo lo que busca la ayuda (el asistente del equipo y el conector MCP): el manual y las guías sueltas. Nunca lanza:
 * si algo no se puede leer, devuelve lo que sí.
 */
export function loadHelpSources(): ManualChapter[] {
  if (helpCache) return helpCache;
  const manual = loadManual();
  const guides = readHelpGuides();
  const all = [...manual, ...guides];
  // Se guarda solo si se leyó el manual: un fallo pasajero no queda pegado hasta el próximo deploy.
  if (manual.length > 0) helpCache = all;
  return all;
}
