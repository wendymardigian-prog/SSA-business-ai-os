/**
 * El job que sincroniza las metricas de UNA cuenta (F47).
 *
 * Una cuenta por job, no todas juntas: si Threads tarda dos minutos, eso no
 * puede dejar a Instagram sin sincronizar. Cada una falla o sale por su
 * cuenta, y el error queda escrito donde se ve.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, OAuthProvider, SocialPlatform } from "@/lib/types/database";
import { registerJobHandler, type JobContext } from "@/lib/jobs/registry";
import { getZernioApiKey } from "@/lib/integrations/zernio-key";
import { readSecret, SECRET_NAMES, oauthSecretName } from "@/lib/vault";
import { getOAuthAdapter } from "@/lib/oauth/registry";
import { findWorkspaceConnection } from "@/lib/oauth/workspace-connection";
import { needsFreshToken, refreshConnection } from "@/lib/social/refresh-connection";
import { readZernioMetrics } from "@/lib/metrics/zernio";
import { zernioAccountAccess } from "@/lib/metrics/zernio-account";
import { startSocialHistoryImport } from "@/lib/metrics/history-import";
import { isHistoryPlatform } from "@/lib/metrics/history-state";
import { readThreadsMetrics } from "@/lib/metrics/threads";
import { readYouTubeMetrics } from "@/lib/metrics/youtube";
import { readReachBreakdown } from "@/lib/meta/instagram-graph";
import { getMetaToken } from "@/lib/meta/token";
import { parseMetaConfig } from "@/lib/meta/accounts";
import {
  markAccountSync,
  persistAccountMetrics,
  persistAccountProfile,
  persistPosts,
  refreshPostDetails,
  storedPosts,
  syncExternalVisibility,
  syncDate,
} from "@/lib/metrics/sync";
import { readWindowStart, selectPostsToPersist } from "@/lib/metrics/rules";
import { EMPTY_READER_RESULT, type ReaderResult } from "@/lib/metrics/types";
import { canReadComments, readThreadsReplies, readYouTubeComments, readZernioComments } from "@/lib/comments/sync";
import { storeComment } from "@/lib/comments/store";
import { adoptOrphanComments } from "@/lib/comments/adopt";
import { createZernioClient } from "@/lib/zernio-client";
import { notifySystemFailure } from "@/lib/notifications/system-alerts";

type Db = SupabaseClient<Database>;

export const METRICS_SYNC_JOB = "metrics_sync";

export interface MetricsSyncPayload {
  workspaceId?: string;
  socialAccountId?: string;
}

/**
 * El token OAuth de una conexion del workspace, renovado si esta por vencer.
 *
 * Lo mismo que hace `credentialsForPublisher` al publicar (A2): el token de
 * Google dura una hora, asi que leer metricas de YouTube sin renovar falla
 * con 401 casi siempre. Si el refresco no sale, se devuelve null y la cuenta
 * se saltea con aviso, que es como el job trata a una cuenta sin token.
 */
async function oauthToken(
  supabase: Db,
  workspaceId: string,
  provider: OAuthProvider,
  /** El canal, para YouTube: cada canal tiene su conexion (00374). */
  externalAccountId?: string | null,
): Promise<string | null> {
  const data = await findWorkspaceConnection(supabase, workspaceId, provider, externalAccountId);

  if (!data) return null;

  if (needsFreshToken(data.token_expires_at)) {
    const adapter = getOAuthAdapter(provider);
    if (adapter?.refresh) {
      try {
        return await refreshConnection(supabase, {
          id: data.id,
          workspace_id: workspaceId,
          vault_secret_prefix: data.vault_secret_prefix,
        }, adapter);
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        console.error(`[metrics-sync] no pude renovar ${provider}:`, detail);
        // Fallos del sistema (25/11/2026): la conexión del negocio no se renovó. Un aviso por proveedor (y canal, en
        // YouTube) que no se repite en 7 días. Nunca lanza.
        await notifySystemFailure({
          supabase,
          workspaceId,
          type: "google_business_token_error",
          key: `oauth:${provider}${externalAccountId ? `:${externalAccountId}` : ""}`,
          title: `${adapter.label}: no se pudo renovar la conexión del negocio`,
          body: `Motivo: ${detail}. Las métricas de esa red no se actualizan hasta reconectarla en Integraciones.`,
          area: "integrations",
          metadata: { provider },
        });
        return null;
      }
    }
  }

  return readSecret(supabase, workspaceId, oauthSecretName(data.vault_secret_prefix, "access_token"));
}

