import { describe, expect, it } from "vitest";
import { captionView } from "./network-caption";

describe("captionView", () => {
  it("sin caption propio usa el base y muestra su comienzo en una línea", () => {
    const view = captionView({ caption: null, baseCaption: "Hola\n\nmundo", writing: false });
    expect(view).toEqual({ mode: "base", basePreview: "Hola mundo" });
  });

  it("corta un base largo con puntos suspensivos", () => {
    const view = captionView({ caption: null, baseCaption: "a ".repeat(100), writing: false });
    expect(view.basePreview?.endsWith("…")).toBe(true);
    expect(view.basePreview!.length).toBeLessThanOrEqual(91);
  });

  it("un base vacío no tiene vista previa", () => {
    expect(captionView({ caption: undefined, baseCaption: "  ", writing: false }).basePreview).toBeNull();
  });

  it("con caption propio, o mientras se escribe uno, es la caja", () => {
    expect(captionView({ caption: "propio", baseCaption: "", writing: false }).mode).toBe("custom");
    expect(captionView({ caption: null, baseCaption: "", writing: true }).mode).toBe("custom");
  });
});
