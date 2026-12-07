import { NO_FILTERS, tagCounts, type BankAsset } from "./list";
import { parseTagInput } from "./shape";

/**
 * Las etiquetas que ya usa el negocio, para elegirlas con un clic en el
 * formulario de un recurso. Salen de `tagCounts` (la misma cuenta del filtro de
 * la lista, con la grafia mas usada) y no repiten lo que ya esta escrito, sin
 * importar mayusculas. Las mas usadas primero.
 */
export const MAX_TAG_SUGGESTIONS = 12;

export function suggestTags(assets: BankAsset[], tagsText: string, limit = MAX_TAG_SUGGESTIONS): string[] {
  const typed = new Set(parseTagInput(tagsText).map((t) => t.toLowerCase()));
  return tagCounts(assets, NO_FILTERS)
    .filter((t) => t.count > 0 && !typed.has(t.tag.trim().toLowerCase()))
    .slice(0, limit)
    .map((t) => t.tag);
}

/** Suma una etiqueta al texto del campo, separada por coma. */
export function appendTag(tagsText: string, tag: string): string {
  const current = tagsText.trim().replace(/,\s*$/, "");
  return current ? `${current}, ${tag}` : tag;
}
