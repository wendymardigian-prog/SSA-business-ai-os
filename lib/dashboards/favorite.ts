/**
 * El dashboard favorito de cada persona (6/12/2026, sin migración).
 *
 * Vive en la misma columna que las favoritas del menú (`user_preferences.nav_favorites`, 00357), con la
 * clave `dashboards`. Se guarda la `key` del dashboard ("ads", "chat"…), no su ruta: así sobrevive a un
 * cambio de ruta. La lista blanca es `DASHBOARDS`: nunca se guarda un texto libre.
 *
 * Es uno por persona, para todos sus negocios (decisión de producto). Si en este negocio no lo puede
 * ver, `defaultDashboard` lo ignora.
 *
 * Puro y sin dependencias de servidor: lo usan el selector (navegador) y la acción.
 */

import { DASHBOARDS } from "./available";

/** La clave dentro de `nav_favorites`. No es un grupo del menú, así que no choca con ninguno. */
export const DASHBOARD_FAVORITE_KEY = "dashboards";

/** Es la key de un dashboard que existe (los «Próximamente» no se pueden fijar). */
export function isDashboardFavoriteCandidate(key: unknown): key is string {
  return typeof key === "string" && DASHBOARDS.some((d) => !d.comingSoon && d.key === key);
}

/** Lee el favorito del jsonb guardado. Cualquier cosa rara da `null`. Nunca lanza. */
export function parseDashboardFavorite(raw: unknown): string | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const value = (raw as Record<string, unknown>)[DASHBOARD_FAVORITE_KEY];
  return isDashboardFavoriteCandidate(value) ? value : null;
}
