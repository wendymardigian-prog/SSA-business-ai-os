/**
 * Importar UNA vez el historial de publicaciones de una cuenta de Instagram o
 * TikTok (00551).
 *
 * La sincronizacion de cada noche solo pide la ventana que todavia cambia (30
 * dias, hasta 90). Asi lo anterior a conectar la cuenta nunca entraba. Esto lo
 * trae: todo lo que Zernio tiene guardado (lee su almacen, no gasta cuota de la
 * red), de a una pagina de 50 por vuelta de la cola (`social_history_import`),
 * hasta 1.000 publicaciones. Cada una entra con su fecha, link, ids, texto,
 * tipo, miniatura, lo descriptivo extra y una foto de sus numeros de HOY.
 *
 * Lo importado no trae comentarios (una llamada por publicacion) ni el alcance
 * por tipo de seguidor de Meta. El engagement a 7 dias de lo viejo queda vacio:
 * `maybeComputeD7` no congela una foto tardia (D7_MAX_LAG_DAYS).
 *
 * No lanza por un fallo de Zernio: la cola reintentaria a los 10 segundos encima
 * de la espera propia. Reagenda la misma pagina a 1, 5 y 15 minutos y despues
 * queda `partial` con el motivo. Un error de la base si lanza.
 */

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json, SocialPlatform } from "@/lib/types/database";
import { registerJobHandler, type JobContext } from "@/lib/jobs/registry";
import { scheduleJob } from "@/lib/scheduler";
import { readZernioMetrics } from "./zernio";
import { zernioAccountAccess, type ZernioAccountAccess } from "./zernio-account";
import { persistPosts, syncDate } from "./sync";
import { adoptOrphanComments } from "@/lib/comments/adopt";
import {
  HISTORY_FROM_DATE,
  afterHistoryFailure,
  afterHistoryPage,
  canStartHistoryImport,
  isHistoryPlatform,
  newHistoryState,
  parseHistoryState,
  type HistoryImportState,
} from "./history-state";

type Db = SupabaseClient<Database>;

export const SOCIAL_HISTORY_IMPORT_JOB = "social_history_import";

/** La pausa entre una pagina y la siguiente: no amontonar pedidos a Zernio. */
const NEXT_PAGE_DELAY_MS = 2_000;

export interface SocialHistoryPayload {
  workspaceId: string;
  socialAccountId: string;
  runId: string;
  page: number;
  /** Cuantas veces ya fallo esta pagina. */
  attempt?: number;
}

/** Lo que se puede reemplazar en los tests. */
export interface SocialHistoryDeps {
  now?: () => Date;
  access?: typeof zernioAccountAccess;
  read?: typeof readZernioMetrics;
  persist?: typeof persistPosts;
  schedule?: typeof scheduleJob;
  adoptComments?: typeof adoptOrphanComments;
}

type AccountRow = {
  id: string;
  workspace_id: string;
  platform: string;
  external_id: string | null;
  channel_id: string | null;
  is_active: boolean;
  history_import: Json | null;
};

async function loadAccount(service: Db, socialAccountId: string): Promise<AccountRow | null> {
  const { data, error } = await service
    .from("social_accounts")
    .select("id, workspace_id, platform, external_id, channel_id, is_active, history_import")
    .eq("id", socialAccountId)
    .maybeSingle();
  if (error) throw new Error(`no pude leer la cuenta social: ${error.message}`);
  return (data as AccountRow | null) ?? null;
}

/**
 * Escribe el avance solo si la corrida sigue siendo la misma. Devuelve false si
 * otra corrida la reemplazo (esta vuelta se descarta).
 */
async function writeState(
  service: Db,
  socialAccountId: string,
  expectedRunId: string,
  state: HistoryImportState,
): Promise<boolean> {
  const { data, error } = await service
    .from("social_accounts")
    .update({ history_import: state as unknown as Json })
    .eq("id", socialAccountId)
    .eq("history_import->>run_id", expectedRunId)
    .select("id");
  if (error) throw new Error(`no pude guardar el avance del historial: ${error.message}`);
  return (data ?? []).length > 0;
}

