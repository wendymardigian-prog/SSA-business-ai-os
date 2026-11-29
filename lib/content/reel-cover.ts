/**
 * La portada de un video: el Reel de Instagram y el video de TikTok.
 *
 * Dos formas de elegirla, guardadas en `networks[].options`:
 * - `coverOffsetMs`: un momento del video (Instagram y TikTok). El publicador lo
 *   manda como `thumbOffset` (Instagram) o `videoCoverTimestampMs` (TikTok).
 * - `coverImageId`: una imagen JPG o PNG de la biblioteca de la pieza (solo el
 *   Reel de Instagram). Le gana al momento. Zernio la recibe como
 *   `instagramThumbnail`, una URL publica, y NO se publica como parte del Reel.
 *
 * Todo puro: lo usan el editor, la validacion y el publicador. Sin elegir nada,
 * la portada es el primer cuadro, como siempre.
 */

import { liveMedia, type MediaEntry } from "./media";
import { idOf } from "./media-library";

/** Los formatos que tienen portada, por red. */
const VIDEO_COVER_FORMATS: Record<string, string> = {
  instagram: "reel",
  tiktok: "video",
};

/** Lo que Zernio acepta como imagen de portada. */
export const COVER_IMAGE_MIMES = ["image/jpeg", "image/png"] as const;

/** Si esa red, con ese formato, deja elegir un momento del video como portada. */
export function hasVideoCover(platform: string, format: string | null | undefined): boolean {
  return Boolean(format) && VIDEO_COVER_FORMATS[platform] === format;
}

/** Si esa red, con ese formato, deja usar una imagen como portada (solo el Reel). */
export function allowsCoverImage(platform: string, format: string | null | undefined): boolean {
  return platform === "instagram" && format === "reel";
}

/** Las imagenes de la biblioteca que sirven como portada: vivas y JPG o PNG. */
export function coverCandidates(library: MediaEntry[]): MediaEntry[] {
  return liveMedia(library).filter(
    (m) => m.kind === "image" && (COVER_IMAGE_MIMES as readonly string[]).includes(m.mime_type),
  );
}

/**
 * La imagen elegida como portada, o null.
 *
 * Un id que ya no esta en la biblioteca, o que apunta a algo que no es JPG ni
 * PNG, es null: la portada vuelve al momento del video.
 */
export function resolveCoverImage(
  options: Record<string, unknown> | null | undefined,
  library: MediaEntry[],
): MediaEntry | null {
  const id = options?.coverImageId;
  if (typeof id !== "string" || id.length === 0) return null;
  return coverCandidates(library).find((m) => idOf(m) === id) ?? null;
}

/** Si hay una portada elegida que ya no se puede usar (se borro o no es JPG/PNG). */
export function coverImageMissing(
  options: Record<string, unknown> | null | undefined,
  library: MediaEntry[],
): boolean {
  const id = options?.coverImageId;
  return typeof id === "string" && id.length > 0 && resolveCoverImage(options, library) === null;
}

/** El video del que se elige el momento: el primero de los archivos de la red. */
export function coverFrameVideo(networkMedia: MediaEntry[]): MediaEntry | null {
  return liveMedia(networkMedia).find((m) => m.kind === "video") ?? null;
}

/** El momento de la portada, dentro del video y en pasos enteros de milisegundo. */
export function clampOffset(ms: number, durationMs: number | null | undefined): number {
  if (!Number.isFinite(ms) || ms < 0) return 0;
  const rounded = Math.round(ms);
  if (typeof durationMs === "number" && Number.isFinite(durationMs) && durationMs > 0) {
    return Math.min(rounded, Math.floor(durationMs));
  }
  return rounded;
}

/** "0:07,5": como se muestra el momento elegido. */
export function formatOffset(ms: number): string {
  const tenths = Math.round(Math.max(0, ms) / 100);
  const totalSeconds = Math.floor(tenths / 10);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")},${tenths % 10}`;
}
