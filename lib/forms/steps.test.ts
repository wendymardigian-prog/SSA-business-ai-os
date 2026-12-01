import { describe, expect, it } from "vitest";
import type { FormField } from "./fields";
import { clampStep, firstStepWithError, progressPercent, shouldAutoAdvance, stepError, stepKeys, stepLabel } from "./steps";
import { DEFAULT_WELCOME, isWelcomeImagePath, parsePresentation, showsWelcome, welcomeImagePath, welcomeLabelOf } from "./presentation";

const f = (key: string, type: FormField["type"], extra: Partial<FormField> = {}): FormField => ({ id: key, key, type, label: key, required: false, ...extra });

const fields: FormField[] = [
  f("name", "short_text", { required: true }),
  f("utm", "hidden", { hidden: { source: "url_param", param: "utm_source" } }),
  f("email", "email", { required: true }),
  f("plan", "single_select", { options: ["A", "B"] }),
  f("extra", "long_text"),
];

describe("stepKeys", () => {
  it("deja afuera los ocultos, lo que no se ve y lo oculto por el prellenado", () => {
    const visible = new Set(["name", "utm", "email", "plan"]);
    expect(stepKeys(fields, visible)).toEqual(["name", "email", "plan"]);
    expect(stepKeys(fields, visible, new Set(["email"]))).toEqual(["name", "plan"]);
  });
});

describe("clampStep y el avance", () => {
  it("nunca se sale de la lista", () => {
    expect(clampStep(5, 3)).toBe(2);
    expect(clampStep(-1, 3)).toBe(0);
    expect(clampStep(Number.NaN, 3)).toBe(0);
    expect(clampStep(2, 0)).toBe(0);
  });
  it("cuenta lo ya respondido", () => {
    expect(progressPercent(0, 4)).toBe(0);
    expect(progressPercent(2, 4)).toBe(50);
    expect(progressPercent(0, 0)).toBe(0);
    expect(stepLabel(1, 4)).toBe("Pregunta 2 de 4");
  });
});

describe("shouldAutoAdvance", () => {
  it("solo una opción, estrellas y NPS, y solo al elegir algo nuevo", () => {
    expect(shouldAutoAdvance({ type: "single_select" }, undefined, "A")).toBe(true);
    expect(shouldAutoAdvance({ type: "rating" }, 3, 3)).toBe(false);
    expect(shouldAutoAdvance({ type: "nps" }, 3, "")).toBe(false);
    expect(shouldAutoAdvance({ type: "multi_select" }, [], ["A"])).toBe(false);
    expect(shouldAutoAdvance({ type: "short_text" }, "", "hola")).toBe(false);
  });
});

describe("stepError", () => {
  it("usa la misma regla que el envío, solo para la pregunta del paso", () => {
    expect(stepError(fields, {}, "name")).toBeTruthy();
    expect(stepError(fields, { name: "Ana" }, "name")).toBeNull();
    expect(stepError(fields, { email: "no-es-un-email" }, "email")).toBeTruthy();
    expect(stepError(fields, {}, "extra")).toBeNull();
    expect(stepError(fields, { name: "Ana" }, "name", { fileProblem: "Muy grande" })).toBe("Muy grande");
  });
  it("encuentra el primer paso con error", () => {
    expect(firstStepWithError(["name", "email"], { email: "x" })).toBe(1);
    expect(firstStepWithError(["name"], {})).toBe(-1);
  });
});

describe("presentación", () => {
  const ws = "11111111-1111-4111-8111-111111111111";
  const form = "22222222-2222-4222-8222-222222222222";
  const other = "33333333-3333-4333-8333-333333333333";

  it("sin nada guardado es la página única de siempre, con el inicio prendido", () => {
    expect(parsePresentation({})).toEqual({ layout: "list", welcome: DEFAULT_WELCOME });
    expect(parsePresentation(null).layout).toBe("list");
    expect(showsWelcome(parsePresentation({}))).toBe(false);
  });

  it("lee los pasos y el inicio; descarta una ruta de imagen rara", () => {
    const p = parsePresentation({ layout: "steps", welcome: { enabled: false, buttonLabel: "Arrancar", imagePath: "../../etc" } });
    expect(p).toEqual({ layout: "steps", welcome: { enabled: false, buttonLabel: "Arrancar", imagePath: null } });
    expect(showsWelcome(p)).toBe(false);
    expect(showsWelcome(parsePresentation({ layout: "steps" }))).toBe(true);
  });

  it("la imagen tiene que ser de ese negocio y ese formulario", () => {
    const path = welcomeImagePath(ws, form, other);
    expect(isWelcomeImagePath(path, ws, form)).toBe(true);
    expect(isWelcomeImagePath(path, ws, other)).toBe(false);
    expect(isWelcomeImagePath(`${path}.png`, ws, form)).toBe(false);
    expect(parsePresentation({ welcome: { imagePath: path } }).welcome.imagePath).toBe(path);
  });

  it("el botón dice «Empezar» si no se escribió otro", () => {
    expect(welcomeLabelOf({ buttonLabel: " " })).toBe("Empezar");
    expect(welcomeLabelOf({ buttonLabel: "Vamos" })).toBe("Vamos");
  });
});
