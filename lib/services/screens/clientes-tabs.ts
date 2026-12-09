// @plantilla-quitar(servicios)
/**
 * Lo que viaja al cambiar entre Servicios y Clientes (8/12/2026): solo los parámetros que las dos pantallas entienden
 * igual. Los filtros rápidos (`f`) y la página no: cada pantalla tiene los suyos. Puro.
 */
const SHARED_GROUPS = new Set(["light", "owner"]);

export function carryClientesParams(params: URLSearchParams | null | undefined): string {
  if (!params) return "";
  const out = new URLSearchParams();
  const q = params.get("q");
  if (q) out.set("q", q.slice(0, 100));
  if (params.get("modo") === "tablero") out.set("modo", "tablero");
  const group = params.get("agrupar");
  if (group && SHARED_GROUPS.has(group)) out.set("agrupar", group);
  return out.toString();
}
