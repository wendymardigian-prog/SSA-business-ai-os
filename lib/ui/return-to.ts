/**
 * «Volver» con los filtros puestos (8/12/2026).
 *
 * Una lista (Ventas, Pagos, Contactos...) le pasa a la ficha que abre su propia dirección completa en `?volver=`:
 * la flecha de la ficha vuelve ahí, con la búsqueda, los filtros, la vista guardada y la página tal como estaban.
 * Sirve también para volver a la pantalla de origen (una venta abierta desde Pagos vuelve a Pagos; un contacto
 * abierto desde la Bandeja vuelve a esa conversación).
 *
 * La dirección viaja en la URL (no en el almacenamiento del navegador) para que sobreviva a recargar la ficha y a
 * abrirla en otra pestaña. Como la escribe cualquiera, se valida siempre: solo una ruta interna del panel, nunca un
 * link a otro sitio (sería una redirección abierta). Puro: lo usan las páginas, los componentes y los tests.
 */

/** El parámetro de la ficha con la dirección a la que vuelve la flecha. */
export const RETURN_PARAM = "volver";

/** Tope de largo: una lista con muchos filtros arma una dirección larga, pero no infinita. */
export const RETURN_MAX_LENGTH = 2000;

/**
 * La ruta si es una dirección interna del panel; si no, null. `max` permite un tope más chico a quien lo necesite
 * (la vuelta de OAuth de los canales usa 300).
 */
export function safeInternalPath(value: unknown, max: number = RETURN_MAX_LENGTH): string | null {
  if (typeof value !== "string") return null;
  if (value.length === 0 || value.length > max) return null;
  // Solo rutas del panel. `//host` y `/\host` son links a otro sitio.
  if (!value.startsWith("/dashboard/") && value !== "/dashboard" && !value.startsWith("/dashboard?")) return null;
  if (value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return null;
  return value;
}

/** Quita `?volver=` de una dirección: la vuelta nunca se encadena (una ficha abierta desde otra ficha no crece sin fin). */
export function stripReturnParam(path: string): string {
  const [base, query = ""] = splitPath(path);
  if (!query) return base;
  const params = new URLSearchParams(query);
  if (!params.has(RETURN_PARAM)) return path;
  params.delete(RETURN_PARAM);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

/**
 * El link a una ficha con la dirección actual para volver. Sin una dirección válida (o si es demasiado larga), el
 * link queda tal cual: la flecha de la ficha vuelve a su lista de siempre.
 */
export function withReturnTo(href: string, current: string | null | undefined): string {
  if (!current) return href;
  const back = safeInternalPath(stripReturnParam(current));
  if (!back) return href;
  const [base, query = ""] = splitPath(href);
  const params = new URLSearchParams(query);
  params.set(RETURN_PARAM, back);
  return `${base}?${params.toString()}`;
}

/** A dónde vuelve la flecha de la ficha: la dirección de `?volver=` si es válida; si no, la de siempre. */
export function returnHref(value: unknown, fallback: string): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return safeInternalPath(raw) ?? fallback;
}

/** La dirección actual (ruta + query) a partir de lo que tiene un componente del navegador. */
export function currentPath(pathname: string, search: string | URLSearchParams | null | undefined): string {
  const qs = typeof search === "string" ? search.replace(/^\?/, "") : (search?.toString() ?? "");
  return qs ? `${pathname}?${qs}` : pathname;
}

function splitPath(path: string): [string, string] {
  const i = path.indexOf("?");
  return i === -1 ? [path, ""] : [path.slice(0, i), path.slice(i + 1)];
}
