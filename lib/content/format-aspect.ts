/**
 * La forma de cada formato y si un archivo encaja (proporción).
 *
 * Cada formato de cada red tiene una forma "ideal" (Reel 9:16, publicación
 * 4:5, video de YouTube 16:9) que se dibuja en las tarjetas del editor, y para
 * algunos una regla de proporción:
 *
 *   - `accepts`: el rango que la red ACEPTA (w/h). Fuera de el, la red rechaza
 *     la publicación: es un ERROR y no se deja programar. Hoy solo las imágenes
 *     del feed de Instagram (de 4:5 a 1.91:1, según la documentación de Meta).
 *   - `warnIfOff`: la red lo publica igual, pero con bandas arriba y abajo o
 *     recortado. Es un AVISO y deja seguir (un video 3:4 en un Reel).
 *
 * Un archivo sin medidas (los viejos, o un video que el navegador no pudo
 * leer) no se revisa: ni aviso ni bloqueo.
 *
 * Puro: lo usan el editor (para mostrar) y `validateNetwork` (que corre en el
 * servidor antes de programar), así lo que dice la pantalla es lo que pasa.
 */

import { liveMedia, type MediaEntry } from "./media";
import { aspectRatioLabel } from "./media-library";

export interface FormatShape {
  /** w/h para dibujar; null = sin archivo (solo texto). */
  ratio: number | null;
  /** "Vertical 9:16", "Horizontal 16:9", "Solo texto". */
  label: string;
  /** Rango que la red acepta (w/h, inclusivo). Fuera: error. */
  accepts?: [number, number];
  /** Avisar si el archivo no tiene la proporción ideal. */
  warnIfOff?: boolean;
  /** Para el dibujo: varias hojas apiladas (carrusel). */
  stacked?: boolean;
  /** Para el dibujo: un documento (PDF). */
  document?: boolean;
}

const V916 = 9 / 16;
const V45 = 4 / 5;
const H169 = 16 / 9;
const SQ = 1;

const IG_FEED: [number, number] = [0.8, 1.91];

/** La forma de cada formato, por red. Un formato que no está acá no se dibuja ni se revisa. */
export const FORMAT_SHAPES: Record<string, Record<string, FormatShape>> = {
  instagram: {
    reel: { ratio: V916, label: "Vertical 9:16", warnIfOff: true },
    carousel: { ratio: V45, label: "Vertical 4:5 o cuadrado", accepts: IG_FEED, stacked: true },
    image: { ratio: V45, label: "Vertical 4:5 o cuadrado", accepts: IG_FEED },
    story: { ratio: V916, label: "Vertical 9:16", warnIfOff: true },
  },
  tiktok: {
    video: { ratio: V916, label: "Vertical 9:16", warnIfOff: true },
    photos: { ratio: V916, label: "Vertical 9:16", stacked: true },
  },
  youtube: {
    video: { ratio: H169, label: "Horizontal 16:9" },
    short: { ratio: V916, label: "Vertical 9:16" },
  },
  linkedin: {
    text: { ratio: null, label: "Solo texto" },
    image: { ratio: SQ, label: "Cuadrado o vertical" },
    pdf: { ratio: V45, label: "Documento por páginas", stacked: true, document: true },
    video: { ratio: H169, label: "Horizontal o cuadrado" },
  },
  threads: {
    text: { ratio: null, label: "Solo texto" },
    image: { ratio: V45, label: "Vertical 4:5 o cuadrado" },
    carousel: { ratio: V45, label: "Vertical 4:5 o cuadrado", stacked: true },
    video: { ratio: V916, label: "Vertical 9:16" },
  },
};

export function formatShape(platform: string, formatId: string | null | undefined): FormatShape | null {
  if (!formatId) return null;
  return FORMAT_SHAPES[platform]?.[formatId] ?? null;
}

/** Margen para decir "es 9:16": 3 % (un 1080x1920 recortado a 1080x1900 sigue siendo 9:16). */
const TOLERANCE = 0.03;
/** Margen en los bordes del rango aceptado: un 4:5 medido como 0,799 no es un error. */
const EDGE = 0.01;

export type AspectLevel = "ok" | "warn" | "error" | "unknown";

export interface AspectCheck {
  level: AspectLevel;
  /** Vacío cuando es "ok" o "unknown". */
  message: string;
}

const PLATFORM_NAMES: Record<string, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  threads: "Threads",
};

function ratioOf(entry: MediaEntry): number | null {
  const { width, height } = entry;
  if (!width || !height || width <= 0 || height <= 0) return null;
  return width / height;
}