function dedupeKey(payload: SocialHistoryPayload): string {
  return `${SOCIAL_HISTORY_IMPORT_JOB}:${payload.socialAccountId}:${payload.runId}:${payload.page}:${payload.attempt ?? 0}`;
}

/** Encola una vuelta. Si ya hay una igual pendiente (23505 por la clave de dedupe), alcanza con esa. */
async function enqueue(
  service: Db,
  schedule: typeof scheduleJob,
  payload: SocialHistoryPayload,
  runAt: Date,
): Promise<void> {
  try {
    await schedule(service, SOCIAL_HISTORY_IMPORT_JOB, { ...payload }, runAt, dedupeKey(payload));
  } catch (err) {
    if ((err as { code?: string } | null)?.code === "23505") return;
    throw err;
  }
}

export type StartHistoryResult =
  | { started: true; runId: string }
  | { started: false; reason: "not_found" | "inactive" | "platform" | "already" };

/**
 * Arranca (o retoma) la importacion de una cuenta. Idempotente: si ya termino o
 * hay una corriendo, no hace nada. El reclamo es un UPDATE condicional, asi dos
 * llamadas a la vez arrancan una sola corrida.
 */
export async function startSocialHistoryImport(
  service: Db,
  socialAccountId: string,
  deps: Pick<SocialHistoryDeps, "now" | "schedule"> = {},
): Promise<StartHistoryResult> {
  const now = deps.now?.() ?? new Date();
  const account = await loadAccount(service, socialAccountId);
  if (!account) return { started: false, reason: "not_found" };
  if (!account.is_active) return { started: false, reason: "inactive" };
  if (!isHistoryPlatform(account.platform)) return { started: false, reason: "platform" };

  const previous = parseHistoryState(account.history_import);
  if (!canStartHistoryImport(previous, now)) return { started: false, reason: "already" };

  const runId = randomUUID();
  const state = newHistoryState(previous, runId, now);

  const claim = service
    .from("social_accounts")
    .update({ history_import: state as unknown as Json })
    .eq("id", socialAccountId);
  const { data, error } = await (previous
    ? claim.eq("history_import->>run_id", previous.run_id)
    : claim.is("history_import", null)
  ).select("id");
  if (error) throw new Error(`no pude arrancar la importacion del historial: ${error.message}`);
  if ((data ?? []).length === 0) return { started: false, reason: "already" };

  const payload: SocialHistoryPayload = {
    workspaceId: account.workspace_id,
    socialAccountId,
    runId,
    page: state.page,
  };
  await enqueue(service, deps.schedule ?? scheduleJob, payload, now);
  return { started: true, runId };
}

