/**
 * Las reglas de la importacion del historial de publicaciones (00551). Puras.
 *
 * Una cuenta de Instagram o TikTok importa UNA vez todo lo que Zernio tiene
 * guardado, de a una pagina por vuelta de la cola. El avance vive en
 * `social_accounts.history_import`; cada corrida tiene su `run_id` y cada
 * vuelta su `page`, asi una vuelta vieja o repetida por la cola no escribe.
 *
 * La lectura la hace `./history-import.ts`; aca solo se decide.
 */

/** Las redes que se importan: las que lee Zernio. */
export const HISTORY_PLATFORMS = ["instagram", "tiktok"] as const;

/** Desde que fecha se pide: antes de esto no hay nada que Zernio pueda tener. */
export const HISTORY_FROM_DATE = "2010-01-01";

/** Paginas de 50: hasta 1.000 publicaciones por cuenta. */
export const HISTORY_MAX_PAGES = 20;

/** Esperas ante un fallo de Zernio, en minutos. Despues de la ultima queda `partial`. */
export const HISTORY_RETRY_MINUTES = [1, 5, 15] as const;

/** Una corrida que no avanza en este tiempo se puede volver a arrancar (se colgo). */
export const HISTORY_STALE_MS = 30 * 60 * 1000;

export type HistoryStatus = "running" | "done" | "partial";

export interface HistoryImportState {
  status: HistoryStatus;
  run_id: string;
  /** La pagina que toca leer (o la ultima leida, si termino). */
  page: number;
  /** Publicaciones leidas en total. */
  posts: number;
  started_at: string;
  updated_at: string;
  finished_at: string | null;
  last_error: string | null;
}

export function isHistoryPlatform(platform: string): boolean {
  return (HISTORY_PLATFORMS as readonly string[]).includes(platform);
}

/** Lo guardado en la columna, o null si no hay nada que entender. */
export function parseHistoryState(raw: unknown): HistoryImportState | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r.status !== "running" && r.status !== "done" && r.status !== "partial") return null;
  if (typeof r.run_id !== "string" || !r.run_id) return null;
  const page = typeof r.page === "number" && Number.isFinite(r.page) ? Math.max(1, Math.floor(r.page)) : 1;
  const posts = typeof r.posts === "number" && Number.isFinite(r.posts) ? Math.max(0, Math.floor(r.posts)) : 0;
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  return {
    status: r.status,
    run_id: r.run_id,
    page,
    posts,
    started_at: str(r.started_at) ?? new Date(0).toISOString(),
    updated_at: str(r.updated_at) ?? str(r.started_at) ?? new Date(0).toISOString(),
    finished_at: str(r.finished_at),
    last_error: str(r.last_error),
  };
}

/**
 * Si se puede arrancar una corrida. Nunca importada, o una que quedo a medias
 * (se retoma desde su pagina), o una que se colgo. Una terminada no se repite.
 */
export function canStartHistoryImport(state: HistoryImportState | null, now: Date): boolean {
  if (!state) return true;
  if (state.status === "partial") return true;
  if (state.status === "done") return false;
  return now.getTime() - new Date(state.updated_at).getTime() >= HISTORY_STALE_MS;
}

/** El estado de una corrida nueva. Retoma desde la pagina de una que quedo a medias. */
export function newHistoryState(previous: HistoryImportState | null, runId: string, now: Date): HistoryImportState {
  const resume = previous && previous.status !== "done";
  return {
    status: "running",
    run_id: runId,
    page: resume ? previous.page : 1,
    posts: resume ? previous.posts : 0,
    started_at: now.toISOString(),
    updated_at: now.toISOString(),
    finished_at: null,
    last_error: null,
  };
}

/**
 * Despues de leer una pagina: la que sigue, o terminado.
 *
 * Termina si Zernio dice que no hay mas, si no dijo cuantas hay, si la pagina
 * vino vacia o si se llego al tope.
 */
export function afterHistoryPage(
  state: HistoryImportState,
  read: { page: number; totalPages: number | null; posts: number },
  now: Date,
): HistoryImportState {
  const posts = state.posts + read.posts;
  const finished =
    read.posts === 0 ||
    read.totalPages === null ||
    read.page >= read.totalPages ||
    read.page >= HISTORY_MAX_PAGES;
  return {
    ...state,
    page: finished ? read.page : read.page + 1,
    posts,
    status: finished ? "done" : "running",
    updated_at: now.toISOString(),
    finished_at: finished ? now.toISOString() : null,
    last_error: null,
  };
}

export type HistoryFailureStep =
  | { kind: "retry"; delayMs: number; state: HistoryImportState }
  | { kind: "partial"; state: HistoryImportState };

/**
 * Ante un fallo de Zernio: esperar y volver a pedir la MISMA pagina, o, pasados
 * los reintentos (o si el fallo no se arregla esperando), dejarla a medias con
 * el motivo. `attempt` es cuantas veces ya fallo esta pagina (1 = la primera).
 */
export function afterHistoryFailure(
  state: HistoryImportState,
  failure: { reason: string; attempt: number; retryable: boolean },
  now: Date,
): HistoryFailureStep {
  const delay = HISTORY_RETRY_MINUTES[failure.attempt - 1];
  if (failure.retryable && delay !== undefined) {
    return {
      kind: "retry",
      delayMs: delay * 60_000,
      state: { ...state, updated_at: now.toISOString(), last_error: failure.reason },
    };
  }
  return {
    kind: "partial",
    state: {
      ...state,
      status: "partial",
      updated_at: now.toISOString(),
      finished_at: now.toISOString(),
      last_error: failure.reason,
    },
  };
}
