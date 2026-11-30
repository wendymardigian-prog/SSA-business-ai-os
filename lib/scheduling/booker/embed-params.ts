// Adaptado de Cal.diy (https://github.com/calcom/cal.diy), MIT License, Copyright (c) 2020-present Cal.com, Inc.
/**
 * Parámetros de la URL del booker (F25, F29, F39): tema, color, precarga,
 * UTM y modo embed, validados. Adaptado de `Booker/utils/query-param.ts` y
 * de la lectura de config del embed de Cal.diy.
 *
 * Todo lo que llega por la URL es entrada no confiable: valores fuera de
 * lista se ignoran y los textos se recortan.
 */
import { IDENTIFIER_RE } from "../identifier";
import { isValidDateString } from "../time/date-string";
import { isValidTimeZone } from "@/lib/timezone";
import { ATTRIBUTION_KEYS } from "@/lib/attribution/keys";

export type BookerTheme = "light" | "dark" | "auto";
export const BOOKER_THEMES: BookerTheme[] = ["light", "dark", "auto"];

export const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;
export type UtmKey = (typeof UTM_KEYS)[number];
/** `ttclid` (TikTok) y `li_fat_id` (LinkedIn) se suman en Agenda v2. */
export const CLICK_ID_KEYS = ["fbclid", "gclid", "ttclid", "li_fat_id"] as const;
export type ClickIdKey = (typeof CLICK_ID_KEYS)[number];

/**
 * Las claves de atribucion que la agenda lee ADEMAS de las cinco UTM y los cuatro ids de clic de siempre:
 * `utm_id`, los ids de clic de las demas plataformas, los ids de anuncio (`ad_id`, `adset_id`, `campaign_id`,
 * `placement`) y las cookies de Meta/Google si llegaran. Salen de `lib/attribution/keys.ts` (la unica lista):
 * sumar una clave ahi la suma aca. Sumar claves NO rompe ninguna URL ya publicada (Extra L, F16).
 */
const OLD_ATTRIBUTION_KEYS = new Set<string>([...UTM_KEYS, ...CLICK_ID_KEYS]);
export const EXTRA_ATTRIBUTION_KEYS: readonly string[] = ATTRIBUTION_KEYS.filter((key) => !OLD_ATTRIBUTION_KEYS.has(key));

export const HEX_COLOR_RE = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;

const MAX_TEXT = 500;

/** Claves con significado propio: no se leen como precarga de preguntas. */
export const RESERVED_PARAMS = new Set<string>([
  "embed",
  "theme",
  "color",
  "layout",
  "hideEventTypeDetails",
  "tz",
  "timezone",
  "date",
  "month",
  "slot",
  "rescheduleUid",
  "website",
  // El embed manda la URL de la página donde vive (lib/embed/url.ts) con este
  // nombre. Antes no estaba acá: pasaba el filtro de identificador y quedaba
  // precargada como respuesta de la reserva en vez de leerse como la landing
  // page (Agenda v2).
  "referrer",
  // La atribucion que manda el script del embed (`attr`) y todas las claves de
  // `lib/attribution/keys.ts`: tampoco se leen como respuestas de la reserva.
  "attr",
  // El número de respuesta de un formulario que trajo a la persona (00540): une la reunión con esa
  // respuesta. No es una pregunta de la reserva.
  "rid",
  ...UTM_KEYS,
  ...CLICK_ID_KEYS,
  ...EXTRA_ATTRIBUTION_KEYS,
]);

export interface EmbedParams {
  embed: boolean;
  theme: BookerTheme;
  /** `#rrggbb` en minúsculas, o null si no vino o no es válido. */
  color: string | null;
  hideEventTypeDetails: boolean;
  timezone: string | null;
  date: string | null;
  month: string | null;
  prefill: {
    name?: string;
    email?: string;
    phone?: string;
    /** Otras preguntas por identificador. */
    answers: Record<string, string>;
  };
  utm: Partial<Record<UtmKey, string>>;
  clickIds: Partial<Record<ClickIdKey, string>>;
  /** Las demas claves de atribucion de la URL (utm_id, ad_id, adset_id, campaign_id, gbraid…), Extra L F16. */
  attribution: Record<string, string>;
  /**
   * El paso del camino del cliente que se agenda (Servicios A2, F125): el boton del portal lo manda en `?svc_item=`.
   * Solo un uuid; viaja dentro de la atribucion hasta `bookings.utm.svc_item` y el trigger de la base completa ESE
   * paso (si es del mismo contacto). `create_booking` no cambia.
   */
  svcItem: string | null;
  /**
   * El número de respuesta del formulario que trajo a la persona (`?rid=`, 00540). Solo dígitos; el servidor une la
   * reunión con esa respuesta solo si es del mismo contacto (`lib/forms/booking-link.ts`).
   */
  rid: string | null;
  /**
   * Lo que mando el script del embed con la atribucion y las cookies de la web que lo contiene
   * (`lib/attribution/embed-attr.ts`), todavia codificado. Se decodifica y re-sanea en `bookingAttribution`.
   */
  attr: string | null;
  /**
   * La página donde vive el embed (su propio `location.href`, Agenda v2): el
   * embed la manda como `referrer` (lib/embed/url.ts); acá se lee con su
   * nombre real, validada como URL http(s). En la página pública directa
   * siempre es null: ahí la landing page es la propia página de reserva, que
   * ya se sabe sin necesidad de un parámetro.
   */
  landingPage: string | null;
}