/**
 * Lee la cuenta con el lector que corresponde a su red.
 *
 * Devuelve el resultado vacio con un aviso cuando falta la conexion: que una
 * cuenta no tenga token no es una falla del job, es una cuenta por conectar.
 */
async function readAccount(
  supabase: Db,
  account: {
    id: string;
    workspace_id: string;
    platform: string;
    external_id: string | null;
    channel_id: string | null;
  },
  fromDate: string,
  toDate: string,
): Promise<ReaderResult> {
  switch (account.platform) {
    case "instagram":
    case "tiktok": {
      const access = await zernioAccountAccess(supabase, account);
      if (!access.ok) return { ...EMPTY_READER_RESULT, warnings: [access.warning] };

      return readZernioMetrics({
        apiKey: access.apiKey,
        accountId: access.accountId,
        platform: account.platform,
        fromDate,
        toDate,
      });
    }

    case "threads": {
      const token = await oauthToken(supabase, account.workspace_id, "threads");
      if (!token || !account.external_id) {
        return { ...EMPTY_READER_RESULT, warnings: ["Threads no esta conectado"] };
      }
      return readThreadsMetrics({ token, userId: account.external_id });
    }

    case "youtube": {
      const token = await oauthToken(supabase, account.workspace_id, "google", account.external_id);
      if (!token || !account.external_id) {
        return { ...EMPTY_READER_RESULT, warnings: ["YouTube no esta conectado"] };
      }
      return readYouTubeMetrics({
        token,
        channelId: account.external_id,
        startDate: fromDate,
        endDate: toDate,
      });
    }

    case "linkedin":
      // LinkedIn no da metricas de posts sin partnership. Se dice y se sigue.
      return {
        ...EMPTY_READER_RESULT,
        warnings: ["LinkedIn no permite leer metricas de publicaciones desde afuera."],
      };

    default:
      return EMPTY_READER_RESULT;
  }
}

/**
 * Completa el alcance por tipo de seguidor de los posts de Instagram.
 *
 * Solo lo da la Graph de Meta, y solo si hay token. Sin el, las metricas de
 * Instagram estan igual: falta una columna de `extra`, no la fila.
 */
async function enrichInstagramReach(
  supabase: Db,
  workspaceId: string,
  result: ReaderResult,
): Promise<void> {
  const token = await getMetaToken(supabase, workspaceId);
  if (!token) return;

  for (const post of result.posts) {
    const breakdown = await readReachBreakdown({ mediaId: post.externalPostId, token });
    if (!breakdown) continue;
    post.metrics.extra = {
      ...post.metrics.extra,
      reach_followers: breakdown.followers,
      reach_non_followers: breakdown.nonFollowers,
    };
  }
}

/** Vuelve a leer los comentarios de los posts recientes. */
async function syncComments(
  supabase: Db,
  account: { id: string; workspace_id: string; platform: string; external_id: string | null },
  posts: Array<{ externalPostId: string }>,
): Promise<string[]> {
  if (!canReadComments(account.platform)) return [];

  const warnings: string[] = [];

  for (const post of posts) {
    let read: Awaited<ReturnType<typeof readZernioComments>> = { comments: [], warnings: [] };

    if (account.platform === "instagram" || account.platform === "tiktok") {
      const key = await getZernioApiKey(account.workspace_id, { supabase: supabase as never });
      if (!key || !account.external_id) continue;
      read = await readZernioComments({
        client: createZernioClient(key),
        postId: post.externalPostId,
        accountId: account.external_id,
        platform: account.platform,
      });
    } else if (account.platform === "threads") {
      const token = await oauthToken(supabase, account.workspace_id, "threads");
      if (!token) continue;
      read = await readThreadsReplies({ token, postId: post.externalPostId });
    } else if (account.platform === "youtube") {
      const token = await oauthToken(supabase, account.workspace_id, "google", account.external_id);
      if (!token) continue;
      read = await readYouTubeComments({
        token,
        videoId: post.externalPostId,
        channelId: account.external_id,
      });
    }

    warnings.push(...read.warnings);

    for (const comment of read.comments) {
      await storeComment(supabase, {
        workspaceId: account.workspace_id,
        socialAccountId: account.id,
        comment,
      });
    }
  }

  return warnings;
}

