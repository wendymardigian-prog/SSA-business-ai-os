/**
 * El manual del sistema (`guias/manual/*.md`): lo que lee el asistente del equipo para explicar cómo funciona y cómo se
 * usa cada módulo. Este archivo es PURO (texto → datos): lo usan el cargador del servidor, la búsqueda y los tests.
 *
 * Cada capítulo empieza con un encabezado entre `---` con estas claves (una por línea; las listas, con «- » debajo):
 *   titulo, resumen, pantallas (rutas del menú que explica), modulo_plantilla (opcional: el módulo de la plantilla de
 *   estudiantes al que pertenece), cubre (los archivos del código con las reglas que explica) y huella (la que calcula
 *   `scripts/manual-huellas.mjs` sobre esos archivos).
 * El cuerpo se parte por los títulos `## `: cada uno es una sección.
 */

export interface ManualSection {
  heading: string;
  body: string;
}

export interface ManualChapter {
  /** El nombre del archivo sin `.md` (por ejemplo `atribucion`). */
  slug: string;
  titulo: string;
  resumen: string;
  pantallas: string[];
  moduloPlantilla: string | null;
  cubre: string[];
  huella: string;
  /** Lo que va antes del primer `## ` (sin el título `# `). */
  intro: string;
  sections: ManualSection[];
}

export class ManualParseError extends Error {}

const LIST_KEYS = new Set(["pantallas", "cubre"]);
const SCALAR_KEYS = new Set(["titulo", "resumen", "modulo_plantilla", "huella"]);

/** El encabezado de un capítulo. Lanza `ManualParseError` si falta o está mal escrito. */
export function parseFrontMatter(text: string): Record<string, string | string[]> {
  const normalized = text.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) throw new ManualParseError("falta el encabezado (---) al principio");
  const end = normalized.indexOf("\n---\n", 4);
  if (end < 0) throw new ManualParseError("el encabezado no se cierra con ---");
  const out: Record<string, string | string[]> = {};
  let currentList: string | null = null;
  for (const raw of normalized.slice(4, end).split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (item) {
      if (!currentList) throw new ManualParseError(`una lista sin clave: «${line.trim()}»`);
      (out[currentList] as string[]).push(item[1].trim());
      continue;
    }
    const pair = /^([a-z_]+):\s*(.*)$/.exec(line);
    if (!pair) throw new ManualParseError(`línea que no se entiende en el encabezado: «${line}»`);
    const [, key, value] = pair;
    if (LIST_KEYS.has(key)) {
      if (value.trim()) throw new ManualParseError(`«${key}» es una lista: cada valor va en su línea con «- »`);
      out[key] = [];
      currentList = key;
    } else if (SCALAR_KEYS.has(key)) {
      out[key] = value.trim();
      currentList = null;
    } else {
      throw new ManualParseError(`clave desconocida en el encabezado: «${key}»`);
    }
  }
  return out;
}

/** Lo que viene después del encabezado. */
export function chapterBody(text: string): string {
  const normalized = text.replace(/\r\n/g, "\n");
  const end = normalized.indexOf("\n---\n", 4);
  return end < 0 ? normalized : normalized.slice(end + 5);
}

export function parseChapter(slug: string, text: string): ManualChapter {
  const meta = parseFrontMatter(text);
  const str = (k: string) => (typeof meta[k] === "string" ? (meta[k] as string) : "");
  const list = (k: string) => (Array.isArray(meta[k]) ? (meta[k] as string[]) : []);
  const body = chapterBody(text);
  const parts = body.split(/^## /m);
  const intro = parts[0].replace(/^# .*\n?/m, "").trim();
  const sections: ManualSection[] = parts.slice(1).map((part) => {
    const nl = part.indexOf("\n");
    const heading = (nl < 0 ? part : part.slice(0, nl)).trim();
    return { heading, body: (nl < 0 ? "" : part.slice(nl + 1)).trim() };
  });
  return {
    slug,
    titulo: str("titulo"),
    resumen: str("resumen"),
    pantallas: list("pantallas"),
    moduloPlantilla: str("modulo_plantilla") || null,
    cubre: list("cubre"),
    huella: str("huella"),
    intro,
    sections,
  };
}

/** Las secciones que tiene que tener todo capítulo, en este orden. */
export const REQUIRED_SECTIONS = ["Para qué sirve", "Cómo se usa", "Cómo decide por dentro", "Preguntas frecuentes", "Qué no hace"] as const;

/**
 * Una guía suelta (por ejemplo `guias/conexiones.md`) como si fuera un capítulo, para que la ayuda la busque igual que
 * al manual. No tiene encabezado `---`: el título sale del parámetro y del primer `# `, y las secciones de los `## `.
 * No lleva huella ni `cubre` (no explica reglas del código) y por eso no pasa por los tests de estructura del manual.
 */
export function parseGuide(slug: string, titulo: string, text: string, resumen = ""): ManualChapter {
  const normalized = text.replace(/\r\n/g, "\n");
  const parts = normalized.split(/^## /m);
  const intro = parts[0].replace(/^# .*\n?/m, "").trim();
  const sections: ManualSection[] = parts
    .slice(1)
    .map((part) => {
      const nl = part.indexOf("\n");
      const heading = (nl < 0 ? part : part.slice(0, nl)).trim();
      // Los separadores `---` entre secciones no son contenido.
      const body = (nl < 0 ? "" : part.slice(nl + 1)).replace(/^---\s*$/gm, "").trim();
      return { heading, body };
    })
    .filter((s) => s.heading && s.body);
  return { slug, titulo, resumen, pantallas: [], moduloPlantilla: null, cubre: [], huella: "", intro, sections };
}
