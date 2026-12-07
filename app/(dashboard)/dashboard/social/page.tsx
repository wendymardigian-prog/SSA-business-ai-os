import { requirePermission } from "@/lib/auth/guards";
import { resolveViewerTimezone } from "@/lib/user-timezone";
import { SocialView } from "@/components/social/social-view";
import { loadAccountPosts, type SocialPageState, type SocialTile } from "@/lib/social/posts-page";
import { accountsOf, type SocialAccountOption } from "@/lib/social/account-select";
import { accountName } from "@/lib/social/account-choice";
import {
  SOCIAL_PLATFORMS,
  buildUpcoming,
  latestProfileStats,
  type LinkedinSource,
  type ProfileSource,
  type UpcomingItem,
} from "@/lib/social/profile-page";

export const dynamic = "force-dynamic";

/**
 * La pagina Social (F54).
 *
 * El perfil de cada red conectada y su grilla de publicaciones, con las
 * metricas que la red no muestra. Pide el permiso `social.view` (F78): Owner y
 * Admin lo tienen siempre, y un rol personalizado se lo puede dar a un Member.
 * Las tablas de metricas lo dejan leer por la misma clave (00113).
 *
 * Todo sale de lo que ya se recolecto: esta pantalla no llama a ninguna API.
 * Las historias de Instagram quedan afuera (F100): dependen del token de Meta.
 *
 * El perfil muestra las cifras reales que lee la sincronizacion (F75): foto,
 * usuario, bio, link, seguidores, seguidos, publicaciones. Arriba de la grilla
 * van las "Proximas" (lo programado y lo tentativo), y cada red sin conectar
 * invita a conectarla. LinkedIn es una lista: no entrega metricas.
 */