async function handleMetricsSync({ supabase, job }: JobContext): Promise<void> {
  const payload = (job.payload ?? {}) as MetricsSyncPayload;
  if (!payload.socialAccountId || !payload.workspaceId) {
    throw new Error(`job ${job.id} de metricas sin socialAccountId o workspaceId`);
  }

  const { data: account } = await supabase
    .from("social_accounts")
    .select("id, workspace_id, platform, external_id, channel_id")
    .eq("id", payload.socialAccountId)
    .maybeSingle();

  if (!account) {
    console.log(`[metricas] la cuenta ${payload.socialAccountId} ya no existe`);
    return;
  }

  const { data: workspace } = await supabase
    .from("workspaces")
    .select("timezone")
    .eq("id", account.workspace_id)
    .maybeSingle();

  const now = new Date();
  const date = syncDate(now, workspace?.timezone ?? null);

  // Solo la ventana que todavia cambia: pedirle a la API los mil posts
  // historicos cada noche quema la cuota y no aporta un dato (F45). Son 30
  // dias, y se estira hacia atras (hasta 90) solo si hay un post guardado al
  // que ya le toca su lectura semanal (F79).
  const stored = await storedPosts(supabase, account.id);
  const fromDate = readWindowStart(now, stored);

  const result = await readAccount(supabase, account, fromDate, date);

  // De lo que la red devolvio, solo lo que toca hoy: a uno de 45 dias leido
  // hace tres dias no se le vuelve a pedir nada hasta que pase la semana.
  // A los demas se les actualiza lo descriptivo (formato, miniatura), que ya
  // vino en la misma lectura.
  await syncExternalVisibility(supabase, {
    socialAccountId: account.id,
    hidden: result.hiddenPostIds ?? [],
    visible: result.posts.map((p) => p.externalPostId),
    now,
  });

  const selected = selectPostsToPersist(result.posts, stored, now);
  const selectedIds = new Set(selected.map((p) => p.externalPostId));
  await refreshPostDetails(supabase, {
    socialAccountId: account.id,
    posts: result.posts.filter((p) => !selectedIds.has(p.externalPostId)),
  });
  result.posts = selected;

  if (result.profile) {
    await persistAccountProfile(supabase, { socialAccountId: account.id, profile: result.profile });
  }

  if (account.platform === "instagram") {
    await enrichInstagramReach(supabase, account.workspace_id, result);
  }

  const persisted = await persistPosts(supabase, {
    workspaceId: account.workspace_id,
    socialAccountId: account.id,
    platform: account.platform,
    posts: result.posts,
    date,
    now,
  });

  for (const snapshot of result.accountDaily) {
    await persistAccountMetrics(supabase, {
      workspaceId: account.workspace_id,
      socialAccountId: account.id,
      date,
      snapshot,
    });
  }

  const commentWarnings = await syncComments(supabase, account, result.posts);

  // Las publicaciones recien sincronizadas pueden ser a las que cuelgan comentarios
  // que entraron huerfanos por el webhook (F76). Nunca lanza.
  await adoptOrphanComments(supabase, account.workspace_id, account.platform as SocialPlatform);

  await markAccountSync(supabase, {
    socialAccountId: account.id,
    now,
    error: [...result.warnings, ...persisted.warnings, ...commentWarnings][0] ?? null,
  });

  // Sin captions ni textos: el log no lleva el contenido de las piezas.
  console.log(
    `[metricas] ${account.platform}: ${persisted.publications} publicaciones, ` +
      `${persisted.metricRows} filas, ${persisted.created} nuevas`,
  );

  // Instagram y TikTok: la primera vez, el historial completo (00551). Idempotente (una cuenta ya importada no
  // arranca otra) y nunca tumba la sincronizacion: sin la columna, o con un error, se intenta la noche siguiente.
  if (isHistoryPlatform(account.platform) && !result.warnings.length) {
    try {
      await startSocialHistoryImport(supabase, account.id);
    } catch (err) {
      console.error("[metricas] no pude arrancar el historial:", err instanceof Error ? err.message : String(err));
    }
  }
}

export function registerMetricsHandlers(): void {
  registerJobHandler(METRICS_SYNC_JOB, handleMetricsSync);
}
