import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { EventDescription } from "./event-description";

const html = (text: string) => renderToStaticMarkup(<EventDescription text={text} />);

describe("EventDescription: la descripción del evento con formato", () => {
  it("dibuja negrita, cursiva, listas y links", () => {
    const out = html("Una **llamada** de *diagnóstico*.\n\n- Paso uno\n- Paso dos\n\n[Más info](https://ejemplo.com)");
    expect(out).toContain("<strong");
    expect(out).toContain("<em>diagnóstico</em>");
    expect(out).toContain("<ul");
    expect(out).toContain("<li>Paso dos</li>");
    expect(out).toContain('href="https://ejemplo.com"');
    expect(out).toContain('rel="noopener noreferrer"');
  });

  it("un texto sin formato se ve igual que antes, con sus saltos de línea", () => {
    const out = html("Primera línea\nSegunda línea");
    expect(out).toContain("whitespace-pre-line");
    expect(out).toContain("Primera línea\nSegunda línea");
  });

  it("HTML y links peligrosos quedan como texto", () => {
    const out = html('<script>alert(1)</script> [clic](javascript:alert(1))');
    expect(out).not.toContain("<script>");
    expect(out).toContain("&lt;script&gt;");
    expect(out).not.toContain("href=\"javascript");
  });

  it("vacía no dibuja nada", () => {
    expect(html("   \n  ")).toBe("");
  });
});
