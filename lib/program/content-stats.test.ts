// @plantilla-quitar(servicios)
import { describe, expect, it } from "vitest";
import { buildTree, type ProgramRow } from "./tree";
import { lessonStatsView, moduleCountLabels, moduleSummary, parseItemStats, studentsLabel } from "./content-stats";

const rows: ProgramRow[] = [
  { id: "m1", parent_id: null, kind: "module", lesson_type: null, title: "Uno", position: 0, status: "active" },
  { id: "v1", parent_id: "m1", kind: "lesson", lesson_type: "video", title: "Video", position: 0, status: "active" },
  { id: "h1", parent_id: "m1", kind: "lesson", lesson_type: "html", title: "Página", position: 1, status: "inactive" },
  { id: "a1", parent_id: "m1", kind: "lesson", lesson_type: "activity", title: "Tarea", position: 2, status: "active" },
  { id: "s1", parent_id: "m1", kind: "submodule", lesson_type: null, title: "Sub", position: 3, status: "active" },
  { id: "q1", parent_id: "s1", kind: "lesson", lesson_type: "quiz", title: "Quiz", position: 0, status: "active" },
  { id: "d1", parent_id: "s1", kind: "lesson", lesson_type: "document", title: "PDF", position: 1, status: "active" },
  { id: "m2", parent_id: null, kind: "module", lesson_type: null, title: "Vacío", position: 1, status: "inactive" },
];

const stats = parseItemStats({ students: 24, by_item: { v1: { viewed: 19, comments: 6 }, a1: { submissions: 16, pending: 3 }, q1: { submissions: 1 } } })!;

describe("contenido en tarjetas", () => {
  it("normaliza la respuesta y descarta lo que no es un número", () => {
    expect(parseItemStats(null)).toBeNull();
    expect(parseItemStats({})).toBeNull();
    expect(parseItemStats({ students: "5", by_item: { x: { viewed: "a", pending: -2, comments: 2.7 } } })).toEqual({
      students: 5,
      byItem: { x: { viewed: 0, comments: 2, submissions: 0, pending: 0 } },
    });
  });

  it("cuenta el módulo con sus submódulos", () => {
    const m1 = buildTree(rows).find((n) => n.id === "m1")!;
    const s = moduleSummary(m1, stats, { v1: 2, d1: 1 });
    expect(s).toMatchObject({ activeLessons: 2, activeActivities: 2, submodules: 1, inactive: 1, pending: 3, newComments: 3, total: 6 });
    expect(moduleCountLabels(s)).toEqual(["2 clases activas", "2 actividades activas", "1 submódulo", "1 apagada"]);
  });

  it("un módulo vacío dice «Sin clases todavía»", () => {
    const m2 = buildTree(rows).find((n) => n.id === "m2")!;
    expect(moduleCountLabels(moduleSummary(m2, stats))).toEqual(["Sin clases todavía"]);
  });

  it("arma los textos de cada fila", () => {
    expect(lessonStatsView({ id: "v1", lesson_type: "video" }, stats, { v1: 2 })).toEqual({ parts: ["19 la vieron", "6 comentarios"], highlight: { kind: "comments", label: "2 nuevos" }, nonePending: false });
    expect(lessonStatsView({ id: "h1", lesson_type: "html" }, stats).parts).toEqual(["0 la vieron", "0 comentarios"]);
    expect(lessonStatsView({ id: "a1", lesson_type: "activity", form_id: "f" }, stats)).toEqual({ parts: ["16 entregas"], highlight: { kind: "pending", label: "3 por revisar" }, nonePending: false });
    expect(lessonStatsView({ id: "x", lesson_type: "activity", form_id: "f" }, stats).nonePending).toBe(true);
    expect(lessonStatsView({ id: "q1", lesson_type: "quiz", form_id: "f" }, stats).parts).toEqual(["1 entrega", "Corrección automática"]);
    expect(lessonStatsView({ id: "a1", lesson_type: "activity", form_id: null }, stats).parts).toEqual(["Sin formulario todavía"]);
  });

  it("singular de «la vio»", () => {
    const one = parseItemStats({ students: 1, by_item: { v1: { viewed: 1, comments: 1 } } });
    expect(lessonStatsView({ id: "v1", lesson_type: "video" }, one).parts).toEqual(["1 la vio", "1 comentario"]);
    expect(studentsLabel(one)).toBe("1 estudiante con acceso al programa hoy");
  });

  it("sin números (falló la consulta) no muestra nada", () => {
    expect(lessonStatsView({ id: "v1", lesson_type: "video" }, null)).toEqual({ parts: [], highlight: null, nonePending: false });
    expect(studentsLabel(null)).toBeNull();
  });
});
