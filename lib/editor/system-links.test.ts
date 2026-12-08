import { describe, expect, it } from "vitest";
import {
  describeSystemLink,
  eventLinkHref,
  formLinkHref,
  isLinkVariable,
  linkProblemsForNodes,
  linkTargetProblems,
  nodesUseFormLinks,
  formKindLabel,
  looksLikePreviousName,
  publicFormSlug,
  systemLinksInHtml,
  systemLinksInText,
} from "./system-links";

const targets = {
  forms: [
    { name: "Contrato Programa Acelerador", slug: "contrato-acelerador", type: "contract" },
    { name: "Encuesta de cierre", slug: "encuesta-cierre", type: "survey" },
  ],
  events: [{ label: "Llamada de bienvenida · Martín Ruiz", url: "https://tunegocio.com/calendario/martin/bienvenida" }],
};

describe("los links del sistema", () => {
  it("un formulario es su link personal, con guiones bajos", () => {
    expect(formLinkHref("contrato-acelerador")).toBe("{{form_link.contrato_acelerador}}");
  });

  it("una agenda lleva el nombre, el email y el teléfono solo si se pide", () => {
    const url = "https://tunegocio.com/calendario/martin/bienvenida";
    expect(eventLinkHref(url)).toBe(url);
    expect(eventLinkHref(url, ["name", "email", "phone"])).toBe(`${url}?name={{contact.display_name}}&email={{contact.email}}&phone={{contact.phone}}`);
    expect(eventLinkHref(url, ["name", "email"])).toBe(`${url}?name={{contact.display_name}}&email={{contact.email}}`);
    expect(eventLinkHref(`${url}?utm_source=x`, ["email"])).toBe(`${url}?utm_source=x&email={{contact.email}}`);
  });

  it("el editor muestra el nombre del destino, no el código", () => {
    expect(describeSystemLink("{{form_link.contrato_acelerador}}", targets)).toMatchObject({ kind: "form", label: "Link personal al contrato «Contrato Programa Acelerador»", slug: "contrato-acelerador" });
    expect(describeSystemLink("{{form_link.encuesta_cierre}}", targets)?.label).toBe("Link personal a la encuesta «Encuesta de cierre»");
    // Con la lista cargada y sin encontrarlo: ya no lleva a ningún lado.
    expect(describeSystemLink("{{form_link.otro_form}}", targets)).toMatchObject({ kind: "form", missing: true, slug: "otro-form" });
    // Sin la lista no se sabe: el código, sin aviso.
    expect(describeSystemLink("{{form_link.otro_form}}", null)).toEqual({ kind: "form", label: "Link personal al formulario «otro-form»", slug: "otro-form" });
    expect(describeSystemLink(eventLinkHref(targets.events[0].url, ["name", "email"]), targets)).toEqual({ kind: "event", label: "Agenda «Llamada de bienvenida · Martín Ruiz»" });
    expect(describeSystemLink("https://google.com", targets)).toBeNull();
  });
});

describe("qué variable sola es una dirección", () => {
  it.each(["form_link.contrato", "scheduling.link.martin.bienvenida", "design.link", "design.pdf_url", "unsubscribe_url", "contact.whatsapp_link"])("%s sí", (name) => {
    expect(isLinkVariable(name)).toBe(true);
  });
  it.each(["service.id", "contact.first_name", "contact.email", "sale.id", "service.status"])("%s no", (name) => {
    expect(isLinkVariable(name)).toBe(false);
  });
});

describe("los enlaces que no llevan a ningún lado", () => {
  it("un enlace a {{service.id}} se marca (el caso del contrato de Botswana)", () => {
    const html = '<p><a target="_blank" href="{{service.id}}"><strong>REVISAR Y FIRMAR MI CONTRATO</strong></a></p>';
    expect(linkTargetProblems(html)).toEqual([{ text: "REVISAR Y FIRMAR MI CONTRATO", reason: "not_a_link", detail: "{{service.id}}" }]);
  });

  it("el link personal, una dirección o una dirección con variables no se marcan", () => {
    const html =
      '<a href="{{form_link.contrato_acelerador}}">Firmar</a> <a href="https://tunegocio.com/f/x?email={{contact.email}}">Otro</a> <a href="{{unsubscribe_url}}">Baja</a>';
    expect(linkTargetProblems(html, new Set(["contrato-acelerador"]))).toEqual([]);
  });

  it("un link a un formulario sin publicar se marca, en un email y en un mensaje de texto", () => {
    expect(linkTargetProblems('<a href="{{form_link.borrador}}">Ir</a>', new Set(["otro"]))).toEqual([
      { text: "{{form_link.borrador}}", reason: "form_unavailable", detail: "borrador" },
    ]);
    expect(linkTargetProblems("Firmá acá: {{form_link.borrador}}", new Set())).toHaveLength(1);
    // Sin la lista de publicados, ese chequeo no se hace.
    expect(linkTargetProblems("Firmá acá: {{form_link.borrador}}")).toEqual([]);
  });

  it("arma los mensajes por paso con su nombre", () => {
    const nodes = [
      { id: "t", type: "trigger", data: { triggerType: "service_started" } },
      { id: "e", type: "action", data: { actionType: "send_email", label: "Correo · Paso 1", body: '<a href="{{service.id}}">Firmar</a>' } },
      { id: "w", type: "action", data: { actionType: "send_whatsapp_number", text: "Firmá: {{form_link.borrador}}" } },
    ];
    const messages = linkProblemsForNodes(nodes, new Set(["contrato-acelerador"]));
    expect(messages).toHaveLength(2);
    expect(messages[0]).toContain("«Correo · Paso 1»");
    expect(messages[0]).toContain("{{service.id}}");
    expect(messages[1]).toContain("«borrador»");
    expect(nodesUseFormLinks(nodes)).toBe(true);
    expect(nodesUseFormLinks(nodes.slice(0, 2))).toBe(false);
  });
});

