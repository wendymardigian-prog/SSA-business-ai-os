import { cache } from "react";
import { getAuthUser } from "@/lib/supabase/auth-user";
import { parseNavFavorites, type NavFavorites } from "@/lib/nav/items";
import { parseDashboardFavorite } from "@/lib/dashboards/favorite";

/**
 * Lo guardado en `user_preferences.nav_favorites` (00357) para quien mira, sin interpretar: las favoritas
 * del menu y el dashboard favorito salen de la misma lectura (una sola consulta por pedido, con cache()).
 *
 * Consulta aparte de la zona horaria a proposito: si la columna todavia no existe (la migracion se
 * aplica antes o despues del codigo), esto devuelve null y la zona sigue andando. Nunca lanza.
 */
const getRawFavorites = cache(async (): Promise<unknown> => {
  try {
    const { supabase, user } = await getAuthUser();
    if (!user) return null;
    const { data, error } = await supabase.from("user_preferences").select("nav_favorites").eq("user_id", user.id).maybeSingle();
    if (error) {
      console.error("[menu] no pude leer las favoritas:", error.message);
      return null;
    }
    return data?.nav_favorites ?? null;
  } catch (err) {
    console.error("[menu] no pude leer las favoritas:", err instanceof Error ? err.message : "error desconocido");
    return null;
  }
});

/** Las pantallas favoritas del menu. Sin ellas, {}: el menu funciona igual. */
export const getNavFavorites = cache(async (): Promise<NavFavorites> => parseNavFavorites(await getRawFavorites()));

/** La key del dashboard favorito (`lib/dashboards/favorite.ts`). Sin favorito, null. */
export const getDashboardFavorite = cache(async (): Promise<string | null> => parseDashboardFavorite(await getRawFavorites()));
