/**
 * Links a cosas del sistema dentro de un mensaje (4/12/2026): un formulario o contrato (su link PERSONAL, firmado con el
 * contacto, su servicio y su venta) o una agenda (su link para reservar). Lo elige la persona con «Elegir del sistema»
 * en el editor del email, el correo de la copia del contrato y el mensaje de WhatsApp; nadie escribe `{{form_link…}}`.
 *
 * Módulo PURO: lo usan el editor (navegador) y la validación al publicar (servidor).
 */
// Las mismas reglas que `lib/forms/link-variables.ts` (no se importa: la plantilla de estudiantes no tiene Formularios).
function formLinkVariable(slug: string): string {
  return `form_link.${slug.toLowerCase().replace(/-/g, "_")}`;
}
function slugFromToken(token: string): string {
  return token.toLowerCase().replace(/_/g, "-");
}

export interface SystemLinkForm {
  name: string;
  slug: string;
}

export interface SystemLinkEvent {
  label: string;
  url: string;
}

export interface SystemLinkTargets {
  forms: SystemLinkForm[];
  events: SystemLinkEvent[];
}

/** El link personal de un formulario: `{{form_link.<slug_con_guion_bajo>}}`. */
export function formLinkHref(slug: string): string {
  return `{{${formLinkVariable(slug)}}}`;
}

/**
 * Lo que la agenda lee de la URL para dejar los datos cargados (`lib/scheduling/booker/embed-params.ts`). Las variables
 * van dentro de la dirección: el envío del email las adapta a la URL (`mapHrefVariables`). Cada editor ofrece solo las
 * que tiene: el correo de la copia del contrato no tiene teléfono, y un mensaje de WhatsApp no adapta nada a la URL
 * (un nombre con espacios cortaría el link), así que ahí va sin datos.
 */
export type EventPrefillField = "name" | "email" | "phone";
const PREFILL_VARIABLE: Record<EventPrefillField, string> = {
  name: "{{contact.display_name}}",
  email: "{{contact.email}}",
  phone: "{{contact.phone}}",
};

/** El link de una agenda, con los datos de la persona que se pidan. */
export function eventLinkHref(url: string, fields: readonly EventPrefillField[] = []): string {
  if (fields.length === 0) return url;
  const query = fields.map((f) => `${f}=${PREFILL_VARIABLE[f]}`).join("&");
  return `${url}${url.includes("?") ? "&" : "?"}${query}`;
}

const FORM_LINK_ONLY = /^\{\{\s*form_link\.([a-z0-9_]+)\s*\}\}$/i;

export interface SystemLinkDescription {
  kind: "form" | "event";
  label: string;
}

/** Cómo se lee un enlace del sistema en el editor, o null si es una dirección cualquiera. */
export function describeSystemLink(href: string, targets?: SystemLinkTargets | null): SystemLinkDescription | null {
  const value = href.trim();
  const form = FORM_LINK_ONLY.exec(value);
  if (form) {
    const slug = slugFromToken(form[1]);
    const found = targets?.forms.find((f) => f.slug.toLowerCase() === slug);
    return { kind: "form", label: found ? `Link personal a «${found.name}»` : `Link personal al formulario «${slug}»` };
  }
  if (targets) {
    const base = value.split("?")[0];
    const event = targets.events.find((e) => e.url === base);
    if (event) return { kind: "event", label: `Agenda «${event.label}»` };
  }
  return null;
}

const PUBLIC_FORM_PATH = /^\/f\/([a-z0-9][a-z0-9-]*)\/?$/i;

/**
 * El slug de un link PÚBLICO a un formulario (`https://…/f/<slug>?…` o `/f/<slug>`), o null. Sirve para avisar a quien
 * pega ese link a mano: no lleva a la persona, su servicio ni su venta (los ids sueltos en la URL se ignoran); el link
 * personal (`{{form_link.…}}`) sí. Cualquier dominio (cada negocio puede tener el suyo); la query no importa.
 */
