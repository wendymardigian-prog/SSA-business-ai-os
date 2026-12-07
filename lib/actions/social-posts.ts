"use server";

import { getPermissionAction } from "@/lib/auth/guards";
import { isUuid, loadAccountPosts, parseCursor, type SocialPageState, type SocialTile } from "@/lib/social/posts-page";

/**
 * «Cargar mas» de la grilla de Social (6/12/2026): las 120 publicaciones que
 * siguen de UNA cuenta, despues del cursor.
 *
 * Pide `social.view`, como la pagina. El negocio sale de la sesion, y la cuenta
 * tiene que ser de ese negocio: un id de otro negocio no devuelve nada. Lee con
 * la sesion, asi la RLS decide igual que en la pagina.
 */
export type LoadMoreSocialResult =
  | { ok: true; tiles: SocialTile[]; state: SocialPageState }
  | { ok: false; error: string };

export async function loadMoreSocialPosts(accountId: unknown, rawCursor: unknown): Promise<LoadMoreSocialResult> {
  const ctx = await getPermissionAction("social.view");
  if (!ctx) return { ok: false, error: "No tenés permiso para ver Social." };

  const cursor = parseCursor(rawCursor);
  if (!isUuid(accountId) || !cursor) return { ok: false, error: "No se pudo seguir cargando. Recargá la página." };

  const { data: accounts, error } = await ctx.supabase
    .from("social_accounts")
    .select("id, platform")
    .eq("workspace_id", ctx.workspace.id)
    .eq("is_active", true)
    .order("platform")
    .order("created_at", { ascending: true })
    .order("id");
  if (error) {
    console.error("[social] no pude leer las cuentas:", error.message);
    return { ok: false, error: "No se pudo cargar. Probá de nuevo." };
  }

  const account = (accounts ?? []).find((a) => a.id === accountId);
  if (!account) return { ok: false, error: "Esa cuenta ya no está conectada. Recargá la página." };

  // La cuenta por defecto de su red (la mas antigua) se lleva lo que no tiene cuenta, igual que en la pagina.
  const firstOfPlatform = (accounts ?? []).find((a) => a.platform === account.platform);

  try {
    const page = await loadAccountPosts(ctx.supabase, {
      workspaceId: ctx.workspace.id,
      account: { id: account.id, platform: account.platform as string },
      includeUnassigned: firstOfPlatform?.id === account.id,
      cursor,
    });
    return { ok: true, ...page };
  } catch (err) {
    console.error("[social] no pude cargar mas publicaciones:", err instanceof Error ? err.message : err);
    return { ok: false, error: "No se pudo cargar. Probá de nuevo." };
  }
}
