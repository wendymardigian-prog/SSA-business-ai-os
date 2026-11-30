/**
 * El link de «Llevar a otra página». PURO: lo usan el envío (en el servidor) y el editor
 * («Así queda el link» y «Probar caminos»), así lo que se ve es exactamente lo que se arma.
 *
 * Reglas que no se discuten:
 *  - Cada valor va codificado con `encodeURIComponent` (`@` → `%40`, espacio → `%20`, `€` → `%E2%82%AC`).
 *  - Un parámetro con valor vacío NO se pone (tampoco uno de la dirección que solo tenía una variable vacía).
 *  - Nunca quedan llaves sin rellenar: una variable desconocida o vacía se vacía.
 *  - Con un evento de la agenda, `rid` = número de respuesta va SIEMPRE al final y una fila `rid` puesta a mano se
 *    ignora (la pone el sistema para unir la reunión con la respuesta).
 *  - Lo que no termina siendo una dirección http(s) válida devuelve `null` (el envío cae al final por defecto).
 */
import { safeHttp, substituteVariables, variableText, type LinkParam, type SuccessContext } from "./success";

/** Una clave de parámetro: letras, números, `_`, `.` y `-` (la agenda entiende `[a-z][a-z0-9_]*`). */
export const PARAM_KEY_RE = /^[A-Za-z0-9_.-]{1,40}$/;

/** La clave que pone el sistema con destino evento. */
export const RID_KEY = "rid";

const HAS_TOKEN_RE = /\{\{[^{}]*\}\}/;

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text.replace(/\+/g, " "));
  } catch {
    return text;
  }
}

function splitBase(base: string): { path: string; query: string; hash: string } {
  const hashAt = base.indexOf("#");
  const hash = hashAt >= 0 ? base.slice(hashAt) : "";
  const rest = hashAt >= 0 ? base.slice(0, hashAt) : base;
  const queryAt = rest.indexOf("?");
  return queryAt >= 0 ? { path: rest.slice(0, queryAt), query: rest.slice(queryAt + 1), hash } : { path: rest, query: "", hash };
}

/** El valor de un parámetro en texto (sin codificar). */
export function paramValueText(param: LinkParam, ctx: SuccessContext): string {
  return param.value.kind === "var" ? variableText(param.value.path, ctx) : param.value.text;
}

/** ¿Esta fila se puede usar? (clave válida y, con evento, que no sea `rid`). */
export function usableParam(param: LinkParam, isEvent: boolean): boolean {
  const key = param.key.trim();
  if (!PARAM_KEY_RE.test(key)) return false;
  return !(isEvent && key === RID_KEY);
}

export interface BuildLinkOptions {
  /** Destino evento: suma `rid` al final. */
  isEvent?: boolean;
  /** El número de respuesta para `rid` (texto). Sin número, no se pone. */
  rid?: string | null;
}

/** El link final, ya codificado. `null` si no queda una dirección http(s) válida. */
export function buildPageUrl(base: string, params: LinkParam[], ctx: SuccessContext, options: BuildLinkOptions = {}): string | null {
  const { path, query, hash } = splitBase(base.trim());
  const encode = encodeURIComponent;

  const ownKeys = new Set<string>();
  const added: string[] = [];
  for (const param of params) {
    if (!usableParam(param, options.isEvent === true)) continue;
    const key = param.key.trim();
    const value = paramValueText(param, ctx);
    if (value.trim() === "") continue;
    ownKeys.add(key);
    added.push(`${encode(key)}=${encode(value)}`);
  }
  if (options.isEvent) ownKeys.add(RID_KEY);

  // Lo que ya traía la dirección: se conserva salvo lo que repiten las filas, y una variable vacía saca su parámetro.
  const kept: string[] = [];
  for (const pair of query.split("&")) {
    if (!pair) continue;
    const eq = pair.indexOf("=");
    const rawKey = eq >= 0 ? pair.slice(0, eq) : pair;
    const rawValue = eq >= 0 ? pair.slice(eq + 1) : "";
    if (ownKeys.has(safeDecode(rawKey))) continue;
    if (eq < 0) {
      kept.push(substituteVariables(rawKey, ctx, encode));
      continue;
    }
    const value = substituteVariables(rawValue, ctx, encode);
    if (HAS_TOKEN_RE.test(rawValue) && value === "") continue;
    kept.push(`${substituteVariables(rawKey, ctx, encode)}=${value}`);
  }

  const pairs = [...kept, ...added];
  if (options.isEvent && options.rid) pairs.push(`${RID_KEY}=${encode(options.rid)}`);

  const resolvedPath = substituteVariables(path, ctx, encode);
  const resolvedHash = hash ? substituteVariables(hash, ctx, encode) : "";
  const url = `${resolvedPath}${pairs.length > 0 ? `?${pairs.join("&")}` : ""}${resolvedHash === "#" ? "" : resolvedHash}`;
  if (HAS_TOKEN_RE.test(url)) return null;
  return safeHttp(url);
}

// ── Para el editor: «Así queda el link» con las variables ────────────────────

export interface LinkSegment {
  text: string;
  /** Una variable (se pinta destacada). */
  variable: boolean;
}

/**
 * El link con las variables a la vista (`{Email}`), en trozos para pintar destacadas las variables. Las filas
 * inválidas o vacías no aparecen; con evento, `rid` va al final.
 */
export function linkTemplateSegments(
  base: string,
  params: LinkParam[],
  labelOf: (path: string) => string,
  options: { isEvent?: boolean } = {},
): LinkSegment[] {
  const out: LinkSegment[] = [];
  const pushText = (text: string) => {
    if (!text) return;
    const last = out[out.length - 1];
    if (last && !last.variable) last.text += text;
    else out.push({ text, variable: false });
  };
  // La dirección, con sus `{{…}}` como variables.
  const trimmed = base.trim();
  let cursor = 0;
  for (const match of trimmed.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)) {
    pushText(trimmed.slice(cursor, match.index));
    out.push({ text: `{${labelOf(match[1])}}`, variable: true });
    cursor = (match.index ?? 0) + match[0].length;
  }
  pushText(trimmed.slice(cursor));

  let first = !trimmed.includes("?");
  const sep = () => {
    const s = first ? "?" : "&";
    first = false;
    return s;
  };
  for (const param of params) {
    if (!usableParam(param, options.isEvent === true)) continue;
    if (param.value.kind === "text" && param.value.text.trim() === "") continue;
    pushText(`${sep()}${encodeURIComponent(param.key.trim())}=`);
    if (param.value.kind === "var") out.push({ text: `{${labelOf(param.value.path)}}`, variable: true });
    else pushText(encodeURIComponent(param.value.text));
  }
  if (options.isEvent) {
    pushText(`${sep()}${RID_KEY}=`);
    out.push({ text: `{${labelOf("response.number")}}`, variable: true });
  }
  return out;
}
