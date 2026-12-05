import { describe, expect, it } from "vitest";
import { attributeRecorder, cleanRecorderEmails, normalizeFathomEmail, teamEmailsOf } from "./recorder-emails";

const ana = { userId: "u-ana", email: "ana@negocio.io", extraEmails: [" Ana.Personal@Gmail.com "] };
const beto = { userId: "u-beto", email: "beto@negocio.io", extraEmails: ["beto.personal@gmail.com"] };

describe("attributeRecorder", () => {
  it("lo que grabo alguien del equipo queda a su nombre (por su correo o uno de los suyos)", () => {
    expect(attributeRecorder("beto@negocio.io", [ana, beto], "u-ana")).toBe("u-beto");
    expect(attributeRecorder(" BETO.Personal@gmail.com", [ana, beto], "u-ana")).toBe("u-beto");
  });

  it("lo que grabo quien conecto queda a su nombre", () => {
    expect(attributeRecorder("ana.personal@gmail.com", [ana, beto], "u-ana")).toBe("u-ana");
  });

  it("lo grabado con un correo que no es de nadie del equipo queda a nombre de quien conecto", () => {
    expect(attributeRecorder("ana@fathom-otra-cuenta.com", [ana, beto], "u-ana")).toBe("u-ana");
    expect(attributeRecorder("cliente@afuera.com", [ana, beto], "u-beto")).toBe("u-beto");
  });

  it("sin correo, o con algo que no es un correo, queda a nombre de quien conecto", () => {
    expect(attributeRecorder(null, [ana, beto], "u-ana")).toBe("u-ana");
    expect(attributeRecorder("Cuenta de Fathom", [ana, beto], "u-ana")).toBe("u-ana");
  });

  it("un correo de dos personas: gana quien conecto si es una de ellas", () => {
    const anaDos = { userId: "u-ana2", email: "compartido@negocio.io", extraEmails: [] };
    const betoDos = { ...beto, extraEmails: ["compartido@negocio.io"] };
    expect(attributeRecorder("compartido@negocio.io", [anaDos, betoDos], "u-beto")).toBe("u-beto");
    expect(attributeRecorder("compartido@negocio.io", [anaDos, betoDos], "u-otro")).toBe("u-ana2");
  });
});

describe("teamEmailsOf", () => {
  it("son todos los correos de todo el equipo", () => {
    expect(teamEmailsOf([ana, beto]).sort()).toEqual(["ana.personal@gmail.com", "ana@negocio.io", "beto.personal@gmail.com", "beto@negocio.io"]);
  });
});

describe("normalizacion", () => {
  it("normaliza mayusculas y espacios", () => {
    expect(normalizeFathomEmail("  ANA.Personal@Gmail.com ")).toBe("ana.personal@gmail.com");
  });
  it("descarta lo que no es un correo", () => {
    expect(normalizeFathomEmail("nada")).toBeNull();
    expect(normalizeFathomEmail(3)).toBeNull();
    expect(cleanRecorderEmails(["nada", 3, "a@b.com", "A@B.com"])).toEqual(["a@b.com"]);
  });
});
