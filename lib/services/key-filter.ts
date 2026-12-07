// @plantilla-quitar(servicios)
/**
 * «Qué paso» o «qué fase» en un disparador de Servicios (se completó, se venció, empezó o terminó). PURO.
 *
 * Cada variante tiene su propio camino y sus claves al azar (`it_xxxxxx`, `ph_xxxxxx`): dos pasos que se llaman igual
 * en dos variantes son dos claves distintas. Por eso hay dos modos:
 *  - `any_of` («Es cualquiera de»): una lista de claves exactas, de una o varias variantes. Vacía = cualquiera.
 *  - `contains` («Contiene»): parte del nombre. Vale cualquier paso (o fase) cuyo nombre lo tenga, sin mayúsculas ni
 *    tildes; una variante nueva con ese nombre entra sola. El evento NO trae el nombre: lo resuelve el disparador
 *    leyendo el camino de la variante (`lib/flow-engine/registry/service-triggers.ts`).
 *
 * Se siguen entendiendo los filtros viejos de un solo valor (`item_key`, `phase_key`) como `any_of` de uno.
 *
 * Solo para los disparadores por evento: los relativos y periódicos (`service_relative`, `service_phase_periodic`) los
 * calcula la base con UNA clave (`item_key` / `phase_key`) y no pasan por acá.
 */

export type KeyFilterKind = "item" | "phase";
export type KeyFilterMode = "any_of" | "contains";

export interface KeyFilter {
  mode: KeyFilterMode;
  keys: string[];
  texts: string[];
}

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

function list(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.map(text).filter((x): x is string => x !== null))];
}

const fieldsOf = (kind: KeyFilterKind) => ({
  match: `${kind}_match`,
  keys: `${kind}_keys`,
  contains: `${kind}_name_contains`,
  legacy: `${kind}_key`,
});

/** Lo elegido en la config, con la clave vieja de un solo valor convertida a lista. */
export function readKeyFilter(config: unknown, kind: KeyFilterKind): KeyFilter {
  const c = (config && typeof config === "object" ? config : {}) as Record<string, unknown>;
  const f = fieldsOf(kind);
  const texts = list(c[f.contains]);
  if (c[f.match] === "contains") return { mode: "contains", keys: [], texts };
  const keys = list(c[f.keys]);
  if (keys.length === 0) {
    const legacy = text(c[f.legacy]);
    if (legacy) return { mode: "any_of", keys: [legacy], texts: [] };
  }
  return { mode: "any_of", keys, texts: [] };
}

/** ¿El filtro no elige nada? (= cualquier paso o fase). Un «Contiene» sin texto NO es vacío: no se puede publicar. */
export function isEmptyKeyFilter(f: KeyFilter): boolean {
  return f.mode === "any_of" && f.keys.length === 0;
}

/**
 * Lo que se escribe en la config al guardar: el modo y su lista, SIN la clave vieja de un solo valor (para que no
 * queden dos fuentes que digan cosas distintas).
 */
export function writeKeyFilter(kind: KeyFilterKind, f: KeyFilter): Record<string, unknown> {
  const n = fieldsOf(kind);
  const keys = [...new Set(f.keys.map(text).filter((x): x is string => x !== null))];
  const texts = [...new Set(f.texts.map(text).filter((x): x is string => x !== null))];
  // `null` y no `undefined`: el panel escribe en el nodo y en su copia (`data.config`), y al publicar un `null` no
  // se copia a la fila (`buildDesiredTriggers`), así nunca vuelve lo viejo.
  if (f.mode === "contains") return { [n.match]: "contains", [n.contains]: texts, [n.keys]: null, [n.legacy]: null };
  return { [n.match]: null, [n.contains]: null, [n.keys]: keys.length > 0 ? keys : null, [n.legacy]: null };
}

/** Sin mayúsculas, sin tildes, con espacios simples. «Llamada de Onboarding» → «llamada de onboarding». */
export function normalizeName(v: unknown): string {
  return String(v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** ¿El nombre contiene alguno de los textos? Sin textos, no (un «Contiene» vacío no dispara nada). */
export function nameMatches(name: unknown, texts: readonly string[]): boolean {
  const n = normalizeName(name);
  if (!n) return false;
  return texts.some((t) => {
    const needle = normalizeName(t);
    return needle.length > 0 && n.includes(needle);
  });
}

/** «onboarding, bienvenida» → ["onboarding", "bienvenida"]. Lo que escribe la persona en el campo de texto. */
export function parseNameTexts(raw: string): string[] {
  return [...new Set(raw.split(",").map((t) => t.trim()).filter(Boolean))];
}

/**
 * La parte del filtro que se decide con lo que trae el evento. En `any_of`, la clave tiene que estar (lista vacía:
 * cualquiera). En `contains` no decide acá (devuelve true): el nombre se mira al disparar, con el camino a mano.
 */
export function keyFilterMatchesEvent(f: KeyFilter, actualKey: unknown): boolean {
  if (f.mode === "contains") return true;
  if (f.keys.length === 0) return true;
  const k = text(actualKey);
  return k !== null && f.keys.includes(k);
}

/** El nombre de una fase o un paso en un camino (`product_variants.journey_template`), por su clave. */
export function nameInTemplate(template: unknown, kind: KeyFilterKind, key: unknown): string | null {
  const k = text(key);
  if (!k) return null;
  const phases = (template as { phases?: unknown } | null)?.phases;
  if (!Array.isArray(phases)) return null;
  for (const ph of phases as Array<{ key?: unknown; name?: unknown; items?: unknown }>) {
    if (kind === "phase") {
      if (ph?.key === k) return text(ph.name);
      continue;
    }
    if (!Array.isArray(ph?.items)) continue;
    for (const it of ph.items as Array<{ key?: unknown; name?: unknown }>) if (it?.key === k) return text(it.name);
  }
  return null;
}
