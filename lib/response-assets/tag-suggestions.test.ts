import { describe, expect, it } from "vitest";
import type { BankAsset } from "./list";
import { appendTag, suggestTags } from "./tag-suggestions";

function asset(id: string, tags: string[]): BankAsset {
  return {
    id,
    kind: "text",
    name: `Recurso ${id}`,
    shortcut: null,
    description: null,
    tags,
    content: "hola",
    url: null,
    linkKind: null,
    caption: null,
    storagePath: null,
    previewPath: null,
    mimeType: null,
    sizeBytes: null,
    durationSeconds: null,
    transcript: null,
    transcriptStatus: "none",
    transcriptError: null,
    agentEnabled: true,
    isActive: true,
    usageCount: 0,
    lastUsedAt: null,
    createdAt: null,
  };
}

describe("suggestTags", () => {
  const assets = [asset("1", ["Precios", "viajes"]), asset("2", ["viajes"]), asset("3", ["precios", "Botswana"])];

  it("sin etiquetas en ningun recurso, no sugiere nada", () => {
    expect(suggestTags([asset("1", [])], "")).toEqual([]);
  });

  it("ordena por uso y junta mayusculas", () => {
    const out = suggestTags(assets, "");
    expect(out.slice(0, 2).map((t) => t.toLowerCase()).sort()).toEqual(["precios", "viajes"]);
    expect(out).toHaveLength(3);
  });

  it("no repite lo que ya esta escrito, sin importar mayusculas", () => {
    expect(suggestTags(assets, "VIAJES, botswana").map((t) => t.toLowerCase())).toEqual(["precios"]);
  });

  it("respeta el tope", () => {
    expect(suggestTags(assets, "", 1)).toHaveLength(1);
  });
});

describe("appendTag", () => {
  it("agrega con coma, o sola si el campo esta vacio", () => {
    expect(appendTag("", "viajes")).toBe("viajes");
    expect(appendTag("precios", "viajes")).toBe("precios, viajes");
    expect(appendTag("precios, ", "viajes")).toBe("precios, viajes");
  });
});