export default async function SocialPage() {
  const ctx = await requirePermission("social.view");
  const { workspace, supabase } = ctx;

  const { data: accounts } = await supabase
    .from("social_accounts")
    .select("id, platform, username, display_name, bio, website, avatar_url, profile_url, profile_synced_at, profile_sync_error, created_at")
    .eq("workspace_id", workspace.id)
    .eq("is_active", true)
    .order("platform")
    // Varias cuentas por red (00236): la mas antigua primero, siempre en el mismo orden.
    .order("created_at", { ascending: true })
    .order("id");

  // Las redes conectadas, sin repetir, y una opcion por cuenta para el selector.
  const platforms = [...new Set((accounts ?? []).map((a) => a.platform as string))];
  const accountOptions: SocialAccountOption[] = (accounts ?? []).map((a) => ({
    id: a.id,
    platform: a.platform as string,
    label: accountName({ username: a.username, display_name: a.display_name, platform: a.platform as string }),
  }));
  const accountIds = (accounts ?? []).map((a) => a.id);

  // Los ultimos 30 dias de seguidores, para el mini grafico de tendencia.
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);

  // Las publicaciones, DE CADA CUENTA por separado (6/12/2026): antes eran las 120 mas nuevas del negocio entero y
  // una cuenta que publica mucho tapaba a la otra. Lo que no tiene cuenta va con la mas antigua de su red.
  const defaultByPlatform = new Map<string, string>();
  for (const a of accounts ?? []) if (!defaultByPlatform.has(a.platform as string)) defaultByPlatform.set(a.platform as string, a.id);

  const [{ data: followerRows }, postPages] = await Promise.all([
    accountIds.length > 0
      ? supabase
          .from("social_account_metrics_daily")
          .select("social_account_id, date, followers, extra")
          .in("social_account_id", accountIds)
          .gte("date", since)
          .order("date")
      : Promise.resolve({
          data: [] as Array<{ social_account_id: string; date: string; followers: number | null; extra: unknown }>,
        }),
    Promise.all(
      (accounts ?? [])
        .filter((a) => a.platform !== "linkedin")
        .map(async (a) => {
          const account = { id: a.id, platform: a.platform as string };
          const includeUnassigned = defaultByPlatform.get(account.platform) === a.id;
          try {
            return { accountId: a.id, ...(await loadAccountPosts(supabase, { workspaceId: workspace.id, account, includeUnassigned })) };
          } catch (err) {
            // Una cuenta que no se pudo leer no deja sin grilla a las otras.
            console.error("[social] no pude leer las publicaciones de una cuenta:", err instanceof Error ? err.message : err);
            return { accountId: a.id, tiles: [] as SocialTile[], state: { hasMore: false, nextCursor: null } };
          }
        }),
    ),
  ]);

  const tiles: SocialTile[] = postPages.flatMap((p) => p.tiles);
  const pages: Record<string, SocialPageState> = Object.fromEntries(postPages.map((p) => [p.accountId, p.state]));

  // Por CUENTA (00236): dos Instagram no se mezclan en una misma serie de seguidores.
  const knownAccountIds = new Set((accounts ?? []).map((a) => a.id));

  const followerPoints: Record<string, Array<{ date: string; followers: number | null }>> = {};
  for (const row of followerRows ?? []) {
    if (!knownAccountIds.has(row.social_account_id)) continue;
    (followerPoints[row.social_account_id] ??= []).push({ date: row.date, followers: row.followers });
  }

  // Las cifras de perfil que no son una serie (seguidos, publicaciones, videos,
  // vistas, me gusta): salen del `extra` de la lectura diaria (F75).
  const extraByAccount: Record<string, Array<{ date: string; extra: unknown }>> = {};
  for (const row of followerRows ?? []) {
    if (!knownAccountIds.has(row.social_account_id)) continue;
    (extraByAccount[row.social_account_id] ??= []).push({ date: row.date, extra: row.extra });
  }

  const profiles: Record<string, ProfileSource> = {};
  for (const account of accounts ?? []) {
    const platform = account.platform as string;
    const points = followerPoints[account.id] ?? [];
    const lastFollowers = [...points].reverse().find((p) => p.followers !== null)?.followers ?? null;
    const figures = latestProfileStats(extraByAccount[account.id] ?? []);

    profiles[account.id] = {
      platform,
      username: account.username,
      displayName: account.display_name,
      bio: account.bio,
      website: account.website,
      avatarUrl: account.avatar_url,
      profileUrl: account.profile_url,
      followers: lastFollowers,
      // Lo que la red dio de verdad. Lo que no dio queda en null y se muestra
      // como "—": un cero diria que la cuenta no tiene nada.
      following: figures.following,
      posts: figures.posts,
      videos: figures.videos,
      totalOther: platform === "youtube" ? figures.views : platform === "tiktok" ? figures.likes : null,
      syncError: account.profile_sync_error,
      syncedAt: account.profile_synced_at,
    };
  }

  // "Proximas": lo programado y lo tentativo de cada red. Las piezas con su
  // fecha planeada (jsonb) y lo que ya esta en la cola.
  const [{ data: pieceRows }, { data: queueRows }, { data: linkedinRowsRaw }] = await Promise.all([
    supabase
      .from("content_posts")
      .select("id, title, format, status, networks, archived_at")
      .eq("workspace_id", workspace.id)
      .is("archived_at", null)
      .order("updated_at", { ascending: false })
      .limit(300),
    supabase
      .from("social_posts")
      .select("content_post_id, platform, status, scheduled_at, social_account_id")
      .eq("workspace_id", workspace.id)
      .is("deleted_at", null)
      .not("content_post_id", "is", null)
      .limit(1000),
    // LinkedIn no entrega metricas: se muestra lo publicado desde el sistema.
    supabase
      .from("social_posts")
      .select("id, content_post_id, caption, status, published_at, scheduled_at, url, last_error")
      .eq("workspace_id", workspace.id)
      .eq("platform", "linkedin")
      .eq("origin", "system")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(60),
  ]);

  const now = new Date();
  const upcoming: Record<string, UpcomingItem[]> = {};
  for (const platform of SOCIAL_PLATFORMS) {
    upcoming[platform] = buildUpcoming({
      posts: (pieceRows ?? []).map((p) => ({
        id: p.id,
        title: p.title,
        format: p.format,
        status: p.status,
        networks: (Array.isArray(p.networks) ? p.networks : []) as Array<{ platform?: string; planned_at?: string | null; account_id?: string | null }>,
        archivedAt: p.archived_at,
      })),
      publications: (queueRows ?? []).map((q) => ({
        contentPostId: q.content_post_id as string,
        platform: q.platform,
        status: q.status,
        scheduledAt: q.scheduled_at,
        socialAccountId: q.social_account_id,
      })),
      platform,
      now,
    });
    // Una red con varias cuentas: lo que viene de CADA una (clave = id de la cuenta).
    const ofPlatform = accountsOf(accountOptions, platform);
    if (ofPlatform.length > 1) {
      for (const account of ofPlatform) {
        upcoming[account.id] = buildUpcoming({
          posts: (pieceRows ?? []).map((p) => ({
            id: p.id,
            title: p.title,
            format: p.format,
            status: p.status,
            networks: (Array.isArray(p.networks) ? p.networks : []) as Array<{ platform?: string; planned_at?: string | null; account_id?: string | null }>,
            archivedAt: p.archived_at,
          })),
          publications: (queueRows ?? []).map((q) => ({
            contentPostId: q.content_post_id as string,
            platform: q.platform,
            status: q.status,
            scheduledAt: q.scheduled_at,
            socialAccountId: q.social_account_id,
          })),
          platform,
          now,
          account: { id: account.id, defaultId: ofPlatform[0].id },
        });
      }
    }
  }

  const timeZone = await resolveViewerTimezone(workspace.timezone);

  const linkedin: LinkedinSource[] = (linkedinRowsRaw ?? []).map((r) => ({
    socialPostId: r.id,
    contentPostId: r.content_post_id,
    caption: r.caption,
    status: r.status,
    publishedAt: r.published_at,
    scheduledAt: r.scheduled_at,
    url: r.url,
    lastError: r.last_error,
  }));

  return (
    <SocialView
      platforms={platforms}
      accounts={accountOptions}
      profiles={profiles}
      tiles={tiles}
      pages={pages}
      followerPoints={followerPoints}
      upcoming={upcoming}
      linkedin={linkedin}
      canRefresh={ctx.can("integrations.manage")}
      canConnect={ctx.can("integrations.manage")}
      timeZone={timeZone}
    />
  );
}
