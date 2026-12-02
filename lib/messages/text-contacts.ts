/**
 * Emails y teléfonos dentro del texto de un mensaje, para ofrecer «Guardar en el contacto» en la bandeja.
 *
 * Es conservador a propósito: lo que se detecta se ofrece con un botón (nunca se guarda solo), pero un falso positivo
 * igual molesta. Un teléfono tiene que tener entre 8 y 15 dígitos y se descartan horas («10:30-12:00»), fechas, montos
 * («$ 1.500.000») y números pegados a letras (códigos, ids).
 *
 * Módulo PURO. Corre sobre texto sin links (la bandeja lo aplica a los pedazos de texto de `splitTextLinks`), así que
 * un email o un número dentro de una URL nunca se ofrece. Sin lookbehind en las expresiones regulares: en un Safari
 * viejo es un error de sintaxis y tira abajo la página entera. Unir los `value` da exactamente el texto original.
 */
import { normalizePhone } from "@/lib/phone";

export type ContactDetail =
  | { type: "email"; value: string; normalized: string }
  | {
      type: "phone";
      value: string;
      /** `+<dígitos>` si vino con código de país (+ o 00); `null` si hay que preguntar el país. */
      normalized: string | null;
      needsCountry: boolean;
    };

export type DetailSegment = { type: "text"; value: string } | ContactDetail;

const EMAIL_IN_TEXT = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
/** Empieza con +, ( o un dígito; sigue con dígitos, espacios (también el duro), puntos, guiones o paréntesis. */
const PHONE_IN_TEXT = /\+?\(?\d[\d  ().-]{6,24}\d/g;

const MIN_DIGITS = 8;
const MAX_DIGITS = 15;

/** Lo que pegado antes o después lo vuelve parte de otra cosa (una palabra, un id, una hora, una fecha, un %). */
const GLUED = /[\p{L}\p{N}_:/@%€$₡#]/u;
/** Un monto: el número viene después de un símbolo o una moneda. */
const MONEY_BEFORE = /(?:\$|€|£|₡|\b(?:usd|us\$|crc|ars|mxn|cop|clp|pen|eur|dolares|dólares|pesos|colones))\s*$/i;
/** Lo mismo, con la moneda después. */
const MONEY_AFTER = /^\s*(?:usd|crc|ars|mxn|cop|clp|pen|eur|dolares|dólares|pesos|colones|k\b|mil\b|millones)/i;
/** 2026-12-02, 02/12/2026, 02.12.2026, 02-12-26. */
const DATE_LIKE = /^(?:\d{4}[.-]\d{1,2}[.-]\d{1,2}|\d{1,2}[.-]\d{1,2}[.-]\d{2,4})$/;
/** 10.000.000 o 1,500,000: un número con separador de miles. */
const THOUSANDS = /^\d{1,3}(?:[.,]\d{3})+$/;

function countDigits(value: string): number {
  return value.replace(/\D/g, "").length;
}

/** Le saca un paréntesis de cierre que no abre nada adentro del número («(llamame al 8888 8888)»). */
function trimUnbalanced(value: string): string {
  let out = value;
  while (out.endsWith(")") && (out.match(/\(/g)?.length ?? 0) < (out.match(/\)/g)?.length ?? 0)) out = out.slice(0, -1);
  while (out.startsWith("(") && (out.match(/\(/g)?.length ?? 0) > (out.match(/\)/g)?.length ?? 0)) out = out.slice(1);
  return out.replace(/[\s.(-]+$/u, "");
}

function phoneDetail(raw: string, before: string, after: string): ContactDetail | null {
  const value = raw;
  const digits = countDigits(value);
  if (digits < MIN_DIGITS || digits > MAX_DIGITS) return null;
  const prev = before.slice(-1);
  const next = after.slice(0, 1);
  if ((prev && GLUED.test(prev)) || (next && GLUED.test(next))) return null;
  // «1.500.000.» o «12.30.» pegados a otro número con punto o coma: no es un teléfono.
  if (/[.,]$/.test(before) && /\d/.test(before.slice(-2, -1))) return null;
  if (/^[.,]\d/.test(after)) return null;
  if (MONEY_BEFORE.test(before) || MONEY_AFTER.test(after)) return null;
  const compact = value.replace(/[\s ]/g, "");
  if (DATE_LIKE.test(compact) || THOUSANDS.test(compact)) return null;

  const international = /^\+|^00/.test(compact.replace(/^\(/, ""));
  if (international) {
    const normalized = normalizePhone(value);
    if (!normalized) return null;
    return { type: "phone", value, normalized, needsCountry: false };
  }
  return { type: "phone", value, normalized: null, needsCountry: true };
}

function pushText(out: DetailSegment[], value: string) {
  if (!value) return;
  const last = out[out.length - 1];
  if (last && last.type === "text") last.value += value;
  else out.push({ type: "text", value });
}

function splitPhones(text: string, out: DetailSegment[]) {
  let cursor = 0;
  for (const found of text.matchAll(PHONE_IN_TEXT)) {
    const start = found.index;
    const raw = trimUnbalanced(found[0]);
    const end = start + raw.length;
    const detail = phoneDetail(raw, text.slice(0, start), text.slice(end));
    if (!detail) continue;
    pushText(out, text.slice(cursor, start));
    out.push(detail);
    cursor = end;
  }
  pushText(out, text.slice(cursor));
}

/** Parte un texto (sin links) en pedazos de texto, emails y teléfonos. */
export function splitContactDetails(text: string | null | undefined): DetailSegment[] {
  if (typeof text !== "string" || text === "") return [];
  const out: DetailSegment[] = [];
  let cursor = 0;
  for (const found of text.matchAll(EMAIL_IN_TEXT)) {
    const start = found.index;
    const value = found[0].replace(/\.+$/, "");
    const prev = start > 0 ? text[start - 1] : "";
    // «mailto:x@y.com» o un email pegado a otra palabra rara: se deja como texto.
    if (prev && /[\p{L}\p{N}_/:@]/u.test(prev)) continue;
    splitPhones(text.slice(cursor, start), out);
    out.push({ type: "email", value, normalized: value.toLowerCase() });
    cursor = start + value.length;
  }
  splitPhones(text.slice(cursor), out);
  return out;
}

/** Solo los datos detectados, sin el texto alrededor. */
export function findContactDetails(text: string | null | undefined): ContactDetail[] {
  return splitContactDetails(text).filter((s): s is ContactDetail => s.type !== "text");
}