describe("el link público de un formulario pegado a mano", () => {
  it("reconoce /f/<slug> con cualquier dominio y sin importar la query", () => {
    expect(publicFormSlug("https://tunegocio.com/f/contrato-acelerador?service_id=123")).toBe("contrato-acelerador");
    expect(publicFormSlug("tunegocio.com/f/contrato-acelerador")).toBe("contrato-acelerador");
    expect(publicFormSlug("/f/contrato-acelerador/")).toBe("contrato-acelerador");
    expect(publicFormSlug("  https://app.tunegocio.com/f/Contrato-Acelerador#arriba ")).toBe("contrato-acelerador");
  });

  it("no confunde otras direcciones", () => {
    expect(publicFormSlug("{{form_link.contrato_acelerador}}")).toBeNull();
    expect(publicFormSlug("https://tunegocio.com/f/{{contact.id}}")).toBeNull();
    expect(publicFormSlug("https://tunegocio.com/f/contrato-acelerador/preview.png")).toBeNull();
    expect(publicFormSlug("https://tunegocio.com/calendario/martin/bienvenida")).toBeNull();
    expect(publicFormSlug("https://tunegocio.com/blog/f/algo")).toBeNull();
    expect(publicFormSlug("mailto:ana@correo.com")).toBeNull();
    expect(publicFormSlug("")).toBeNull();
  });
});

describe("el nombre de hoy de cada link", () => {
  it("el tipo se nombra para la persona", () => {
    expect(formKindLabel("contract")).toBe("Contrato");
    expect(formKindLabel("survey")).toBe("Encuesta");
    expect(formKindLabel("custom")).toBe("Formulario");
    expect(formKindLabel(undefined)).toBe("Formulario");
  });

  it("reconoce el nombre que tenía cuando se armó el link", () => {
    expect(looksLikePreviousName("Contrato Acelerador", "contrato-acelerador", "Contrato Programa Acelerador")).toBe(true);
    expect(looksLikePreviousName("Contrato Acelerador", "contrato-acelerador-2", "Contrato Programa Acelerador")).toBe(true);
    expect(looksLikePreviousName("Firmá acá", "contrato-acelerador", "Contrato Programa Acelerador")).toBe(false);
    expect(looksLikePreviousName("Contrato Programa Acelerador", "contrato-acelerador", "Contrato Programa Acelerador")).toBe(false);
    expect(looksLikePreviousName("Contrato Acelerador 2", "contrato-acelerador", "Otro")).toBe(false);
  });

  it("lista los links del sistema de un email con su destino de hoy", () => {
    const html =
      '<p>Hola. <a href="{{form_link.contrato_acelerador}}">Contrato Acelerador</a> y ' +
      '<a href="{{form_link.contrato_acelerador}}"><strong>Firmá acá</strong></a>, ' +
      '<a href="{{form_link.encuesta_cierre}}">Encuesta de cierre</a>, ' +
      '<a href="https://google.com">Google</a> y <a href="{{form_link.viejo}}">Viejo</a>.</p>';
    const links = systemLinksInHtml(html, targets);
    expect(links.map((l) => [l.text, l.differsFromName, l.looksLikeOldName, l.description.missing ?? false])).toEqual([
      ["Contrato Acelerador", true, true, false],
      ["Firmá acá", true, false, false],
      ["Encuesta de cierre", false, false, false],
      ["Viejo", false, false, true],
    ]);
    expect(links[0].description.form?.name).toBe("Contrato Programa Acelerador");
  });

  it("una agenda también se lista, sin aviso de nombre", () => {
    const html = `<p><a href="${targets.events[0].url}?name={{contact.display_name}}&amp;email={{contact.email}}">Reservá</a></p>`;
    const links = systemLinksInHtml(html, targets);
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ text: "Reservá", differsFromName: false, description: { kind: "event" } });
  });

  it("lista los links personales de un mensaje de texto, sin repetir", () => {
    const links = systemLinksInText("Firmá {{form_link.contrato_acelerador}} y {{ form_link.CONTRATO_ACELERADOR }} y {{form_link.viejo}}", targets);
    expect(links.map((l) => [l.text, l.description.label])).toEqual([
      ["{{form_link.contrato_acelerador}}", "Link personal al contrato «Contrato Programa Acelerador»"],
      ["{{form_link.viejo}}", "Un formulario o contrato que ya no está publicado o cambió de link («viejo»)"],
    ]);
  });
});
