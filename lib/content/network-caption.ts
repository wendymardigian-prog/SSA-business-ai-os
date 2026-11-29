/**
 * Qué muestra el caption de una red en el editor.
 *
 * Una red sin caption propio (`caption` null) usa el caption base: en vez de
 * una caja vacía que confunde, se muestra el comienzo del base con «Ver» y
 * «Escribir uno distinto». La caja aparece cuando la red tiene uno propio o
 * cuando la persona pidió escribirlo (aunque todavía esté vacía).
 */

const PREVIEW_CHARS = 90;

export interface CaptionView {
  /** "base": usa el caption base; "custom": tiene (o se está escribiendo) uno propio. */
  mode: "base" | "custom";
  /** El comienzo del caption base, en una línea; null si está vacío. */
  basePreview: string | null;
}

export function captionView(params: {
  caption: string | null | undefined;
  baseCaption: string;
  /** La persona tocó «Escribir uno distinto» y todavía no volvió al base. */
  writing: boolean;
}): CaptionView {
  const oneLine = params.baseCaption.replace(/\s+/g, " ").trim();
  const basePreview = oneLine
    ? oneLine.length > PREVIEW_CHARS
      ? `${oneLine.slice(0, PREVIEW_CHARS).trimEnd()}…`
      : oneLine
    : null;
  const custom = (params.caption !== null && params.caption !== undefined) || params.writing;
  return { mode: custom ? "custom" : "base", basePreview };
}
