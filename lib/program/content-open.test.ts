// @plantilla-quitar(servicios)
import { describe, expect, it } from "vitest";
import { openStorageKey, readOpenModules, setAllOpen, toggleOpen, writeOpenModules } from "./content-open";

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe("módulos abiertos", () => {
  it("guarda y lee solo los que siguen existiendo", () => {
    const s = memory();
    writeOpenModules("p", new Set(["a", "b"]), s);
    expect(s.m.get(openStorageKey("p"))).toBe('["a","b"]');
    expect([...readOpenModules("p", ["a", "c"], s)]).toEqual(["a"]);
  });
  it("un navegador que no deja guardar arranca todo cerrado", () => {
    const broken = { getItem: () => { throw new Error("bloqueado"); }, setItem: () => { throw new Error("bloqueado"); } };
    expect(readOpenModules("p", ["a"], broken).size).toBe(0);
    expect(() => writeOpenModules("p", new Set(["a"]), broken)).not.toThrow();
    expect(readOpenModules("p", ["a"], null).size).toBe(0);
  });
  it("lo guardado roto no rompe", () => {
    const s = memory();
    s.setItem(openStorageKey("p"), "{no json");
    expect(readOpenModules("p", ["a"], s).size).toBe(0);
    s.setItem(openStorageKey("p"), '{"a":1}');
    expect(readOpenModules("p", ["a"], s).size).toBe(0);
  });
  it("abre, cierra y abre todos", () => {
    expect([...toggleOpen(new Set(["a"]), "b")]).toEqual(["a", "b"]);
    expect([...toggleOpen(new Set(["a"]), "a")]).toEqual([]);
    expect([...setAllOpen(["a", "b"], true)]).toEqual(["a", "b"]);
    expect(setAllOpen(["a"], false).size).toBe(0);
  });
});
