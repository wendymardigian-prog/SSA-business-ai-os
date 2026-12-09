import { describe, expect, it } from "vitest";
import { assignmentPeople, assignmentQuery, matchesWithoutAi, resolveAssignments } from "./assignment-filter";
import { ASSIGNMENT_AI, ASSIGNMENT_MINE, ASSIGNMENT_UNASSIGNED } from "./filters";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ME = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const members = [A, B, ME];

describe("resolveAssignments", () => {
  it("un link viejo con un valor sigue igual", () => {
    expect(resolveAssignments(A, members)).toEqual([A]);
    expect(resolveAssignments(ASSIGNMENT_MINE, members)).toEqual([ASSIGNMENT_MINE]);
  });

  it("acepta comas y repetidos, y descarta lo inventado", () => {
    expect(resolveAssignments(`${A},sin-asignar,inventado`, members)).toEqual([A, ASSIGNMENT_UNASSIGNED]);
    expect(resolveAssignments([B, "agente-ia"], members)).toEqual([B, ASSIGNMENT_AI]);
    expect(resolveAssignments("x),or(y", members)).toEqual([]);
  });
});

describe("assignmentQuery", () => {
  it("sin nada, sin filtro", () => {
    expect(assignmentQuery([], ME)).toEqual({ kind: "none" });
  });

  it("una sola opción usa la consulta de siempre", () => {
    expect(assignmentQuery([A], ME)).toEqual({ kind: "person", id: A });
    expect(assignmentQuery([ASSIGNMENT_MINE], ME)).toEqual({ kind: "person", id: ME });
    expect(assignmentQuery([ASSIGNMENT_UNASSIGNED], ME)).toEqual({ kind: "unassigned" });
    expect(assignmentQuery([ASSIGNMENT_AI], ME)).toEqual({ kind: "ai" });
  });

  it("varias personas son una sola condición (se pisan)", () => {
    expect(assignmentQuery([A, B], ME)).toEqual({ kind: "or", filter: `conversation_people.ov.{${A},${B}}` });
    expect(assignmentQuery([ASSIGNMENT_MINE, ME], ME)).toEqual({ kind: "person", id: ME });
  });

  it("personas, sin asignar y agente IA se suman con un or", () => {
    expect(assignmentQuery([ASSIGNMENT_MINE, ASSIGNMENT_UNASSIGNED, ASSIGNMENT_AI], ME)).toEqual({
      kind: "or",
      filter: `conversation_people.ov.{${ME}},conversation_people.eq.{},assigned_to.is.null`,
    });
  });
});

describe("matchesWithoutAi", () => {
  it("entra por una persona como responsable, setter o vendedor", () => {
    expect(matchesWithoutAi({ assigned_to: null, contacts: { setter_id: A } }, [A, ASSIGNMENT_AI], ME)).toBe(true);
    expect(matchesWithoutAi({ assigned_to: null, contacts: { vendedor_id: ME } }, [ASSIGNMENT_MINE, ASSIGNMENT_AI], ME)).toBe(true);
  });

  it("entra por «Sin asignar» solo sin nadie", () => {
    expect(matchesWithoutAi({ assigned_to: null, contacts: {} }, [ASSIGNMENT_UNASSIGNED, ASSIGNMENT_AI], ME)).toBe(true);
    expect(matchesWithoutAi({ assigned_to: null, contacts: { setter_id: B } }, [ASSIGNMENT_UNASSIGNED, ASSIGNMENT_AI], ME)).toBe(false);
  });

  it("si solo encaja por «Agente IA», depende de los mensajes", () => {
    expect(matchesWithoutAi({ assigned_to: null, contacts: { setter_id: B } }, [A, ASSIGNMENT_AI], ME)).toBe(false);
  });

  it("«Asignadas a mí» es quien mira", () => {
    expect(assignmentPeople([ASSIGNMENT_MINE, A], ME)).toEqual([ME, A]);
  });
});