/** Una URL http(s) válida, o null. Recortada a 500 caracteres. */
function safeUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString().slice(0, MAX_TEXT);
  } catch {
    return null;
  }
}

export type ParamsSource = URLSearchParams | Record<string, string | string[] | undefined>;

function first(source: ParamsSource, key: string): string | null {
  const raw = source instanceof URLSearchParams ? source.get(key) : source[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed.slice(0, MAX_TEXT) : null;
}

function keys(source: ParamsSource): string[] {
  return source instanceof URLSearchParams ? [...new Set(source.keys())] : Object.keys(source);
}

/** `#AA00FF` o `aa00ff` → `#aa00ff`; `abc` → `#aabbcc`; inválido → null. */
export function normalizeHexColor(value: string | null | undefined): string | null {
  if (!value) return null;
  const m = HEX_COLOR_RE.exec(value.trim());
  if (!m) return null;
  let hex = m[1].toLowerCase();
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  return `#${hex}`;
}

export function isTruthyParam(value: string | null): boolean {
  return value === "1" || value === "true" || value === "yes";
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** `rid` solo si son dígitos (hasta 18): cualquier otra cosa se descarta. */
export function ridParam(value: string | null | undefined): string | null {
  return value && /^[1-9][0-9]{0,17}$/.test(value.trim()) ? value.trim() : null;
}

/** `svc_item` solo si es un uuid (en minusculas); cualquier otra cosa se descarta. */
export function svcItemParam(value: string | null | undefined): string | null {
  return value && UUID_RE.test(value) ? value.toLowerCase() : null;
}

export function parseEmbedParams(source: ParamsSource): EmbedParams {
  const themeRaw = first(source, "theme");
  const theme = (BOOKER_THEMES as string[]).includes(themeRaw ?? "") ? (themeRaw as BookerTheme) : "auto";

  const tzRaw = first(source, "tz") ?? first(source, "timezone");
  const timezone = tzRaw && isValidTimeZone(tzRaw) ? tzRaw : null;

  const dateRaw = first(source, "date");
  const monthRaw = first(source, "month");

  const utm: Partial<Record<UtmKey, string>> = {};
  for (const k of UTM_KEYS) {
    const v = first(source, k);
    if (v) utm[k] = v;
  }
  const clickIds: Partial<Record<ClickIdKey, string>> = {};
  for (const k of CLICK_ID_KEYS) {
    const v = first(source, k);
    if (v) clickIds[k] = v;
  }

  const attribution: Record<string, string> = {};
  for (const k of EXTRA_ATTRIBUTION_KEYS) {
    const v = first(source, k);
    if (v) attribution[k] = v;
  }

  const answers: Record<string, string> = {};
  for (const k of keys(source)) {
    if (RESERVED_PARAMS.has(k) || k === "name" || k === "email" || k === "phone") continue;
    if (!IDENTIFIER_RE.test(k)) continue;
    const v = first(source, k);
    if (v) answers[k] = v;
  }

  const prefill: EmbedParams["prefill"] = { answers };
  const name = first(source, "name");
  const email = first(source, "email");
  const phone = first(source, "phone");
  if (name) prefill.name = name;
  if (email) prefill.email = email;
  if (phone) prefill.phone = phone;

  return {
    embed: isTruthyParam(first(source, "embed")),
    theme,
    color: normalizeHexColor(first(source, "color")),
    hideEventTypeDetails: isTruthyParam(first(source, "hideEventTypeDetails")),
    timezone,
    date: dateRaw && isValidDateString(dateRaw) ? dateRaw : null,
    month: monthRaw && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthRaw) ? monthRaw : null,
    prefill,
    utm,
    clickIds,
    attribution,
    svcItem: svcItemParam(first(source, "svc_item")),
    rid: ridParam(first(source, "rid")),
    attr: first(source, "attr"),
    landingPage: safeUrl(first(source, "referrer")),
  };
}