export function publicFormSlug(href: string): string | null {
  const value = href.trim();
  if (!value || value.includes("{{")) return null;
  let path: string;
  if (value.startsWith("/")) {
    path = value.split(/[?#]/)[0];
  } else {
    try {
      const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`);
      if (url.protocol !== "https:" && url.protocol !== "http:") return null;
      path = url.pathname;
    } catch {
      return null;
    }
  }
  const match = PUBLIC_FORM_PATH.exec(path);
  return match ? match[1].toLowerCase() : null;
}

/**
 * ¿Esta variable, sola, es una dirección? `form_link.*`, `scheduling.link.*` y todo lo que en su nombre dice que es un
 * link o una URL (`design.link`, `design.pdf_url`, `unsubscribe_url`, `contact.whatsapp_link`). Un id, un nombre o un
 * estado no lo son: un enlace que apunta a `{{service.id}}` sale sin link.
 */
export function isLinkVariable(name: string): boolean {
  const n = name.trim().toLowerCase();
  if (n.startsWith("form_link.") || n.startsWith("scheduling.link.")) return true;
  return /(^|[._])(link|url|pdf_url)$/.test(n) || /_(link|url)$/.test(n);
}

const VARIABLE_ONLY = /^\{\{\s*([\w.-]+)\s*\}\}$/;
const ANCHOR = /<a\b[^>]*?\bhref\s*=\s*(["'])([\s\S]*?)\1[^>]*>([\s\S]*?)<\/a>/gi;
const FORM_LINK_ANYWHERE = /\{\{\s*form_link\.([a-z0-9_]+)\s*\}\}/gi;

export interface LinkProblem {
  /** El texto del enlace (o el token, en un mensaje de texto). */
  text: string;
  reason: "not_a_link" | "form_unavailable";
  detail: string;
}

function plain(html: string): string {
  return html.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

/**
 * Los enlaces que no van a llevar a ningún lado: uno que apunta a una variable que no es una dirección, y uno a un
 * formulario que no está publicado (`publishedSlugs`; sin la lista, ese chequeo no se hace). Sirve para el HTML de un
 * email y para el texto de un mensaje (ahí solo cuentan los `{{form_link…}}`).
 */
export function linkTargetProblems(content: string, publishedSlugs?: ReadonlySet<string> | null): LinkProblem[] {
  const problems: LinkProblem[] = [];
  const seen = new Set<string>();
  const add = (p: LinkProblem) => {
    const key = `${p.reason}:${p.text}:${p.detail}`;
    if (seen.has(key)) return;
    seen.add(key);
    problems.push(p);
  };

  for (const match of content.matchAll(ANCHOR)) {
    const href = match[2].trim();
    const text = plain(match[3]) || href;
    const variable = VARIABLE_ONLY.exec(href);
    if (variable && !isLinkVariable(variable[1])) {
      add({ text, reason: "not_a_link", detail: `{{${variable[1]}}}` });
    }
  }
  if (publishedSlugs) {
    for (const match of content.matchAll(FORM_LINK_ANYWHERE)) {
      const slug = slugFromToken(match[1]);
      if (!publishedSlugs.has(slug)) add({ text: `{{form_link.${match[1].toLowerCase()}}}`, reason: "form_unavailable", detail: slug });
    }
  }
  return problems;
}

/** El mensaje para la persona, con el nombre del paso. */
export function linkProblemMessage(stepLabel: string, problem: LinkProblem): string {
  if (problem.reason === "not_a_link") {
    return `En «${stepLabel}», el enlace «${problem.text}» apunta a ${problem.detail}, que no es una dirección: saldría sin link. Elegí el destino con «Elegir del sistema» o pegá una dirección.`;
  }
  return `En «${stepLabel}», el link al formulario «${problem.detail}» no va a funcionar: ese formulario no existe o no está publicado. Publicalo o elegí otro con «Elegir del sistema».`;
}

/** Los textos de un paso que pueden llevar enlaces: el cuerpo de un email y el texto de cada mensaje. */
export function linkTextsOfNode(node: unknown): string[] {
  if (!node || typeof node !== "object") return [];
  const data = (node as { data?: Record<string, unknown> }).data;
  if (!data || typeof data !== "object") return [];
  const texts: string[] = [];
  if (typeof data.body === "string") texts.push(data.body);
  if (typeof data.text === "string") texts.push(data.text);
  if (Array.isArray(data.messages)) {
    for (const m of data.messages) if (m && typeof m === "object" && typeof (m as { text?: unknown }).text === "string") texts.push((m as { text: string }).text);
  }
  return texts;
}

/** Los problemas de enlaces de todos los pasos de un flujo, ya como mensajes. */
export function linkProblemsForNodes(nodes: unknown[], publishedSlugs?: ReadonlySet<string> | null): string[] {
  const out: string[] = [];
  for (const node of nodes) {
    const texts = linkTextsOfNode(node);
    if (texts.length === 0) continue;
    const data = (node as { data?: Record<string, unknown> }).data ?? {};
    const label = typeof data.label === "string" && data.label.trim() ? data.label.trim() : "un paso";
    for (const text of texts) for (const p of linkTargetProblems(text, publishedSlugs)) out.push(linkProblemMessage(label, p));
  }
  return out;
}

/** ¿Algún paso usa un `{{form_link…}}`? Solo entonces hace falta leer los formularios publicados. */
export function nodesUseFormLinks(nodes: unknown[]): boolean {
  return nodes.some((n) => linkTextsOfNode(n).some((t) => /\{\{\s*form_link\./i.test(t)));
}
