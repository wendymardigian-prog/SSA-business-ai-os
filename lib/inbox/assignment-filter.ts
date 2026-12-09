/**
 * El filtro «Asignación» de la bandeja con varias opciones a la vez (8/12/2026): «cualquiera de estas». Puro.
 *
 * Cada opción es una de cuatro cosas:
 * - una persona del equipo (o «Asignadas a mí», que es la persona que mira): el chat a su cargo, o es setter o
 *   vendedor del contacto (`conversation_people`, 00255);
 * - «Sin asignar»: sin nadie por ninguna de las tres vías (`conversation_people` vacío);
 * - «Agente IA»: sin responsable y con algún mensaje que salió de una automatización. Lo segundo no se puede preguntar
 *   en la consulta: se mira después en los mensajes (`keepOnlyBotAnswered` en `list-load.ts`).
 *
 * En la URL va como lista con comas (`?asignado=mias,sin-asignar`); un link viejo con un solo valor sigue igual.
 */
import { csvListParam, type SearchParamValue } from "@/lib/url-params";
import { ASSIGNMENT_AI, ASSIGNMENT_MINE, ASSIGNMENT_UNASSIGNED } from "@/lib/inbox/filters";

const SPECIAL = new Set([ASSIGNMENT_MINE, ASSIGNMENT_UNASSIGNED, ASSIGNMENT_AI]);

/** Lo elegido en la URL: lo especial o ids de personas del equipo. Lo inventado se ignora. */
export function resolveAssignments(raw: SearchParamValue, memberIds: readonly string[]): string[] {
  const members = new Set(memberIds);
  return csvListParam(raw, 20).filter((v) => SPECIAL.has(v) || members.has(v));
}

/** Las personas elegidas, con «Asignadas a mí» resuelta a quien mira. Sin duplicados. */
export function assignmentPeople(values: readonly string[], userId: string): string[] {
  const out = new Set<string>();
  for (const v of values) {
    if (v === ASSIGNMENT_MINE) out.add(userId);
    else if (!SPECIAL.has(v)) out.add(v);
  }
  return [...out];
}

export type AssignmentQuery =
  | { kind: "none" }
  /** Una sola persona: el filtro de siempre (`conversation_people` contiene su id). */
  | { kind: "person"; id: string }
  /** Solo «Sin asignar»: el filtro de siempre, sobre la conversación y el contacto. */
  | { kind: "unassigned" }
  /** Solo «Agente IA»: sin responsable (y después, los mensajes). */
  | { kind: "ai" }
  /** Varias opciones: un `or` de PostgREST sobre la conversación. */
  | { kind: "or"; filter: string };

/**
 * Cómo se aplica lo elegido a la consulta de `conversations`. Una sola opción usa exactamente la consulta de antes;
 * varias se suman con un `or`. Los ids ya vienen validados contra el equipo (`resolveAssignments`).
 */
export function assignmentQuery(values: readonly string[], userId: string): AssignmentQuery {
  if (values.length === 0) return { kind: "none" };
  const people = assignmentPeople(values, userId);
  const unassigned = values.includes(ASSIGNMENT_UNASSIGNED);
  const ai = values.includes(ASSIGNMENT_AI);
  const parts = (people.length > 0 ? 1 : 0) + (unassigned ? 1 : 0) + (ai ? 1 : 0);
  if (parts === 1) {
    if (people.length === 1) return { kind: "person", id: people[0] };
    if (unassigned) return { kind: "unassigned" };
    if (ai) return { kind: "ai" };
  }
  const ors: string[] = [];
  if (people.length > 0) ors.push(`conversation_people.ov.{${people.join(",")}}`);
  if (unassigned) ors.push("conversation_people.eq.{}");
  if (ai) ors.push("assigned_to.is.null");
  return { kind: "or", filter: ors.join(",") };
}

export interface AssignmentRow {
  assigned_to: string | null;
  contacts?: { setter_id?: string | null; vendedor_id?: string | null } | null;
}

/**
 * Con «Agente IA» junto a otras opciones, una fila sin responsable puede haber entrado por cualquiera de ellas. Esta
 * dice si entra por las OTRAS (personas o «Sin asignar»), mirando la misma regla que `conversation_people`; si no, solo
 * queda si el agente o una automatización le respondió.
 */
export function matchesWithoutAi(row: AssignmentRow, values: readonly string[], userId: string): boolean {
  const people = new Set(assignmentPeople(values, userId));
  const ids = [row.assigned_to, row.contacts?.setter_id ?? null, row.contacts?.vendedor_id ?? null].filter((x): x is string => !!x);
  if (ids.some((id) => people.has(id))) return true;
  return values.includes(ASSIGNMENT_UNASSIGNED) && ids.length === 0;
}
