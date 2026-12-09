// @plantilla-quitar(servicios)
import { describe, expect, it } from "vitest";
import { helpMarkdown, helpSyncMessage, parseHelpPayload, planHelpSync, type HelpArticle, type HelpDocRow } from "./help-sync";

const A = (id: string, text = `Texto de ${id}`): HelpArticle => ({ id, title: `Título ${id}`, area: "Empezá acá", description: "Desc", text });
const row = (id: string, a: HelpArticle | null, extra: Partial<HelpDocRow> = {}): HelpDocRow => ({
  id: `kb-${id}`,
  source_filename: `ayuda/${id}`,
  title: a?.title ?? "viejo",
  content_md: a ? helpMarkdown(a) : "viejo",
  status: "ready",
  ...extra,
});

describe("parseHelpPayload", () => {
  it("lee la lista del portal", () => {
    const r = parseHelpPayload({ version: 1, articles: [{ id: "entrar", title: "Entrar", area: "Empezá acá", description: "D", text: "T", url: "/ayuda/entrar", hash: "x" }] });
    expect(r).toEqual([{ id: "entrar", title: "Entrar", area: "Empezá acá", description: "D", text: "T" }]);
  });

  it("descarta la lista entera si algo viene mal (nunca a medias)", () => {
    expect(parseHelpPayload({ version: 2, articles: [A("a")] })).toBeNull();
    expect(parseHelpPayload({ version: 1, articles: [] })).toBeNull();
    expect(parseHelpPayload({ version: 1, articles: [A("a"), A("a")] })).toBeNull();
    expect(parseHelpPayload({ version: 1, articles: [A("../x")] })).toBeNull();
    expect(parseHelpPayload({ version: 1, articles: [{ ...A("a"), text: "" }] })).toBeNull();
    expect(parseHelpPayload("<html>")).toBeNull();
  });
});

describe("planHelpSync", () => {
  it("crea lo nuevo, reindexa lo que cambió o falló, deja lo igual y borra lo que ya no está", () => {
    const same = A("same");
    const changed = A("changed", "texto nuevo");
    const broken = A("broken");
    const existing = [row("same", same), row("changed", A("changed")), row("broken", broken, { status: "error" }), row("gone", A("gone"))];
    const plan = planHelpSync(existing, [same, changed, broken, A("new")]);
    expect(plan.add.map((a) => a.id)).toEqual(["new"]);
    expect(plan.update.map((u) => [u.article.id, u.documentId])).toEqual([["changed", "kb-changed"], ["broken", "kb-broken"]]);
    expect(plan.unchanged).toBe(1);
    expect(plan.remove).toEqual(["kb-gone"]);
  });

  it("un duplicado del mismo artículo se borra", () => {
    const a = A("a");
    const plan = planHelpSync([row("a", a), { ...row("a", a), id: "kb-dup" }], [a]);
    expect(plan.unchanged).toBe(1);
    expect(plan.remove).toEqual(["kb-dup"]);
  });
});

describe("helpMarkdown y mensajes", () => {
  it("el título y el área van arriba del texto", () => {
    expect(helpMarkdown(A("entrar"))).toBe("# Título entrar\n\nAyuda del portal · Empezá acá — Desc\n\nTexto de entrar");
  });

  it("el mensaje del botón", () => {
    expect(helpSyncMessage({ status: "ok", added: 2, updated: 1, unchanged: 39, removed: 0, failed: 0 })).toEqual({ ok: true, message: "3 artículos actualizados." });
    expect(helpSyncMessage({ status: "ok", added: 0, updated: 0, unchanged: 42, removed: 1, failed: 0 }).message).toBe("Todo estaba al día · 1 quitado.");
    expect(helpSyncMessage({ status: "no_host" }).ok).toBe(false);
  });
});
