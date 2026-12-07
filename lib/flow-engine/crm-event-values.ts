/**
 * Los valores de «Evento del CRM» (etiqueta, campo, motivo, rol, estado del pipeline): uno, varios o ninguno. PURO
 * (lo usan el panel y el matcher, `crmEventMatches`).
 *
 * Se guarda `values` (lista). El `value` de un solo valor de antes se sigue entendiendo como lista de uno. Sin nada,
 * dispara con cualquier valor. Con varios, alcanza con que coincida uno («cualquiera de»).
 */

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Lo elegido, como lista: `values` si tiene algo; si no, el `value` viejo. */
export function readCrmValues(config: unknown): string[] {
  const c = (config && typeof config === "object" ? config : {}) as Record<string, unknown>;
  const list = Array.isArray(c.values) ? [...new Set(c.values.map(text).filter((x): x is string => x !== null))] : [];
  if (list.length > 0) return list;
  const one = text(c.value);
  return one ? [one] : [];
}

/** Lo que se escribe en el nodo: la lista (o nada) y el `value` viejo vacío, para que no queden dos fuentes. */
export function writeCrmValues(values: readonly string[]): { values: string[] | null; value: string } {
  const list = [...new Set(values.map(text).filter((x): x is string => x !== null))];
  return { values: list.length > 0 ? list : null, value: "" };
}

/** «vip, cliente» → ["vip", "cliente"]. */
export function parseCrmValues(raw: string): string[] {
  return [...new Set(raw.split(",").map((t) => t.trim()).filter(Boolean))];
}

/**
 * Estados del pipeline: todos del mismo rol. `["setter"]` = cualquier cambio del setter; `["setter:a", "setter:b"]` =
 * cuando pasa a cualquiera de esos. Devuelve el rol y los estados elegidos.
 */
export function readStatusChoice(values: readonly string[]): { role: string; statuses: string[] } {
  const first = values[0] ?? "";
  const role = first.split(":")[0] ?? "";
  const statuses = values
    .map((v) => v.split(":"))
    .filter(([r, s]) => r === role && !!s)
    .map(([, s]) => s);
  return { role, statuses };
}

export function writeStatusChoice(role: string, statuses: readonly string[]): string[] {
  if (!role) return [];
  return statuses.length > 0 ? statuses.map((s) => `${role}:${s}`) : [role];
}