/** Una vuelta: una pagina. */
export async function runSocialHistoryStep(
  service: Db,
  payload: SocialHistoryPayload,
  deps: SocialHistoryDeps = {},
): Promise<void> {
  const now = deps.now?.() ?? new Date();
  const schedule = deps.schedule ?? scheduleJob;

  const account = await loadAccount(service, payload.socialAccountId);
  if (!account) return;
  const state = parseHistoryState(account.history_import);
  // Una vuelta vieja, repetida o de otra corrida: no escribe nada.
  if (!state || state.status !== "running" || state.run_id !== payload.runId || state.page !== payload.page) return;

  if (!account.is_active) {
    await writeState(service, account.id, payload.runId, {
      ...state,
      status: "partial",
      updated_at: now.toISOString(),
      finished_at: now.toISOString(),
      last_error: "La cuenta se desactivó antes de terminar.",
    });
    return;
  }

  const access: ZernioAccountAccess = await (deps.access ?? zernioAccountAccess)(service, account);
  if (!access.ok) {
    const step = afterHistoryFailure(state, { reason: access.warning, attempt: 99, retryable: false }, now);
    await writeState(service, account.id, payload.runId, step.state);
    return;
  }

  const { data: workspace } = await service
    .from("workspaces")
    .select("timezone")
    .eq("id", account.workspace_id)
    .maybeSingle();
  const date = syncDate(now, workspace?.timezone ?? null);

  let read: Awaited<ReturnType<typeof readZernioMetrics>>;
  try {
    read = await (deps.read ?? readZernioMetrics)({
      apiKey: access.apiKey,
      accountId: access.accountId,
      platform: account.platform,
      fromDate: HISTORY_FROM_DATE,
      toDate: date,
      startPage: payload.page,
      maxPages: 1,
      includeProfile: false,
    });
  } catch (err) {
    // El SDK de Zernio lanza en vez de devolver `{ error }` en algunos casos.
    read = {
      posts: [],
      accountDaily: [],
      warnings: [err instanceof Error ? `Zernio: ${err.message}` : "Zernio no respondio"],
      progress: { lastPage: 0, totalPages: null, failed: true, noAnalytics: false },
    };
  }

  if (read.progress.noAnalytics || read.progress.failed) {
    const attempt = (payload.attempt ?? 0) + 1;
    const step = afterHistoryFailure(
      state,
      {
        reason: read.warnings[0] ?? "Zernio no devolvio las publicaciones",
        attempt,
        // Sin analitica en el plan no se arregla esperando.
        retryable: !read.progress.noAnalytics,
      },
      now,
    );
    if (!(await writeState(service, account.id, payload.runId, step.state))) return;
    if (step.kind === "retry") {
      const next: SocialHistoryPayload = { ...payload, attempt };
      await enqueue(service, schedule, next, new Date(now.getTime() + step.delayMs));
    }
    return;
  }

  // Todo lo de la pagina, sin las reglas de antiguedad de la sincronizacion de cada noche.
  const persisted = await (deps.persist ?? persistPosts)(service, {
    workspaceId: account.workspace_id,
    socialAccountId: account.id,
    platform: account.platform,
    posts: read.posts,
    date,
    now,
  });
  if (persisted.warnings.length > 0) {
    console.warn(`[historial] ${account.platform}: ${persisted.warnings.length} publicaciones sin guardar`);
  }

  const nextState = afterHistoryPage(
    state,
    { page: payload.page, totalPages: read.progress.totalPages, posts: read.posts.length },
    now,
  );
  if (!(await writeState(service, account.id, payload.runId, nextState))) return;

  // Sin captions ni textos: el log no lleva el contenido.
  console.log(
    `[historial] ${account.platform}: pagina ${payload.page}, ${read.posts.length} publicaciones, ${persisted.created} nuevas`,
  );

  if (nextState.status === "running") {
    const next: SocialHistoryPayload = { ...payload, page: nextState.page, attempt: 0 };
    await enqueue(service, schedule, next, new Date(now.getTime() + NEXT_PAGE_DELAY_MS));
    return;
  }

  // Termino: los comentarios que entraron huerfanos pueden colgar de lo importado. Nunca lanza.
  await (deps.adoptComments ?? adoptOrphanComments)(service, account.workspace_id, account.platform as SocialPlatform);
}

async function handleSocialHistoryImport({ supabase, job }: JobContext): Promise<void> {
  const payload = (job.payload ?? {}) as Partial<SocialHistoryPayload>;
  if (!payload.socialAccountId || !payload.runId || typeof payload.page !== "number" || !payload.workspaceId) {
    throw new Error(`job ${job.id} del historial social sin cuenta, corrida o pagina`);
  }
  await runSocialHistoryStep(supabase, payload as SocialHistoryPayload);
}

export function registerSocialHistoryHandlers(): void {
  registerJobHandler(SOCIAL_HISTORY_IMPORT_JOB, handleSocialHistoryImport);
}
