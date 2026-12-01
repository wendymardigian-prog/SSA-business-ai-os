import { describe, expect, it } from "vitest";
import { formAnswerLines } from "./booking-answers";

describe("formAnswerLines", () => {
  const answers = {
    zz_extra: { label: "Ya no está", type: "short_text", value: "algo" },
    fecha: { label: "¿Cuándo empezás?", type: "date", value: "2026-12-15" },
    origen: { label: "Origen", type: "hidden", value: "ads" },
    vacia: { label: "Vacía", type: "short_text", value: "" },
    opciones: { label: "Intereses", type: "multi_select", value: ["Ventas", "Marketing"] },
    acepto: { label: "Acepto", type: "consent", value: true },
  };

  it("en el orden del formulario, sin ocultos ni vacíos, y lo que ya no está al final", () => {
    const lines = formAnswerLines(answers, ["opciones", "fecha", "origen", "vacia", "acepto"]);
    expect(lines.map((l) => l.key)).toEqual(["opciones", "fecha", "acepto", "zz_extra"]);
    expect(lines[0].value).toBe("Ventas, Marketing");
    expect(lines[1].value).toBe("15 de diciembre de 2026");
    expect(lines[2].value).toBe("Sí");
  });

  it("sin respuestas, nada", () => {
    expect(formAnswerLines(null, [])).toEqual([]);
  });
});
