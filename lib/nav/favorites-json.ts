/**
 * Arma el jsonb que se guarda en `user_preferences.nav_favorites`.
 *
 * En esa columna conviven dos cosas: la pantalla favorita de cada sección del menú (00357) y el
 * dashboard favorito (clave `dashboards`). Quien guarda una NO puede borrar la otra: por eso las dos
 * acciones pasan por acá, que conserva las dos partes ya validadas, aplica el cambio y descarta lo
 * desconocido.
 *
 * Puro: lo prueba un test.
 */

import { DASHBOARD_FAVORITE_KEY, parseDashboardFavorite } from "@/lib/dashboards/favorite";
import { parseNavFavorites, type NavFavorites, type NavGroupId } from "./items";

export type FavoritesChange =
  | { kind: "nav"; group: NavGroupId; href: string | null }
  | { kind: "dashboard"; key: string | null };

export interface FavoritesJson {
  nav: NavFavorites;
  dashboard: string | null;
  /** Lo que se escribe en la columna. */
  value: Record<string, string>;
}

/** Quien llama ya validó el cambio (grupo/href o key del dashboard). */
export function mergeFavoritesJson(raw: unknown, change: FavoritesChange): FavoritesJson {
  const nav: NavFavorites = { ...parseNavFavorites(raw) };
  let dashboard = parseDashboardFavorite(raw);

  if (change.kind === "nav") {
    if (change.href === null) delete nav[change.group];
    else nav[change.group] = change.href;
  } else {
    dashboard = change.key;
  }

  const value: Record<string, string> = {};
  for (const [group, href] of Object.entries(nav)) if (href) value[group] = href;
  if (dashboard) value[DASHBOARD_FAVORITE_KEY] = dashboard;
  return { nav, dashboard, value };
}
