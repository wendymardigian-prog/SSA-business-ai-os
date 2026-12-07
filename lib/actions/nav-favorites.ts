"use server";

import { createClient } from "@/lib/supabase/server";
import { isValidTimeZone } from "@/lib/timezone";
import { COLLAPSIBLE_GROUPS, isFavoriteCandidate, type NavFavorites, type NavGroupId } from "@/lib/nav/items";
import { mergeFavoritesJson, type FavoritesChange, type FavoritesJson } from "@/lib/nav/favorites-json";
import { isDashboardFavoriteCandidate } from "@/lib/dashboards/favorite";
import type { Json } from "@/lib/types/database";

type Result = { ok: true; favorites: NavFavorites } | { ok: false; error: string };
type DashboardResult = { ok: true; favorite: string | null } | { ok: false; error: string };

const FAILED = "No pude guardar la favorita. Probá de nuevo.";

/**
 * Marca (o saca, con `href: null`) la pantalla favorita de una seccion del menu.
 *
 * La persona sale SIEMPRE de la sesion. El grupo tiene que ser una seccion colapsable y el href un item
 * de ESA seccion (lista blanca de `NAV_ITEMS`): nunca se guarda una URL libre. No pide permisos: es una
 * preferencia propia, y una favorita que la persona no ve se ignora al dibujar el menu.
 *
 * Sin fila de `user_preferences` todavia (primer ingreso), la crea con la zona del navegador, igual que
 * los avisos (`lib/actions/account.ts`): sin una zona valida no la crea.
 */
export async function setNavFavorite(input: { group: string; href: string | null; browserTimezone?: string }): Promise<Result> {
  if (!COLLAPSIBLE_GROUPS.includes(input.group as NavGroupId)) return { ok: false, error: "Esa sección no existe." };
  if (input.href !== null && !isFavoriteCandidate(input.group, input.href)) return { ok: false, error: "Esa pantalla no es de esta sección." };

  const saved = await writeFavorites({ kind: "nav", group: input.group as NavGroupId, href: input.href }, input.browserTimezone);
  return saved.ok ? { ok: true, favorites: saved.json.nav } : saved;
}

/**
 * Fija (o saca, con `key: null`) el dashboard favorito de quien mira: el que abre «Dashboards». Es uno
 * por persona, para todos sus negocios. Misma regla que el menu: sale de la sesion, lista blanca
 * (`DASHBOARDS`) y sin permisos (si no lo puede ver en un negocio, `defaultDashboard` lo ignora).
 */
export async function setDashboardFavorite(input: { key: string | null; browserTimezone?: string }): Promise<DashboardResult> {
  if (input.key !== null && !isDashboardFavoriteCandidate(input.key)) return { ok: false, error: "Ese dashboard no existe." };

  const saved = await writeFavorites({ kind: "dashboard", key: input.key }, input.browserTimezone);
  return saved.ok ? { ok: true, favorite: saved.json.dashboard } : saved;
}

/**
 * Lee lo guardado, aplica el cambio sin perder la otra parte (menu o dashboard: `mergeFavoritesJson`)
 * y escribe. Un error al leer NO se toma como «sin favoritas»: pisaria lo guardado.
 */
async function writeFavorites(
  change: FavoritesChange,
  browserTimezone: string | undefined,
): Promise<{ ok: true; json: FavoritesJson } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return { ok: false, error: "Tu sesión venció. Volvé a entrar." };
  const userId = auth.user.id;

  const { data: row, error: readError } = await supabase.from("user_preferences").select("nav_favorites").eq("user_id", userId).maybeSingle();
  if (readError) {
    console.error("[menu] no pude leer las favoritas:", readError.message);
    return { ok: false, error: FAILED };
  }

  const json = mergeFavoritesJson(row?.nav_favorites, change);
  const value = json.value as unknown as Json;

  if (row) {
    const { error } = await supabase.from("user_preferences").update({ nav_favorites: value }).eq("user_id", userId);
    if (error) {
      console.error("[menu] no pude guardar la favorita:", error.message);
      return { ok: false, error: FAILED };
    }
    return { ok: true, json };
  }

  if (!browserTimezone || !isValidTimeZone(browserTimezone)) return { ok: false, error: FAILED };
  const { error } = await supabase
    .from("user_preferences")
    .insert({ user_id: userId, timezone: browserTimezone, timezone_source: "browser", nav_favorites: value });
  if (error?.code === "23505") {
    // La fila aparecio entre la lectura y esto (el arranque guardo la zona): se guarda como cambio.
    const { error: updateError } = await supabase.from("user_preferences").update({ nav_favorites: value }).eq("user_id", userId);
    if (updateError) {
      console.error("[menu] no pude guardar la favorita:", updateError.message);
      return { ok: false, error: FAILED };
    }
    return { ok: true, json };
  }
  if (error) {
    console.error("[menu] no pude crear las preferencias:", error.message);
    return { ok: false, error: FAILED };
  }
  return { ok: true, json };
}
