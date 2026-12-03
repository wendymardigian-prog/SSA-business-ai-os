import { describe, expect, it } from "vitest";
import { appendQueryParam, cleanParamName, insertAt } from "./link-params";

describe("insertAt", () => {
  it("mete la variable donde está el cursor", () => {
    expect(insertAt("https://x.com/?e=", "{{contact.email}}", 17)).toEqual({ value: "https://x.com/?e={{contact.email}}", caret: 34 });
    expect(insertAt("https://x.com/a", "{{v}}", 14)).toEqual({ value: "https://x.com/{{v}}a", caret: 19 });
  });
  it("reemplaza lo seleccionado", () => {
    expect(insertAt("https://x.com/?e=VALOR", "{{v}}", 17, 22).value).toBe("https://x.com/?e={{v}}");
  });
  it("sin cursor, al final", () => {
    expect(insertAt("https://x.com/", "{{v}}").value).toBe("https://x.com/{{v}}");
    expect(insertAt("", "{{design.link}}", null).value).toBe("{{design.link}}");
  });
});

describe("appendQueryParam", () => {
  it("el primero con ?, los siguientes con &", () => {
    expect(appendQueryParam("https://x.com/gracias", "email", "{{contact.email}}")).toBe("https://x.com/gracias?email={{contact.email}}");
    expect(appendQueryParam("https://x.com/?a=1", "email", "{{contact.email}}")).toBe("https://x.com/?a=1&email={{contact.email}}");
  });
  it("no duplica el separador", () => {
    expect(appendQueryParam("https://x.com/?", "n", "{{v}}")).toBe("https://x.com/?n={{v}}");
    expect(appendQueryParam("https://x.com/?a=1&", "n", "{{v}}")).toBe("https://x.com/?a=1&n={{v}}");
  });
  it("respeta el #ancla", () => {
    expect(appendQueryParam("https://x.com/p#form", "n", "{{v}}")).toBe("https://x.com/p?n={{v}}#form");
  });
  it("limpia el nombre y sin nombre no cambia nada", () => {
    expect(cleanParamName(" mi nombre! ")).toBe("minombre");
    expect(appendQueryParam("https://x.com", "  ", "{{v}}")).toBe("https://x.com");
  });
});
