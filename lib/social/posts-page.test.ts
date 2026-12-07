import { describe, expect, it } from "vitest";
import { buildTile, cursorFilter, latestSnapshots, pageOf, parseCursor } from "./posts-page";

const ID = "11111111-2222-3333-4444-555555555555";

describe("la grilla de Social de a una cuenta", () => {
  it("pide una fila de mas para saber si sigue, y el cursor es la ultima de la pagina", () => {
    const rows = [
      { id: "a", published_at: "2026-12-03T10:00:00+00:00" },
      { id: "b", published_at: "2026-12-02T10:00:00+00:00" },
      { id: "c", published_at: "2026-12-01T10:00:00+00:00" },
    ];
    const { rows: page, state } = pageOf(rows, 2);
    expect(page.map((r) => r.id)).toEqual(["a", "b"]);
    expect(state).toEqual({ hasMore: true, nextCursor: { publishedAt: "2026-12-02T10:00:00+00:00", id: "b" } });
  });

  it("sin fila de mas no hay mas", () => {
    expect(pageOf([{ id: "a", published_at: "2026-12-03T10:00:00Z" }], 2).state).toEqual({
      hasMore: false,
      nextCursor: null,
    });
  });

  it("el filtro trae lo mas viejo, o la misma fecha con menor id (no repite ni saltea empates)", () => {
    expect(cursorFilter({ publishedAt: "2026-12-02T10:00:00+00:00", id: ID })).toBe(
      `published_at.lt."2026-12-02T10:00:00+00:00",and(published_at.eq."2026-12-02T10:00:00+00:00",id.lt.${ID})`,
    );
  });

  it("solo acepta un cursor bien formado", () => {
    expect(parseCursor({ publishedAt: "2026-12-02T10:00:00Z", id: ID })).toEqual({ publishedAt: "2026-12-02T10:00:00Z", id: ID });
    expect(parseCursor({ publishedAt: "ayer", id: ID })).toBeNull();
    expect(parseCursor({ publishedAt: "2026-12-02T10:00:00Z", id: "1,id.gt.0" })).toBeNull();
    expect(parseCursor(null)).toBeNull();
  });

  it("la baldosa usa la ultima foto de metricas y no inventa ceros", () => {
    const latest = latestSnapshots([
      { social_post_id: "p1", views: 10, reach: 8, likes: 1, comments: 0, shares: null, saves: null },
      { social_post_id: "p1", views: 100, reach: 80, likes: 8, comments: 0, shares: null, saves: null },
    ]);
    const post = {
      id: "p1",
      platform: "instagram",
      media_type: "image",
      thumbnail_url: null,
      caption: null,
      url: null,
      published_at: "2026-12-01T10:00:00Z",
      origin: "external",
      social_account_id: "acc",
    };
    const tile = buildTile(post, latest.get("p1"));
    expect(tile).toMatchObject({ views: 100, reach: 80, likes: 8, shares: null, engagement: 10 });
    expect(buildTile(post, undefined)).toMatchObject({ views: null, engagement: null });
  });
});
