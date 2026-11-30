import { describe, it, expect } from "vitest";
import { isLeaveUrl, leaveTo, leavingTexts } from "./leave-page";

function env(inIframe: boolean, topThrows = false) {
  const calls: string[] = [];
  return {
    calls,
    env: {
      inIframe,
      emitNavigate: (url: string) => calls.push(`emit:${url}`),
      assignTop: (url: string) => {
        if (topThrows) throw new Error("SecurityError");
        calls.push(`top:${url}`);
      },
      assignSelf: (url: string) => calls.push(`self:${url}`),
    },
  };
}

describe("leaveTo", () => {
  it("fuera de un iframe navega en la misma pestaña", () => {
    const e = env(false);
    expect(leaveTo("https://x.com/a", e.env)).toBe("self");
    expect(e.calls).toEqual(["self:https://x.com/a"]);
  });

  it("dentro de un iframe cambia la página entera: avisa al embed y prueba window.top", () => {
    const e = env(true);
    expect(leaveTo("https://x.com/a", e.env)).toBe("top");
    expect(e.calls).toEqual(["emit:https://x.com/a", "top:https://x.com/a"]);
  });

  it("si window.top no se deja (otro dominio), no rompe: queda el embed o «Ir ahora»", () => {
    const e = env(true, true);
    expect(() => leaveTo("https://x.com/a", e.env)).not.toThrow();
    expect(e.calls).toEqual(["emit:https://x.com/a"]);
  });

  it("nunca navega a algo que no es http(s)", () => {
    const e = env(false);
    expect(leaveTo("javascript:alert(1)", e.env)).toBe("invalid");
    expect(e.calls).toEqual([]);
    expect(isLeaveUrl("ftp://x")).toBe(false);
  });

  it("textos de la pantalla", () => {
    expect(leavingTexts({ target: "event", eventName: "Llamada A" }).title).toBe("Te estamos llevando a elegir día y hora…");
    expect(leavingTexts({ target: "url" }).title).toBe("Te estamos llevando…");
  });
});
