import { describe, expect, it } from "vitest";
import {
  HISTORY_MAX_PAGES,
  HISTORY_STALE_MS,
  afterHistoryFailure,
  afterHistoryPage,
  canStartHistoryImport,
  isHistoryPlatform,
  newHistoryState,
  parseHistoryState,
  type HistoryImportState,
} from "./history-state";

const now = new Date("2026-12-06T12:00:00Z");

function state(over: Partial<HistoryImportState> = {}): HistoryImportState {
  return { ...newHistoryState(null, "run-1", now), ...over };
}

describe("la importacion del historial (00551)", () => {
  it("solo Instagram y TikTok", () => {
    expect(isHistoryPlatform("instagram")).toBe(true);
    expect(isHistoryPlatform("tiktok")).toBe(true);
    expect(isHistoryPlatform("youtube")).toBe(false);
  });

  it("lee lo guardado y descarta lo que no entiende", () => {
    expect(parseHistoryState(null)).toBeNull();
    expect(parseHistoryState({ status: "otra", run_id: "x" })).toBeNull();
    expect(parseHistoryState({ status: "done", run_id: "x", page: 4, posts: 180 })?.page).toBe(4);
  });

  it("arranca si nunca se importo o quedo a medias; una terminada no se repite", () => {
    expect(canStartHistoryImport(null, now)).toBe(true);
    expect(canStartHistoryImport(state({ status: "partial" }), now)).toBe(true);
    expect(canStartHistoryImport(state({ status: "done" }), now)).toBe(false);
  });

  it("una corriendo no se pisa, salvo que se haya colgado", () => {
    expect(canStartHistoryImport(state(), now)).toBe(false);
    const old = new Date(now.getTime() - HISTORY_STALE_MS).toISOString();
    expect(canStartHistoryImport(state({ updated_at: old }), now)).toBe(true);
  });

  it("una que quedo a medias se retoma desde su pagina", () => {
    const next = newHistoryState(state({ status: "partial", page: 5, posts: 200 }), "run-2", now);
    expect(next).toMatchObject({ status: "running", run_id: "run-2", page: 5, posts: 200, last_error: null });
  });

  it("sigue con la pagina siguiente mientras haya", () => {
    const next = afterHistoryPage(state({ page: 2, posts: 50 }), { page: 2, totalPages: 6, posts: 50 }, now);
    expect(next).toMatchObject({ status: "running", page: 3, posts: 100, finished_at: null });
  });

  it("termina en la ultima pagina, con una vacia, sin total o en el tope", () => {
    expect(afterHistoryPage(state(), { page: 6, totalPages: 6, posts: 10 }, now).status).toBe("done");
    expect(afterHistoryPage(state(), { page: 2, totalPages: 6, posts: 0 }, now).status).toBe("done");
    expect(afterHistoryPage(state(), { page: 1, totalPages: null, posts: 50 }, now).status).toBe("done");
    expect(afterHistoryPage(state(), { page: HISTORY_MAX_PAGES, totalPages: 99, posts: 50 }, now).status).toBe("done");
  });

  it("ante un fallo espera 1, 5 y 15 minutos y despues queda a medias con el motivo", () => {
    const s = state({ page: 3 });
    const delays = [1, 2, 3].map((attempt) => {
      const step = afterHistoryFailure(s, { reason: "Zernio: limite", attempt, retryable: true }, now);
      return step.kind === "retry" ? step.delayMs / 60_000 : null;
    });
    expect(delays).toEqual([1, 5, 15]);

    const last = afterHistoryFailure(s, { reason: "Zernio: limite", attempt: 4, retryable: true }, now);
    expect(last.kind).toBe("partial");
    expect(last.state).toMatchObject({ status: "partial", page: 3, last_error: "Zernio: limite" });
  });

  it("un fallo que no se arregla esperando queda a medias enseguida", () => {
    const step = afterHistoryFailure(state(), { reason: "sin analitica", attempt: 1, retryable: false }, now);
    expect(step.kind).toBe("partial");
  });
});
