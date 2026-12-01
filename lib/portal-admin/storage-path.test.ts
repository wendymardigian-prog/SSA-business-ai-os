// @plantilla-quitar(servicios)
import { describe, expect, it } from "vitest";
import { safeStoragePath } from "./storage-path";

describe("safeStoragePath (rutas de Storage que pide el portal)", () => {
  it("acepta las rutas que arma la base", () => {
    expect(safeStoragePath("0f2c1d3e-1111-4222-8333-444455556666/1a2b3c4d-1111-4222-8333-444455556666/brief1/9e8d7c6b-1111-4222-8333-444455556666.docx")).toBe(true);
    expect(safeStoragePath("ws/prod/item/resource-1700000000000-guia_final.pdf")).toBe(true);
    expect(safeStoragePath("ws/prod/item/Guía final v2.pdf")).toBe(true); // un nombre viejo con espacios y tildes sigue andando
  });
  it("rechaza todo lo que puede salir de su carpeta", () => {
    for (const p of [
      "ws/proj/../../../student-revenue/ws2/c2/f.pdf",
      "ws/proj/%2e%2e/%2e%2e/student-revenue/f.pdf",
      "ws/proj/%2E%2E/f.pdf",
      "ws/proj/./f.pdf",
      "ws\\proj\\f.pdf",
      "/ws/proj/f.pdf",
      "ws//proj/f.pdf",
      "ws/proj/f.pdf/",
      "ws/proj/f.pdf?x=1",
      "ws/proj/f\u0000.pdf",
      "ws/proj/f.pdf#x",
      "",
      "a".repeat(501),
    ]) expect(safeStoragePath(p), p).toBe(false);
  });
  it("rechaza lo que no es texto", () => {
    expect(safeStoragePath(null)).toBe(false);
    expect(safeStoragePath(undefined)).toBe(false);
    expect(safeStoragePath(12)).toBe(false);
  });
});
