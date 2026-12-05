import { describe, expect, it } from "vitest";
import {
  describeSystemLink,
  eventLinkHref,
  formLinkHref,
  isLinkVariable,
  linkProblemsForNodes,
  linkTargetProblems,
  nodesUseFormLinks,
  publicFormSlug,
} from "./system-links";

const targets = {
  forms: [{ name: "Contrato Programa Acelerador", slug: "contrato-acelerador" }],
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
    expect(describeSystemLink("{{form_link.contrato_acelerador}}", targets)).toEqual({ kind: "form", label: "Link personal a «Contrato Programa Acelerador»" });
    expect(describeSystemLink("{{form_link.otro_form}}", targets)).toEqual({ kind: "form", label: "Link personal al formulario «otro-form»" });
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
