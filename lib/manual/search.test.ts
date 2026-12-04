import { describe, expect, it } from "vitest";
import { parseChapter, parseFrontMatter, ManualParseError } from "./parse";
import { MANUAL_MAX_CHARS, findChapter, normalizeWords, searchManual } from "./search";

const chapter = (slug: string, titulo: string, sections: Array<[string, string]>, resumen = "Un resumen.") =>
  parseChapter(
    slug,
    [
      "---",
      `titulo: ${titulo}`,
      `resumen: ${resumen}`,
      "pantallas:",
      "  - /dashboard/x",
      "cubre:",
      "  - a.json",
      "huella: abc",
      "---",
      `# ${titulo}`,
      "",
      "Intro del capítulo.",
      "",
      ...sections.flatMap(([h, b]) => [`## ${h}`, "", b, ""]),
    ].join("\n"),
  );

const ATRIB = chapter("atribucion", "Atribución", [
  ["Para qué sirve", "Saber de dónde llegó cada contacto."],
  ["Cómo decide por dentro", "Un anuncio se vincula primero por su id. Por nombre, solo si hay una sola campaña con ese nombre."],
]);
const AGENDA = chapter("agenda", "Agenda", [
  ["Para qué sirve", "Agendar reuniones con los leads."],
  ["Preguntas frecuentes", "Una reunión cancelada no vuelve a quedar activa."],
]);
const ALL = [ATRIB, AGENDA];

describe("parse", () => {
  it("lee el encabezado, la intro y las secciones", () => {
    expect(ATRIB.titulo).toBe("Atribución");
    expect(ATRIB.pantallas).toEqual(["/dashboard/x"]);
    expect(ATRIB.cubre).toEqual(["a.json"]);
    expect(ATRIB.moduloPlantilla).toBeNull();
    expect(ATRIB.intro).toBe("Intro del capítulo.");
    expect(ATRIB.sections.map((s) => s.heading)).toEqual(["Para qué sirve", "Cómo decide por dentro"]);
  });

  it("rechaza un encabezado mal escrito", () => {
    expect(() => parseFrontMatter("sin encabezado")).toThrow(ManualParseError);
    expect(() => parseFrontMatter("---\notra: x\n---\n")).toThrow(/desconocida/);
    expect(() => parseFrontMatter("---\ncubre: a.json\n---\n")).toThrow(/lista/);
  });
});

describe("searchManual", () => {
  it("sin nada devuelve el índice", () => {
    const r = searchManual(ALL, {});
    expect(r.kind).toBe("index");
    if (r.kind === "index") expect(r.index.map((i) => i.capitulo)).toEqual(["atribucion", "agenda"]);
  });

  it("con un capítulo devuelve ese capítulo entero, sin importar tildes", () => {
    const r = searchManual(ALL, { capitulo: "atribucion" });
    expect(r.kind).toBe("hits");
    if (r.kind === "hits") expect(r.hits.map((h) => h.seccion)).toEqual(["Introducción", "Para qué sirve", "Cómo decide por dentro"]);
    expect(findChapter(ALL, "ATRIBUCIÓN")?.slug).toBe("atribucion");
  });

  it("con una consulta trae primero la sección que más coincide", () => {
    const r = searchManual(ALL, { consulta: "¿cómo se vincula una campaña de un anuncio?" });
    expect(r.kind).toBe("hits");
    if (r.kind === "hits") expect(r.hits[0]).toMatchObject({ capitulo: "atribucion", seccion: "Cómo decide por dentro" });
  });

  it("reconoce variantes de la misma palabra", () => {
    const r = searchManual(ALL, { consulta: "reuniones canceladas" });
    expect(r.kind === "hits" && r.hits[0].capitulo).toBe("agenda");
  });

  it("si nada coincide, o el capítulo no existe, devuelve el índice: nunca algo vacío", () => {
    expect(searchManual(ALL, { consulta: "xyzzy" })).toMatchObject({ kind: "index", reason: "no_match" });
    expect(searchManual(ALL, { capitulo: "no-existe" })).toMatchObject({ kind: "index", reason: "no_match" });
  });

  it("no pasa del tope de caracteres", () => {
    const big = chapter("grande", "Grande", [["Para qué sirve", "palabra ".repeat(3000)]]);
    const r = searchManual([big], { capitulo: "grande" });
    expect(r.kind === "hits" && r.truncated).toBe(true);
    if (r.kind === "hits") expect(r.hits.reduce((n, h) => n + h.texto.length, 0)).toBeLessThanOrEqual(MANUAL_MAX_CHARS + 1);
  });

  it("normaliza sin tildes ni palabras vacías", () => {
    expect(normalizeWords("¿Cómo funciona la Atribución?")).toEqual(["atribucion"]);
  });
});

describe("la guía de conexiones como fuente de ayuda", () => {
  it("se parte por secciones y se encuentra al buscar", async () => {
    const { parseGuide } = await import("./parse");
    const { readHelpGuides } = await import("./load");
    const guide = parseGuide("g", "Guía", "# Guía\n\nIntro.\n\n## WhatsApp\n\nEscaneá el QR.\n\n---\n\n## Vacía\n\n---\n");
    expect(guide.sections.map((s) => s.heading)).toEqual(["WhatsApp"]);
    expect(guide.intro).toBe("Intro.");
    const real = readHelpGuides();
    expect(real.map((g) => g.slug)).toEqual(["conexiones"]);
    const hits = searchManual(real, { consulta: "conectar whatsapp evolution" });
    expect(hits.kind).toBe("hits");
  });
});
