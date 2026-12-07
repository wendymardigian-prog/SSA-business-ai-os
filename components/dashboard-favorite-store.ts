"use client";

import { useSyncExternalStore } from "react";

/**
 * El dashboard favorito, compartido entre las pantallas de Dashboards. Cada pantalla monta su propio
 * selector y el layout no se vuelve a pedir al cambiar de dashboard: con un estado propio, el pin recien
 * marcado se perderia al pasar a otro. Mientras nadie marco nada, vale lo que trajo el servidor.
 *
 * `undefined` = nadie lo toco todavia (vale lo del servidor); `null` = se saco.
 */
let current: string | null | undefined;
const listeners = new Set<() => void>();

function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export function setSharedDashboardFavorite(next: string | null) {
  current = next;
  for (const listener of listeners) listener();
}

export function useDashboardFavorite(initial: string | null): string | null {
  return useSyncExternalStore(
    subscribe,
    () => (current === undefined ? initial : current),
    () => initial,
  );
}
