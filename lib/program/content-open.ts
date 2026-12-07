// @plantilla-quitar(servicios)
/**
 * Portal › Contenido en tarjetas: qué módulos dejó abiertos cada persona, en su navegador. Es una comodidad: si el
 * navegador no deja guardar (ventana privada, datos bloqueados), todo arranca cerrado y no pasa nada.
 */
export const openStorageKey = (productId: string) => `ssa:portal-contenido:${productId}`;

type Store = Pick<Storage, "getItem" | "setItem">;

function storage(): Store | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Los módulos abiertos guardados, solo los que siguen existiendo. */
export function readOpenModules(productId: string, existing: readonly string[], store: Store | null = storage()): Set<string> {
  try {
    const raw = store?.getItem(openStorageKey(productId));
    const ids = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(ids)) return new Set();
    const alive = new Set(existing);
    return new Set(ids.filter((x): x is string => typeof x === "string" && alive.has(x)));
  } catch {
    return new Set();
  }
}

export function writeOpenModules(productId: string, open: ReadonlySet<string>, store: Store | null = storage()): void {
  try {
    store?.setItem(openStorageKey(productId), JSON.stringify([...open]));
  } catch {
    // Sin dónde guardar: queda abierto solo mientras dure la página.
  }
}

export function toggleOpen(open: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(open);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

export function setAllOpen(ids: readonly string[], open: boolean): Set<string> {
  return open ? new Set(ids) : new Set();
}
