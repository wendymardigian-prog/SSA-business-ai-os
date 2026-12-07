/**
 * La importacion del historial de publicaciones (00551), con la base y Zernio simulados.
 */

import { describe, expect, it, vi } from "vitest";
import { runSocialHistoryStep, startSocialHistoryImport, type SocialHistoryPayload } from "./history-import";
import { parseHistoryState } from "./history-state";

type Row = Record<string, unknown>;

/** Una base minima: social_accounts y workspaces, con los filtros que usa el modulo. */
function fakeDb(account: Row) {
  const tables: Record<string, Row[]> = {
    social_accounts: [account],
    workspaces: [{ id: account.workspace_id, timezone: "America/Argentina/Buenos_Aires" }],
  };

  function matches(row: Row, filters: Array<[string, string, unknown]>) {
    return filters.every(([kind, col, value]) => {
      const current =
        col === "history_import->>run_id"
          ? ((row.history_import as Row | null)?.run_id ?? null)
          : row[col];
      return kind === "is" ? current === value : current === value;
    });
  }

  return {
    from(table: string) {
      const filters: Array<[string, string, unknown]> = [];
      let patch: Row | null = null;
      const builder = {
        select() {
          if (patch) {
            const hit = tables[table].filter((r) => matches(r, filters));
            for (const r of hit) Object.assign(r, structuredClone(patch));
            return Promise.resolve({ data: hit.map((r) => ({ id: r.id })), error: null });
          }
          return builder;
        },
        update(values: Row) {
          patch = values;
          return builder;
        },
        eq(col: string, value: unknown) {
          filters.push(["eq", col, value]);
          return builder;
        },
        is(col: string, value: unknown) {
          filters.push(["is", col, value]);
          return builder;
        },
        maybeSingle() {
          const row = tables[table].find((r) => matches(r, filters)) ?? null;
          return Promise.resolve({ data: row ? structuredClone(row) : null, error: null });
        },
      };
      return builder;
    },
    account: () => tables.social_accounts[0],
  };
}

const ACCOUNT = {
  id: "acc-1",
  workspace_id: "ws-1",
  platform: "instagram",
  external_id: "z-acc",
  channel_id: null,
  is_active: true,
  history_import: null,
};

const now = () => new Date("2026-12-06T12:00:00Z");
const access = vi.fn(async () => ({ ok: true as const, apiKey: "k", accountId: "z-acc" }));

function post(id: string) {
  return {
    platform: "instagram",
    externalPostId: id,
    publisherRef: null,
    url: null,
    caption: null,
    mediaType: "image",
    thumbnailUrl: null,
    publishedAt: "2025-03-01T10:00:00Z",
    metrics: { views: 1 } as never,
  };
}

function readPage(page: number, totalPages: number, count: number) {
  return {
    posts: Array.from({ length: count }, (_, i) => post(`p${page}-${i}`)),
    accountDaily: [],
    warnings: [],
    progress: { lastPage: page, totalPages, failed: false, noAnalytics: false },
  };
}

describe("importar el historial de publicaciones (00551)", () => {
  it("arranca una sola vez, y lee todas las paginas guardando todo", async () => {
    const db = fakeDb({ ...ACCOUNT });
    const scheduled: SocialHistoryPayload[] = [];
    const schedule = vi.fn(async (_s: unknown, _t: string, payload: Record<string, unknown>) => {
      scheduled.push(payload as unknown as SocialHistoryPayload);
      return { id: "job" };
    });

    const start = await startSocialHistoryImport(db as never, "acc-1", { now, schedule: schedule as never });
    expect(start.started).toBe(true);
    // Un segundo arranque no hace nada: hay una corriendo.
    expect((await startSocialHistoryImport(db as never, "acc-1", { now, schedule: schedule as never })).started).toBe(false);

    const persist = vi.fn(async (_s: unknown, params: { posts: unknown[] }) => ({
      publications: params.posts.length,
      metricRows: params.posts.length,
      created: params.posts.length,
      warnings: [],
    }));
    const read = vi
      .fn()
      .mockResolvedValueOnce(readPage(1, 2, 50))
      .mockResolvedValueOnce(readPage(2, 2, 12));
    const adoptComments = vi.fn(async () => ({ adopted: 0 }));
    const deps = { now, access, read, persist, schedule, adoptComments } as never;

    await runSocialHistoryStep(db as never, scheduled[0], deps);
    expect(read.mock.calls[0][0]).toMatchObject({ startPage: 1, maxPages: 1, includeProfile: false, fromDate: "2010-01-01" });
    expect(scheduled[1]).toMatchObject({ page: 2 });

    // La misma vuelta repetida por la cola no vuelve a leer ni escribir.
    await runSocialHistoryStep(db as never, scheduled[0], deps);
    expect(read).toHaveBeenCalledTimes(1);

    await runSocialHistoryStep(db as never, scheduled[1], deps);
    const state = parseHistoryState(db.account().history_import);
    expect(state).toMatchObject({ status: "done", posts: 62 });
    expect(persist).toHaveBeenCalledTimes(2);
    expect(adoptComments).toHaveBeenCalledTimes(1);
    expect(scheduled).toHaveLength(2);

    // Terminada, no se vuelve a arrancar.
    expect((await startSocialHistoryImport(db as never, "acc-1", { now, schedule: schedule as never })).started).toBe(false);
  });

  it("un fallo de Zernio reagenda la misma pagina y no lanza; agotados los intentos queda a medias", async () => {
    const db = fakeDb({ ...ACCOUNT });
    const scheduled: Array<{ payload: SocialHistoryPayload; runAt: Date }> = [];
    const schedule = vi.fn(async (_s: unknown, _t: string, payload: Record<string, unknown>, runAt: Date) => {
      scheduled.push({ payload: payload as unknown as SocialHistoryPayload, runAt });
      return { id: "job" };
    });
    await startSocialHistoryImport(db as never, "acc-1", { now, schedule: schedule as never });

    const failing = {
      posts: [],
      accountDaily: [],
      warnings: ["Zernio: limite"],
      progress: { lastPage: 0, totalPages: null, failed: true, noAnalytics: false },
    };
    const read = vi.fn(async () => failing);
    const persist = vi.fn();
    const deps = { now, access, read, persist, schedule } as never;

    for (let i = 0; i < 4; i += 1) await runSocialHistoryStep(db as never, scheduled[i].payload, deps);

    expect(scheduled.slice(1).map((s) => (s.runAt.getTime() - now().getTime()) / 60_000)).toEqual([1, 5, 15]);
    expect(scheduled.slice(1).every((s) => s.payload.page === 1)).toBe(true);
    expect(parseHistoryState(db.account().history_import)).toMatchObject({ status: "partial", last_error: "Zernio: limite" });
    expect(persist).not.toHaveBeenCalled();
  });

  it("una red que no es de Zernio no arranca", async () => {
    const db = fakeDb({ ...ACCOUNT, platform: "youtube" });
    expect(await startSocialHistoryImport(db as never, "acc-1", { now, schedule: vi.fn() as never })).toEqual({
      started: false,
      reason: "platform",
    });
  });
});