/** El mensaje de un archivo que no tiene la proporción ideal, según la red y el formato. */
function offMessage(platform: string, formatId: string, ratio: number, ideal: number): string {
  if (platform === "youtube" && formatId === "short") {
    return "El video no es vertical: YouTube no lo va a tratar como Short.";
  }
  const name = PLATFORM_NAMES[platform] ?? platform;
  const label = aspectRatioLabel(ratio, 1) ?? "otra proporción";
  const where = formatId === "story" ? "la historia" : formatId === "reel" ? "el Reel" : "el video";
  if (ratio > ideal) {
    return `El archivo es ${label}, no 9:16: ${name} muestra ${where} con bandas arriba y abajo en pantalla completa.`;
  }
  return `El archivo es ${label}, más alto que 9:16: ${name} recorta arriba y abajo.`;
}

/**
 * Si un archivo encaja con el formato. Solo mira la proporción: la cantidad y
 * el tipo de archivo los revisa `checkFormatFiles`.
 */
export function checkFileAspect(platform: string, formatId: string | null | undefined, entry: MediaEntry): AspectCheck {
  const shape = formatShape(platform, formatId);
  if (!shape || !formatId || shape.ratio === null) return { level: "unknown", message: "" };
  if (entry.kind === "document") return { level: "unknown", message: "" };

  const ratio = ratioOf(entry);
  if (ratio === null) return { level: "unknown", message: "" };

  if (shape.accepts) {
    const [min, max] = shape.accepts;
    if (ratio < min * (1 - EDGE) || ratio > max * (1 + EDGE)) {
      const label = aspectRatioLabel(ratio, 1) ?? "esta proporción";
      const name = PLATFORM_NAMES[platform] ?? platform;
      return {
        level: "error",
        message: `${name} no acepta imágenes ${label} en una publicación: tiene que estar entre 4:5 (vertical) y 1.91:1 (horizontal).`,
      };
    }
    return { level: "ok", message: "" };
  }

  // El Short de YouTube no pide 9:16 exacto: alcanza con que sea vertical.
  if (platform === "youtube" && formatId === "short") {
    return ratio < 1 ? { level: "ok", message: "" } : { level: "warn", message: offMessage(platform, formatId, ratio, shape.ratio) };
  }

  if (shape.warnIfOff && Math.abs(ratio - shape.ratio) / shape.ratio > TOLERANCE) {
    return { level: "warn", message: offMessage(platform, formatId, ratio, shape.ratio) };
  }
  return { level: "ok", message: "" };
}

/**
 * Un carrusel con imágenes de distinta proporción: Instagram (y Threads)
 * recortan todas a la proporción de la primera. Es un aviso, no un error.
 */
export function checkCarouselMix(platform: string, formatId: string | null | undefined, entries: MediaEntry[]): AspectCheck {
  const shape = formatShape(platform, formatId);
  if (!shape?.stacked || shape.document) return { level: "unknown", message: "" };
  if (platform !== "instagram" && platform !== "threads") return { level: "unknown", message: "" };

  const ratios = liveMedia(entries).map(ratioOf).filter((r): r is number => r !== null);
  if (ratios.length < 2) return { level: "unknown", message: "" };

  const first = ratios[0];
  const mixed = ratios.some((r) => Math.abs(r - first) / first > TOLERANCE);
  if (!mixed) return { level: "ok", message: "" };

  const name = PLATFORM_NAMES[platform] ?? platform;
  const label = aspectRatioLabel(first, 1) ?? "la de la primera";
  return {
    level: "warn",
    message: `Las imágenes tienen distinta proporción: ${name} recorta todas a ${label}, la de la primera.`,
  };
}

/**
 * Los errores y avisos de proporción de una red, sin repetir: lo que suma
 * `validateNetwork`. El editor los usa para no mostrarlos dos veces (ya están
 * al lado de cada archivo).
 */
export function aspectIssues(
  platform: string,
  formatId: string | null | undefined,
  entries: MediaEntry[],
): { errors: string[]; warnings: string[] } {
  const errors = new Set<string>();
  const warnings = new Set<string>();
  for (const entry of liveMedia(entries)) {
    const check = checkFileAspect(platform, formatId, entry);
    if (check.level === "error") errors.add(check.message);
    if (check.level === "warn") warnings.add(check.message);
  }
  const mix = checkCarouselMix(platform, formatId, entries);
  if (mix.level === "warn") warnings.add(mix.message);
  return { errors: [...errors], warnings: [...warnings] };
}
