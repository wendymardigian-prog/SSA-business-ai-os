import { describe, it, expect } from "vitest";
import { renderMessage, validateSuccess, escapeHtml, eventIdsOf, variableText, substituteVariables, type SuccessConfig } from "./success";

const ctx = {
  formName: "Aplicación",
  answers: { nombre: "<b>Ana</b>", plan: "Pro", "nombre-completo": "Ana Gómez" },
  submissionId: "sub-1",
  number: 1043,
  score: 7,
  attribution: { utm_source: "meta", utm_campaign: "oct", fbclid: "no-va" },
  contact: { name: "Ana G.", email: "ana@x.es", phone: "+34600123456" },
};

describe("validateSuccess", () => {
  it("la redirección vieja con una URL que no es http(s) falla", () => {
    expect(validateSuccess({ mode: "redirect", url: "javascript:alert(1)", passParams: false }).ok).toBe(false);
    expect(validateSuccess({ mode: "redirect", url: "ftp://x.com", passParams: false }).ok).toBe(false);
    expect(validateSuccess({ mode: "redirect", url: "no es url", passParams: false }).ok).toBe(false);
  });

  it("la redirección vieja pasa a «Llevar a otra página» con los mismos parámetros que sumaba", () => {
    const r = validateSuccess({ mode: "redirect", url: "https://x.com/gracias", passParams: true });
    expect(r.ok).toBe(true);
    if (!r.ok || r.success.mode !== "page") throw new Error("esperaba page");
    expect(r.success.page).toMatchObject({ kind: "page", dest: "url", url: "https://x.com/gracias" });
    const keys = r.success.page.params.map((p) => p.key);
    expect(keys).toEqual(["submission_id", "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id"]);
    expect(r.success.page.params[0].value).toEqual({ kind: "var", path: "response.id" });
  });

  it("sin passParams la redirección vieja no suma nada", () => {
    const r = validateSuccess({ mode: "redirect", url: "https://x.com/gracias", passParams: false });
    expect(r.ok && r.success.mode === "page" && r.success.page.params).toEqual([]);
  });

  it("acepta mensaje, página y caminos (a medio escribir también: lo completo se exige al publicar)", () => {
    expect(validateSuccess({ mode: "message", title: "Gracias", body: "Listo" }).ok).toBe(true);
    expect(validateSuccess({ mode: "page", page: { kind: "page", dest: "url", url: "https://", params: [] } }).ok).toBe(true);
    expect(
      validateSuccess({
        mode: "branches",
        branches: [{ id: "c_abc123", name: "", conditions: { logic: "and", conditions: [] }, result: { kind: "message" } }],
        fallback: { kind: "page", dest: "event", eventTypeId: "", params: [{ key: "", value: { kind: "text", text: "" } }] },
      }).ok,
    ).toBe(true);
  });

  it("rechaza un id de camino raro y un modo desconocido", () => {
    expect(validateSuccess({ mode: "branches", branches: [{ id: "x", name: "", conditions: { logic: "and", conditions: [] }, result: { kind: "message" } }], fallback: { kind: "message" } }).ok).toBe(false);
    expect(validateSuccess({ mode: "otro" }).ok).toBe(false);
  });
});

describe("variables", () => {
  it("resuelve respuestas (guion = guion bajo), contacto, número, puntuación y UTM", () => {
    expect(variableText("answer.plan", ctx)).toBe("Pro");
    expect(variableText("answer.nombre_completo", ctx)).toBe("Ana Gómez");
    expect(variableText("contact.email", ctx)).toBe("ana@x.es");
    expect(variableText("response.number", ctx)).toBe("1043");
    expect(variableText("response.id", ctx)).toBe("sub-1");
    expect(variableText("response.score", ctx)).toBe("7");
    expect(variableText("utm.source", ctx)).toBe("meta");
    expect(variableText("utm.medium", ctx)).toBe("");
    expect(variableText("form.name", ctx)).toBe("Aplicación");
  });

  it("nunca deja llaves: una variable desconocida o vacía se vacía", () => {
    expect(substituteVariables("a{{answer.nada}}b{{otra.cosa}}c{{ form.name }}", ctx, (v) => v)).toBe("abcAplicación");
  });
});

describe("renderMessage", () => {
  it("escapa el HTML de las variables", () => {
    expect(renderMessage({ body: "Gracias {{answer.nombre}}" }, ctx).body).toBe("Gracias &lt;b&gt;Ana&lt;/b&gt;");
  });

  it("con escape false deja el texto tal cual (React lo escapa al pintar)", () => {
    expect(renderMessage({ body: "Gracias {{answer.nombre}}" }, ctx, { escape: false }).body).toBe("Gracias <b>Ana</b>");
  });

  it("una variable que no resuelve queda vacía, no cruda", () => {
    const r = renderMessage({ title: "Hola {{answer.apellido}}!", body: "{{form.name}}" }, ctx);
    expect(r.title).toBe("Hola !");
    expect(r.body).toBe("Aplicación");
  });

  it("el botón resuelve variables en la URL (codificadas) y descarta lo que no es http(s)", () => {
    const ok = renderMessage({ button: { label: "Ver plan", url: "https://x.com/p?plan={{answer.plan}}&e={{contact.email}}" } }, ctx);
    expect(ok.button).toEqual({ label: "Ver plan", url: "https://x.com/p?plan=Pro&e=ana%40x.es" });
    expect(renderMessage({ button: { label: "x", url: "javascript:alert(1)" } }, ctx).button).toBeUndefined();
  });

  it("escapeHtml", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
});

describe("eventIdsOf", () => {
  it("junta los eventos de los caminos y del por defecto, sin repetir", () => {
    const success: SuccessConfig = {
      mode: "branches",
      branches: [
        { id: "c_aaaa1111", name: "A", conditions: { logic: "and", conditions: [] }, result: { kind: "page", dest: "event", eventTypeId: "ev1", params: [] } },
        { id: "c_bbbb2222", name: "B", conditions: { logic: "and", conditions: [] }, result: { kind: "page", dest: "event", eventTypeId: "ev1", params: [] } },
      ],
      fallback: { kind: "page", dest: "event", eventTypeId: "ev2", params: [] },
    };
    expect(eventIdsOf(success)).toEqual(["ev1", "ev2"]);
    expect(eventIdsOf({ mode: "message" })).toEqual([]);
  });
});
