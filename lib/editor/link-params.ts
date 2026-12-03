/**
 * La ventanita del enlace del editor de texto: sumar una variable donde está el cursor y armar un parámetro
 * (`?email={{contact.email}}`) sin que la persona tenga que saber cómo se escribe una URL. PURO.
 *
 * El valor de la variable se adapta para la URL al MANDAR (`interpolateHtml`, `lib/email/html.ts`), no acá: lo que se
 * guarda es la plantilla con `{{…}}`.
 */

/** Mete `token` entre `start` y `end` (lo seleccionado se reemplaza). Sin posición, va al final. */
export function insertAt(value: string, token: string, start?: number | null, end?: number | null): { value: string; caret: number } {
  const from = typeof start === "number" && start >= 0 && start <= value.length ? start : value.length;
  const to = typeof end === "number" && end >= from && end <= value.length ? end : from;
  const next = value.slice(0, from) + token + value.slice(to);
  return { value: next, caret: from + token.length };
}

/** El nombre de un parámetro: letras, números, guion y guion bajo (lo que no rompe una URL ni hay que codificar). */
export function cleanParamName(name: string): string {
  return name.trim().replace(/[^A-Za-z0-9_-]/g, "");
}

/**
 * Suma `nombre=valor` a la dirección: con `?` si todavía no tiene, con `&` si ya tiene. Respeta un `#ancla` al final
 * (el parámetro va antes). Sin nombre válido, devuelve la dirección igual.
 */
export function appendQueryParam(url: string, name: string, value: string): string {
  const key = cleanParamName(name);
  if (!key) return url;
  const trimmed = url.trim();
  const hashAt = trimmed.indexOf("#");
  const base = hashAt >= 0 ? trimmed.slice(0, hashAt) : trimmed;
  const hash = hashAt >= 0 ? trimmed.slice(hashAt) : "";
  const sep = !base.includes("?") ? "?" : base.endsWith("?") || base.endsWith("&") ? "" : "&";
  return `${base}${sep}${key}=${value}${hash}`;
}
