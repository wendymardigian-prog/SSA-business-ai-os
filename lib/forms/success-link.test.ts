import { describe, it, expect } from "vitest";
import { buildPageUrl, linkTemplateSegments } from "./success-link";
import type { LinkParam } from "./success";

const ctx = {
  formName: "Encuesta landing BH",
  answers: { nombre_completo: "Laura Gómez", email: "laura@inmogomez.es", telefono: "+34600123456", facturacion: "250.000–500.000 €", vacia: "" },
  submissionId: "11111111-1111-1111-1111-111111111111",
  number: 1043,
  attribution: { utm_source: "meta" },
};

const v = (key: string, path: string): LinkParam => ({ key, value: { kind: "var", path } });
const t = (key: string, text: string): LinkParam => ({ key, value: { kind: "text", text } });

describe("buildPageUrl", () => {
  it("codifica cada valor con encodeURIComponent (@ → %40, espacio → %20, € y la raya)", () => {
    const url = buildPageUrl("https://realestaterocket.io/llamada-b", [v("nombre", "answer.nombre_completo"), v("email", "answer.email"), v("tel", "answer.telefono"), v("facturacion", "answer.facturacion")], ctx);
    expect(url).toBe(
      "https://realestaterocket.io/llamada-b?nombre=Laura%20G%C3%B3mez&email=laura%40inmogomez.es&tel=%2B34600123456&facturacion=250.000%E2%80%93500.000%20%E2%82%AC",
    );
  });

  it("un parámetro con valor vacío no se pone y, si todos están vacíos, el link queda sin ?", () => {
    expect(buildPageUrl("https://x.com/a", [v("x", "answer.vacia"), v("y", "answer.no_existe"), t("z", "  ")], ctx)).toBe("https://x.com/a");
    expect(buildPageUrl("https://x.com/a", [v("x", "answer.vacia"), v("e", "answer.email")], ctx)).toBe("https://x.com/a?e=laura%40inmogomez.es");
  });

  it("las variables en la dirección se resuelven codificadas y nunca quedan llaves", () => {
    expect(buildPageUrl("https://x.com/p/{{answer.email}}?s={{utm.source}}&v={{answer.vacia}}&fijo=1", [], ctx)).toBe("https://x.com/p/laura%40inmogomez.es?s=meta&fijo=1");
    expect(buildPageUrl("https://x.com/?a={{otra.cosa}}", [], ctx)).toBe("https://x.com/");
  });

  it("respeta el ? que ya trae la dirección y el #", () => {
    expect(buildPageUrl("https://x.com/a?ref=landing#arriba", [v("email", "answer.email")], ctx)).toBe("https://x.com/a?ref=landing&email=laura%40inmogomez.es#arriba");
  });

  it("una fila repite una clave de la dirección: gana la fila", () => {
    expect(buildPageUrl("https://x.com/a?email=viejo", [v("email", "answer.email")], ctx)).toBe("https://x.com/a?email=laura%40inmogomez.es");
  });

  it("texto fijo y claves inválidas", () => {
    expect(buildPageUrl("https://x.com", [t("origen", "landing bh"), t("mal clave", "x"), t("", "y")], ctx)).toBe("https://x.com/?origen=landing%20bh");
  });

  it("con evento: rid = número de respuesta siempre al final, y un rid puesto a mano se ignora", () => {
    const url = buildPageUrl("https://os.x.com/calendario/ventas/llamada-a", [t("rid", "999"), v("name", "answer.nombre_completo"), v("email", "answer.email")], ctx, { isEvent: true, rid: "1043" });
    expect(url).toBe("https://os.x.com/calendario/ventas/llamada-a?name=Laura%20G%C3%B3mez&email=laura%40inmogomez.es&rid=1043");
  });

  it("con evento y sin número no pone rid", () => {
    expect(buildPageUrl("https://os.x.com/calendario/v/a", [], ctx, { isEvent: true, rid: null })).toBe("https://os.x.com/calendario/v/a");
  });

  it("lo que no es una dirección http(s) devuelve null", () => {
    expect(buildPageUrl("javascript:alert(1)", [], ctx)).toBeNull();
    expect(buildPageUrl("https://", [], ctx)).toBeNull();
    expect(buildPageUrl("", [], ctx)).toBeNull();
    expect(buildPageUrl("{{answer.email}}", [], ctx)).toBeNull();
  });
});

describe("linkTemplateSegments", () => {
  const label = (path: string) => ({ "answer.email": "Email", "answer.nombre_completo": "Nombre completo", "response.number": "Número de respuesta" })[path] ?? path;

  it("muestra el link con las variables a la vista y rid al final con evento", () => {
    const segs = linkTemplateSegments("https://os.x.com/calendario/v/a", [v("name", "answer.nombre_completo"), v("email", "answer.email"), t("origen", "landing bh")], label, { isEvent: true });
    expect(segs.map((s) => s.text).join("")).toBe("https://os.x.com/calendario/v/a?name={Nombre completo}&email={Email}&origen=landing%20bh&rid={Número de respuesta}");
    expect(segs.filter((s) => s.variable).map((s) => s.text)).toEqual(["{Nombre completo}", "{Email}", "{Número de respuesta}"]);
  });

  it("con ? previo sigue con &", () => {
    const segs = linkTemplateSegments("https://x.com/?a={{answer.email}}", [v("b", "answer.email")], label);
    expect(segs.map((s) => s.text).join("")).toBe("https://x.com/?a={Email}&b={Email}");
  });
});
