/**
 * «Guardar en el contacto» un email o teléfono que llegó por el chat: en qué campo puede ir y qué opciones se ofrecen.
 *
 * Nunca se pisa nada sin que alguien lo elija: si el campo principal está vacío va ahí; si ya tiene otro valor se ofrece
 * reemplazarlo o guardarlo como secundario (email secundario; para el teléfono, el campo WhatsApp). Si el dato ya está
 * guardado en cualquiera de los dos, no se ofrece nada. Módulo PURO.
 */
import { normalizePhone } from "@/lib/phone";

export type DetailKind = "email" | "phone";
export type DetailField = "email" | "secondary_email" | "phone" | "whatsapp_phone";

export interface ContactDetailValues {
  email?: string | null;
  secondary_email?: string | null;
  phone?: string | null;
  whatsapp_phone?: string | null;
}

export type DetailSaveOption = { field: DetailField; label: string };
export type DetailSavePlan = { kind: "already_saved"; field: DetailField } | { kind: "options"; options: DetailSaveOption[] };

const FIELDS: Record<DetailKind, { main: DetailField; secondary: DetailField; secondaryLabel: string }> = {
  email: { main: "email", secondary: "secondary_email", secondaryLabel: "Guardar como email secundario" },
  phone: { main: "phone", secondary: "whatsapp_phone", secondaryLabel: "Guardar como WhatsApp" },
};

function same(kind: DetailKind, a: string | null | undefined, b: string): boolean {
  if (!a) return false;
  if (kind === "email") return a.trim().toLowerCase() === b.trim().toLowerCase();
  const left = normalizePhone(a);
  return !!left && left === normalizePhone(b);
}

export function detailSaveOptions(kind: DetailKind, value: string, current: ContactDetailValues): DetailSavePlan {
  const { main, secondary, secondaryLabel } = FIELDS[kind];
  if (same(kind, current[main], value)) return { kind: "already_saved", field: main };
  if (same(kind, current[secondary], value)) return { kind: "already_saved", field: secondary };

  if (!current[main]) return { kind: "options", options: [{ field: main, label: "Guardar en el contacto" }] };
  return {
    kind: "options",
    options: [
      { field: secondary, label: current[secondary] ? `${secondaryLabel} (reemplaza el actual)` : secondaryLabel },
      { field: main, label: "Reemplazar el principal" },
    ],
  };
}

/** Cómo se llama cada campo en la ficha, para el aviso de «Ya está guardado». */
export const DETAIL_FIELD_LABELS: Record<DetailField, string> = {
  email: "Email",
  secondary_email: "Email secundario",
  phone: "Teléfono",
  whatsapp_phone: "WhatsApp",
};

const sinAcentos = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

/**
 * El país con el que arranca el selector cuando el teléfono vino sin código: el del teléfono que ya tiene el contacto,
 * si no el país de la ficha (código o nombre), si no el de su zona horaria. `undefined` = el del selector por defecto.
 */
export function defaultPhoneCountryFor(
  contact: { phone?: string | null; whatsapp_phone?: string | null; country?: string | null; timezone?: string | null },
  helpers: {
    countryOfPhone: (phone: string) => string | null;
    countries: ReadonlyArray<{ code: string; label: string }>;
    countryFromTimezone: (tz: string | null | undefined) => string | undefined;
  },
): string | undefined {
  for (const phone of [contact.phone, contact.whatsapp_phone]) {
    const code = phone ? helpers.countryOfPhone(phone) : null;
    if (code && helpers.countries.some((c) => c.code === code)) return code;
  }
  if (contact.country) {
    const wanted = sinAcentos(contact.country);
    const found = helpers.countries.find((c) => c.code.toLowerCase() === wanted || sinAcentos(c.label) === wanted);
    if (found) return found.code;
  }
  return helpers.countryFromTimezone(contact.timezone);
}
