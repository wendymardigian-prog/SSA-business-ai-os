/**
 * Que dashboard se abre por defecto, en un solo lugar.
 *
 * Primero el favorito de la persona, si lo puede ver. Si no, el General (si lo puede
 * ver). Si no, Meta Ads si esta conectado (hay al menos una cuenta publicitaria sincronizando)
 * y la persona puede verlo; si no, Chat. Sin Chat, el primero que pueda abrir.
 * Sin ninguno, Mi cuenta: no pide permiso, asi que no hay vuelta en circulo con
 * `/dashboard`, que redirige aca.
 *
 * Puro y sin dependencias de servidor: lo prueba un test.
 */

import { availableDashboards } from "./available";

export const GENERAL_DASHBOARD_HREF = "/dashboard/dashboards/general"; // @plantilla-quitar(ventas)
export const ADS_DASHBOARD_HREF = "/dashboard/dashboards/ads";
export const CHAT_DASHBOARD_HREF = "/dashboard/dashboards/chat";
/** Donde caer cuando la persona no puede ver ningun dashboard. */
export const NO_DASHBOARD_HREF = "/dashboard/cuenta";

export interface DefaultDashboardInput {
  can: (permission: string) => boolean;
  /** Hay una cuenta publicitaria de Meta sincronizando. */
  adsConnected: boolean;
  /**
   * La key del dashboard que la persona fijo como favorito (`lib/dashboards/favorite.ts`). Gana si lo
   * puede ver, aunque no tenga datos (Meta desconectado): lo eligio ella. Sin permiso, se ignora.
   */
  favorite?: string | null;
}

export function defaultDashboard({ can, adsConnected, favorite }: DefaultDashboardInput): string {
  if (favorite) {
    const pinned = availableDashboards(can).find((d) => d.key === favorite);
    if (pinned) return pinned.href;
  }
  // El General es el resumen de todo el negocio: abre primero para quien lo puede ver.
  if (can("dashboards.general.view")) return GENERAL_DASHBOARD_HREF; // @plantilla-quitar(ventas)
  if (adsConnected && can("dashboards.ads.view")) return ADS_DASHBOARD_HREF;
  if (can("dashboards.chat.view")) return CHAT_DASHBOARD_HREF;
  return availableDashboards(can)[0]?.href ?? NO_DASHBOARD_HREF;
}
