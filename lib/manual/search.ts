import type { ManualChapter } from "./parse";

/**
 * Buscar en el manual. PURO. Sin embeddings ni proveedores: el manual es chico y está escrito con las palabras que
 * usa la gente, así que alcanza con contar palabras (sin tildes ni mayúsculas) y darle más peso al título del
 * capítulo y al de la sección.
 */

/** Tope de lo que devuelve una consulta, para no llenar la conversación del modelo. */
export const MANUAL_MAX_CHARS = 9000;
const MAX_SECTIONS = 6;

const STOPWORDS = new Set(
  "a al algo como con cual cuales cuando de del el en es esta este esto hay la las lo los me mi para por que se si sin su sus un una uno y o le les mas muy ya donde quien hace hacer funciona sistema".split(" "),
);

export function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9ñ]+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
}

/**
 * La raíz de una palabra, para que coincidan sus variantes (invito / invitación / invitaciones, toque / toques). Es
 * tosca a propósito: las primeras cinco letras de una palabra larga.
 */
export function stem(word: string): string {
  return word.length >= 6 ? word.slice(0, 5) : word;
}

const stems = (text: string): Set<string> => new Set(normalizeWords(text).map(stem));

export interface ManualIndexEntry {
  capitulo: string;
  titulo: string;
  resumen: string;
}

export function manualIndex(chapters: readonly ManualChapter[]): ManualIndexEntry[] {
  return chapters.map((c) => ({ capitulo: c.slug, titulo: c.titulo, resumen: c.resumen }));
}

export interface ManualHit {
  capitulo: string;
  titulo: string;
  seccion: string;
  texto: string;
}

export type ManualSearchResult =
  | { kind: "hits"; hits: ManualHit[]; truncated: boolean }
  | { kind: "index"; index: ManualIndexEntry[]; reason: "empty" | "no_match" };

/** Un capítulo por su slug o por su título, sin importar tildes ni mayúsculas. */
export function findChapter(chapters: readonly ManualChapter[], name: string): ManualChapter | null {
  const key = normalizeWords(name).join(" ");
  if (!key) return null;
  return chapters.find((c) => c.slug === name.trim().toLowerCase() || normalizeWords(c.titulo).join(" ") === key || normalizeWords(c.slug).join(" ") === key) ?? null;
}

function cap(hits: ManualHit[]): { hits: ManualHit[]; truncated: boolean } {
  const out: ManualHit[] = [];
  let used = 0;
  let truncated = false;
  for (const h of hits) {
    const room = MANUAL_MAX_CHARS - used;
    if (room <= 200) {
      truncated = true;
      break;
    }
    if (h.texto.length > room) {
      out.push({ ...h, texto: `${h.texto.slice(0, room)}…` });
      truncated = true;
      break;
    }
    out.push(h);
    used += h.texto.length;
  }
  return { hits: out, truncated };
}

interface SectionUnit {
  heading: string;
  subheading: string | null;
  body: string;
}

/** Cada sección partida por sus «### »: lo que se devuelve es la subsección, no la sección entera. */
function sectionUnits(chapter: ManualChapter): SectionUnit[] {
  const out: SectionUnit[] = [];
  for (const section of chapter.sections) {
    const parts = section.body.split(/^### /m);
    const lead = parts[0].trim();
    if (lead) out.push({ heading: section.heading, subheading: null, body: lead });
    for (const part of parts.slice(1)) {
      const nl = part.indexOf("\n");
      const subheading = (nl < 0 ? part : part.slice(0, nl)).trim();
      const body = (nl < 0 ? "" : part.slice(nl + 1)).trim();
      if (body) out.push({ heading: section.heading, subheading, body });
    }
  }
  return out;
}

/**
 * Sin consulta ni capítulo: el índice. Con capítulo: ese capítulo entero (cortado al tope). Con consulta: las secciones
 * que más coinciden, de cualquier capítulo (o solo de ese capítulo, si se dan los dos). Si nada coincide, el índice,
 * para que el modelo elija un capítulo: nunca una respuesta vacía.
 */
export function searchManual(chapters: readonly ManualChapter[], input: { consulta?: string | null; capitulo?: string | null }): ManualSearchResult {
  const consulta = input.consulta?.trim() ?? "";
  const chapterName = input.capitulo?.trim() ?? "";
  if (!consulta && !chapterName) return { kind: "index", index: manualIndex(chapters), reason: "empty" };

  const only = chapterName ? findChapter(chapters, chapterName) : null;
  if (chapterName && !only) return { kind: "index", index: manualIndex(chapters), reason: "no_match" };

  if (only && !consulta) {
    const hits: ManualHit[] = [];
    if (only.intro) hits.push({ capitulo: only.slug, titulo: only.titulo, seccion: "Introducción", texto: only.intro });
    for (const s of only.sections) hits.push({ capitulo: only.slug, titulo: only.titulo, seccion: s.heading, texto: s.body });
    return { kind: "hits", ...cap(hits) };
  }

  const words = [...new Set(normalizeWords(consulta).map(stem))];
  if (words.length === 0) return { kind: "index", index: manualIndex(chapters), reason: "no_match" };

  const scored: Array<{ hit: ManualHit; score: number }> = [];
  for (const chapter of only ? [only] : chapters) {
    const titleWords = stems(`${chapter.titulo} ${chapter.slug}`);
    const summaryWords = stems(chapter.resumen);
    for (const unit of sectionUnits(chapter)) {
      // Los títulos de las cinco secciones son iguales en todos los capítulos: no suman. Sí el de la subsección.
      const headingWords = stems(unit.subheading ?? "");
      const bodyWords = stems(unit.body);
      let score = 0;
      let matched = 0;
      for (const w of words) {
        let hit = false;
        if (titleWords.has(w)) {
          score += 3;
          hit = true;
        }
        if (summaryWords.has(w)) score += 1;
        if (headingWords.has(w)) {
          score += 4;
          hit = true;
        }
        if (bodyWords.has(w)) {
          score += 1;
          hit = true;
        }
        if (hit) matched += 1;
      }
      if (matched === 0) continue;
      // Que coincidan varias palabras de la consulta pesa más que repetir una sola.
      score += matched * matched * 2;
      const seccion = unit.subheading ? `${unit.heading} › ${unit.subheading}` : unit.heading;
      scored.push({ hit: { capitulo: chapter.slug, titulo: chapter.titulo, seccion, texto: unit.body }, score });
    }
  }
  if (scored.length === 0) return { kind: "index", index: manualIndex(chapters), reason: "no_match" };
  scored.sort((a, b) => b.score - a.score || a.hit.capitulo.localeCompare(b.hit.capitulo));
  return { kind: "hits", ...cap(scored.slice(0, MAX_SECTIONS).map((s) => s.hit)) };
}
