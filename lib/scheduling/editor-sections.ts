/**
 * Las secciones del editor de un evento (F18), como datos puros.
 *
 * Viven fuera del componente porque las lee tambien la pagina (Server
 * Component): importar un valor de un modulo "use client" desde el servidor
 * devuelve una referencia al cliente, no el array.
 *
 * Un evento rotatorio (00557) suma «Reparto», segunda despues de «Detalles».
 */
import type { EditorSection } from "./event-validation";

export const EDITOR_SECTIONS: Array<{ key: EditorSection; label: string }> = [
  { key: "details", label: "Detalles" },
  { key: "availability", label: "Disponibilidad y calendarios" },
  { key: "form", label: "Formulario" },
  { key: "limits", label: "Límites y buffers" },
  { key: "unavailable", label: "Si no se puede agendar" },
  { key: "flows", label: "Flujos" },
  { key: "share", label: "Compartir y embed" },
];

export const ROUND_ROBIN_SECTION = { key: "distribution" as const, label: "Reparto" };

/** Las secciones de un evento: las de siempre, o con «Reparto» si es rotatorio. */
export function editorSectionsFor(roundRobin: boolean): Array<{ key: EditorSection; label: string }> {
  if (!roundRobin) return EDITOR_SECTIONS;
  return [EDITOR_SECTIONS[0], ROUND_ROBIN_SECTION, ...EDITOR_SECTIONS.slice(1)];
}

export function isEditorSection(value: unknown): value is EditorSection {
  return value === ROUND_ROBIN_SECTION.key || EDITOR_SECTIONS.some((s) => s.key === value);
}
