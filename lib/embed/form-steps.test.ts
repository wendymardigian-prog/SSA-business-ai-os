import { describe, expect, it, vi } from "vitest";
import { FORM_STEP_TOP_MARGIN, containerMinHeight, formFrameHeight, isFormUrl, scrollFrameIntoView } from "./embed-source";
import { EMBED_INTERNAL_EVENTS } from "./events";
import { embedHeight } from "@/components/scheduling/booker/use-embed-bridge";

describe("form:step: la página sube hasta el recuadro solo si hace falta", () => {
  it("es un evento interno del protocolo", () => {
    expect(EMBED_INTERNAL_EVENTS).toContain("form:step");
  });

  it("si la parte de arriba del recuadro quedó fuera de la pantalla, sube hasta ahí con margen", () => {
    const scrollBy = vi.fn();
    expect(scrollFrameIntoView({ getBoundingClientRect: () => ({ top: -300 }) }, { scrollBy })).toBe(true);
    expect(scrollBy).toHaveBeenCalledWith({ top: -300 - FORM_STEP_TOP_MARGIN, behavior: "smooth" });
  });

  it("si se ve, no mueve nada", () => {
    const scrollBy = vi.fn();
    expect(scrollFrameIntoView({ getBoundingClientRect: () => ({ top: 40 }) }, { scrollBy })).toBe(false);
    expect(scrollFrameIntoView({ getBoundingClientRect: () => ({ top: 0 }) }, { scrollBy })).toBe(false);
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("sin las funciones del navegador o si algo lanza, no hace nada y no rompe", () => {
    expect(scrollFrameIntoView({}, { scrollBy: vi.fn() })).toBe(false);
    expect(scrollFrameIntoView({ getBoundingClientRect: () => ({ top: -10 }) }, {})).toBe(false);
    expect(
      scrollFrameIntoView(
        {
          getBoundingClientRect: () => {
            throw new Error("x");
          },
        },
        { scrollBy: vi.fn() },
      ),
    ).toBe(false);
  });
});

describe("el alto del recuadro de un formulario", () => {
  it("llena al menos el mínimo del contenedor y crece si la pregunta no entra", () => {
    expect(formFrameHeight(260, 640)).toBe(640);
    expect(formFrameHeight(812.2, 640)).toBe(813);
    expect(formFrameHeight(260, 0)).toBe(260);
  });

  it("lee el mínimo del contenedor; sin poder saberlo, 0", () => {
    const container = { style: {} } as never;
    expect(containerMinHeight(container, { getComputedStyle: () => ({ minHeight: "640px" }) })).toBe(640);
    expect(containerMinHeight({ style: { minHeight: "500px" } } as never, {})).toBe(500);
    expect(containerMinHeight(container, { getComputedStyle: () => ({ minHeight: "auto" }) })).toBe(0);
    expect(
      containerMinHeight(container, {
        getComputedStyle: () => {
          throw new Error("x");
        },
      }),
    ).toBe(0);
  });
});

describe("qué recuadro es un formulario", () => {
  it("un /f/<slug> sí; la Agenda no", () => {
    expect(isFormUrl("https://app.test/f/llamada-plan-90-dias?embed=1")).toBe(true);
    expect(isFormUrl("https://app.test/f/llamada-plan-90-dias")).toBe(true);
    expect(isFormUrl("https://app.test/calendario/ana/llamada")).toBe(false);
  });
});

describe("el alto que se avisa", () => {
  const doc = { documentElement: { scrollHeight: 978 }, body: { scrollHeight: 412 } };
  it("un formulario avisa hasta dónde termina su contenido marcado, aunque el marco ocupe toda la pantalla", () => {
    const framed = { ...doc, body: { scrollHeight: 978 }, querySelector: () => ({ getBoundingClientRect: () => ({ bottom: 411.4 }) }), defaultView: { scrollY: 0 } };
    expect(embedHeight(framed, true)).toBe(412);
  });
  it("sin bloque marcado, el contenido de body", () => {
    expect(embedHeight({ ...doc, querySelector: () => null }, true)).toBe(412);
  });
  it("la Agenda sigue midiendo como siempre", () => {
    expect(embedHeight(doc, false)).toBe(978);
    expect(embedHeight({ documentElement: { scrollHeight: 600 }, body: null }, true)).toBe(600);
  });
});
