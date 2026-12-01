/**
 * Cómo se presenta un formulario público (00541): todo en una página o una pregunta por pantalla, y la pantalla de
 * inicio (título, descripción, imagen opcional y el botón «Empezar»). Vive en `forms.design` y se aplica en vivo,
 * igual que el título y la intro. Puro: lo usan el editor, la vista previa y la página pública.
 */

export type FormLayout = "list" | "steps";

export interface WelcomeScreen {
  /** Prendida por defecto: con la pantalla apagada, el formulario arranca en la primera pregunta. */
  enabled: boolean;
  /** El texto del botón. Vacío = «Empezar». */
  buttonLabel: string;
  /** La imagen en el bucket público `brand-assets` (`<workspace>/forms/<form>/cover-<uuid>.webp`), o nada. */
  imagePath: string | null;
}

export interface FormPresentation {
  layout: FormLayout;
  welcome: WelcomeScreen;
}

export const DEFAULT_WELCOME_LABEL = "Empezar";
export const WELCOME_LABEL_MAX = 40;
export const DEFAULT_WELCOME: WelcomeScreen = { enabled: true, buttonLabel: "", imagePath: null };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const IMAGE_PATH = new RegExp(`^(${UUID})/forms/(${UUID})/cover-${UUID}\\.webp$`);

/** ¿Es una imagen de inicio de ESTE formulario? (La base vuelve a mirar la forma en `get_public_form`.) */
export function isWelcomeImagePath(path: unknown, workspaceId: string, formId: string): path is string {
  if (typeof path !== "string") return false;
  const match = IMAGE_PATH.exec(path);
  return !!match && match[1] === workspaceId && match[2] === formId;
}

/** La forma de la ruta, sin saber de qué formulario es (para leer lo que devolvió la base). */
export function looksLikeWelcomeImagePath(path: unknown): path is string {
  return typeof path === "string" && IMAGE_PATH.test(path);
}

export function welcomeImagePath(workspaceId: string, formId: string, id: string): string {
  return `${workspaceId}/forms/${formId}/cover-${id}.webp`;
}

/** Lo guardado en `design` (o lo que devolvió `get_public_form`), con los valores por defecto. Nunca lanza. */
export function parsePresentation(design: unknown): FormPresentation {
  const d = design && typeof design === "object" ? (design as Record<string, unknown>) : {};
  const rawWelcome = d.welcome && typeof d.welcome === "object" ? (d.welcome as Record<string, unknown>) : {};
  return {
    layout: d.layout === "steps" ? "steps" : "list",
    welcome: {
      enabled: rawWelcome.enabled !== false,
      buttonLabel: typeof rawWelcome.buttonLabel === "string" ? rawWelcome.buttonLabel.slice(0, WELCOME_LABEL_MAX) : "",
      imagePath: looksLikeWelcomeImagePath(rawWelcome.imagePath) ? rawWelcome.imagePath : null,
    },
  };
}

export function welcomeLabelOf(welcome: Pick<WelcomeScreen, "buttonLabel">): string {
  return welcome.buttonLabel.trim() || DEFAULT_WELCOME_LABEL;
}

/** ¿Se muestra la pantalla de inicio? Solo en «Una pregunta por pantalla» y con la pantalla prendida. */
export function showsWelcome(presentation: FormPresentation): boolean {
  return presentation.layout === "steps" && presentation.welcome.enabled;
}
