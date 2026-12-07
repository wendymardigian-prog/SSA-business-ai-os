/**
 * La grilla de Social, de a una cuenta (6/12/2026).
 *
 * Antes se pedian las 120 publicaciones mas nuevas del NEGOCIO entero y la
 * pantalla las repartia por cuenta: una cuenta que publica mucho tapaba a la
 * otra. Ahora cada cuenta pide las suyas, de a 120, con un cursor por
 * (fecha de publicacion, id) para «Cargar mas» sin repetir ni saltear.
 *
 * Lo que no tiene cuenta (publicaciones viejas o marcadas a mano sin cuenta) va
 * con la cuenta por defecto de su red, la mas antigua: la misma regla que
 * `tileBelongsToAccount`.
 *
 * Las metricas de cada baldosa salen de la ultima foto diaria de cada
 * publicacion, leida de a paginas (PostgREST corta cada respuesta en 1.000 y la
 * lista ascendente perdia justo las mas nuevas).
 *
 * Lo puro (cursor, pagina, baldosa) no toca la base; `loadAccountPosts` si, con
 * el cliente que le pasen: la pagina usa la sesion (la RLS de `social.view`).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { fetchAllPages } from "@/lib/shared/paginate";

type Db = SupabaseClient<Database>;

/** Cuantas publicaciones por cuenta y por vez. */
export const SOCIAL_PAGE_SIZE = 120;

export interface SocialTile {
  socialPostId: string;
  /** La cuenta con la que se publico (varias por red, 00236). Null en lo de antes o lo marcado a mano sin cuenta. */
  socialAccountId?: string | null;
  platform: string;
  mediaType: string | null;
  thumbnailUrl: string | null;
  caption: string | null;
  url: string | null;
  publishedAt: string | null;
  origin: "system" | "external";
  views: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  engagement: number | null;
}

/** Donde quedo la ultima publicacion cargada. */
export interface SocialPostsCursor {
  publishedAt: string;
  id: string;
}

/** Lo que sabe la pantalla de cada cuenta: si hay mas y desde donde seguir. */
export interface SocialPageState {
  hasMore: boolean;
  nextCursor: SocialPostsCursor | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** El cursor que manda el navegador, validado. Null si no sirve. */
export function parseCursor(raw: unknown): SocialPostsCursor | null {
  if (!raw || typeof raw !== "object") return null;
  const { publishedAt, id } = raw as Record<string, unknown>;
  if (typeof id !== "string" || !UUID.test(id)) return null;
  if (typeof publishedAt !== "string" || publishedAt.length > 40) return null;
  if (Number.isNaN(new Date(publishedAt).getTime())) return null;
  return { publishedAt, id };
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/**
 * De lo pedido (una fila de mas para saber si sigue), la pagina, si hay mas y
 * el cursor para la proxima.
 */
export function pageOf<T extends { id: string; published_at: string | null }>(
  rows: T[],
  size = SOCIAL_PAGE_SIZE,
): { rows: T[]; state: SocialPageState } {
  const hasMore = rows.length > size;
  const page = hasMore ? rows.slice(0, size) : rows;
  const last = page[page.length - 1];
  return {
    rows: page,
    state: {
      hasMore,
      nextCursor: hasMore && last?.published_at ? { publishedAt: last.published_at, id: last.id } : null,
    },
  };
}

/** El filtro de PostgREST que pide lo que viene DESPUES del cursor (mas viejo, o igual fecha y menor id). */
export function cursorFilter(cursor: SocialPostsCursor): string {
  const at = JSON.stringify(cursor.publishedAt);
  return `published_at.lt.${at},and(published_at.eq.${at},id.lt.${cursor.id})`;
}

export interface MetricSnapshot {
  views: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
}

export interface PostRow {
  id: string;
  platform: string;
  media_type: string | null;
  thumbnail_url: string | null;
  caption: string | null;
  url: string | null;
  published_at: string | null;
  origin: string;
  social_account_id: string | null;
}

/** Una baldosa: la publicacion con su ultima foto de metricas. */
export function buildTile(post: PostRow, row: MetricSnapshot | undefined): SocialTile {
  const interactions = [row?.likes, row?.comments, row?.shares, row?.saves].filter(
    (v): v is number => typeof v === "number",
  );
  const denominator = row?.reach ?? row?.views ?? null;

  return {
    socialPostId: post.id,
    socialAccountId: post.social_account_id,
    platform: post.platform,
    mediaType: post.media_type,
    thumbnailUrl: post.thumbnail_url,
    caption: post.caption,
    url: post.url,
    publishedAt: post.published_at,
    origin: post.origin as "system" | "external",
    views: row?.views ?? null,
    reach: row?.reach ?? null,
    likes: row?.likes ?? null,
    comments: row?.comments ?? null,
    shares: row?.shares ?? null,
    saves: row?.saves ?? null,
    engagement:
      interactions.length > 0 && denominator !== null && denominator > 0
        ? Number(((interactions.reduce((a, b) => a + b, 0) / denominator) * 100).toFixed(2))
        : null,
  };
}

/** La ultima foto de cada publicacion. Las filas vienen ordenadas por fecha: la ultima que se escribe es la mas nueva. */
export function latestSnapshots<T extends MetricSnapshot & { social_post_id: string }>(rows: T[]): Map<string, T> {
  const latest = new Map<string, T>();
  for (const row of rows) latest.set(row.social_post_id, row);
  return latest;
}

/**
 * Una pagina de publicaciones de UNA cuenta, con sus metricas.
 *
 * `includeUnassigned`: la cuenta por defecto de su red se lleva tambien lo que
 * no tiene cuenta. Lanza si la base falla: la pagina lo muestra como error.
 */
export async function loadAccountPosts(
  supabase: Db,
  params: {
    workspaceId: string;
    account: { id: string; platform: string };
    includeUnassigned: boolean;
    cursor?: SocialPostsCursor | null;
    size?: number;
  },
): Promise<{ tiles: SocialTile[]; state: SocialPageState }> {
  const size = params.size ?? SOCIAL_PAGE_SIZE;

  let query = supabase
    .from("social_posts")
    .select("id, platform, media_type, thumbnail_url, caption, url, published_at, origin, social_account_id")
    .eq("workspace_id", params.workspaceId)
    .eq("platform", params.account.platform as never)
    .is("deleted_at", null)
    .not("published_at", "is", null);

  query = params.includeUnassigned
    ? query.or(`social_account_id.eq.${params.account.id},social_account_id.is.null`)
    : query.eq("social_account_id", params.account.id);

  if (params.cursor) query = query.or(cursorFilter(params.cursor));

  const { data, error } = await query
    .order("published_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(size + 1);
  if (error) throw new Error(`no pude leer las publicaciones: ${error.message}`);

  const { rows, state } = pageOf((data ?? []) as PostRow[], size);
  if (rows.length === 0) return { tiles: [], state };

  const ids = rows.map((r) => r.id);
  const metrics = await fetchAllPages<MetricSnapshot & { social_post_id: string }>((from, to) =>
    supabase
      .from("social_post_metrics_daily")
      .select("social_post_id, date, views, reach, likes, comments, shares, saves")
      .in("social_post_id", ids)
      .order("date")
      .order("social_post_id")
      .range(from, to),
  );
  if (metrics.error) throw new Error(`no pude leer las metricas: ${metrics.error}`);

  const latest = latestSnapshots(metrics.rows);
  return { tiles: rows.map((post) => buildTile(post, latest.get(post.id))), state };
}
