// @plantilla-quitar(servicios)
/**
 * Lo que existe en cada corrida (requerimientos §6, "Lo que existe por corrida").
 *
 * Las listas que crecen con las corridas se arman desde aca. A1 deja lo suyo; la Corrida C (extension
 * de proyectos) suma `fame` y `projects` a las secciones. Un valor que la base acepta pero que esta
 * corrida no ofrece no se muestra y su validador lo rechaza con "Todavía no está disponible".
 */

/** Las secciones del portal que A1 ofrece, en el orden de la pantalla. */
export const AVAILABLE_SECTIONS = ["program", "calendar", "challenge", "certificate", "assistant", "community", "affiliates"] as const;

/** Las secciones de la extensión de proyectos (Corrida C): se ofrecen solo con `extensions.projects` del negocio. */
export const EXTENSION_SECTIONS = ["fame", "projects"] as const;

/** Todas las secciones que acepta la base (CHECK de portal_access.section), incluidas las de la extension. */
export const ALL_SECTIONS = [...AVAILABLE_SECTIONS, ...EXTENSION_SECTIONS] as const;
/** Una sección del portal: las de A1 y, con la extensión de proyectos, `fame` y `projects`. */
export type PortalSection = (typeof ALL_SECTIONS)[number];

/** Las secciones que se ofrecen en este negocio: las de A1, más las de la extensión si está prendida. */
export function offeredSections(workspace: { portal_settings?: unknown } | null | undefined): readonly PortalSection[] {
  const ps = (workspace?.portal_settings ?? {}) as { extensions?: { projects?: unknown } };
  return ps.extensions?.projects === true ? ALL_SECTIONS : AVAILABLE_SECTIONS;
}

export const SECTION_LABELS: Record<(typeof ALL_SECTIONS)[number], string> = {
  program: "Programa",
  calendar: "Calendario",
  challenge: "Reto",
  certificate: "Certificado",
  assistant: "Asistente IA",
  community: "Comunidad",
  affiliates: "Afiliados",
  fame: "Sala de la fama",
  projects: "Mis proyectos",
};

/** Los tipos de paso del camino. */
export const ITEM_KINDS = [
  "form",
  "survey",
  "contract",
  "booking",
  "quiz",
  "activity",
  "program_item",
  "team_task",
  "student_task",
  "certificate",
  "open_section",
  "open_module",
  "checkbox",
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const ITEM_KIND_LABELS: Record<ItemKind, string> = {
  form: "Formulario",
  survey: "Encuesta",
  contract: "Contrato",
  booking: "Agenda",
  quiz: "Evaluación",
  activity: "Actividad",
  program_item: "Módulo o clase",
  team_task: "Tarea del equipo",
  student_task: "Tarea del cliente",
  certificate: "Certificado",
  open_section: "Se abre una sección",
  open_module: "Se abre un módulo o clase",
  checkbox: "Casilla",
};

/**
 * Qué es cada tipo de paso y cómo se completa, en una o dos oraciones (la ayuda del editor del camino). Tiene que
 * decir lo mismo que la base: formularios en `svc_complete_by_form` / `svc_complete_portal_form`, la agenda por
 * `complete_on`, las aperturas en `svc_check_open_items`, la tarea del equipo en `svc_ensure_task`.
 */
export const ITEM_KIND_HELP: Record<ItemKind, string> = {
  form: "El cliente completa un formulario. El paso se completa solo cuando lo envía.",
  survey: "El cliente responde una encuesta. El paso se completa solo cuando la envía.",
  contract: "El cliente firma un contrato. El paso se completa solo cuando lo firma.",
  booking: "El cliente agenda una reunión. El paso se completa solo al agendar, al asistir o cuando hay grabación (lo elegís abajo, en «Se completa»).",
  quiz: "El cliente hace una evaluación. El paso se completa solo cuando la aprueba.",
  activity: "El cliente entrega una actividad. El paso se completa solo cuando la entrega.",
  program_item: "Una clase o un módulo del programa. El paso se completa solo cuando el cliente lo termina en el portal.",
  team_task: "Algo que hace el equipo. Crea una tarea en Tareas para quien esté a cargo, y el paso se completa cuando se termina esa tarea.",
  student_task: "Algo que tiene que hacer el cliente fuera del sistema. No crea una tarea: el paso lo tilda alguien del equipo o una automatización.",
  certificate: "Entrega un certificado del Diseñador IA. El paso se completa cuando se emite el certificado.",
  open_section: "Le abre al cliente una sección del portal. Se completa solo, apenas están completos todos los pasos anteriores de la fase.",
  open_module: "Le abre al cliente un módulo o una clase. Se completa solo, apenas están completos todos los pasos anteriores de la fase.",
  checkbox: "Un control simple, sin nada detrás. Se tilda a mano (alguien del equipo) o con una automatización.",
};
