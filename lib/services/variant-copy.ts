// @plantilla-quitar(servicios)
/**
 * Qué se copia de Servicios al duplicar una variante.
 *
 * La configuración de Servicios de una variante vive en tres columnas (00332): el camino del cliente
 * (`journey_template`), si se crea el servicio al cobrarse (`service_settings`) y lo del portal
 * (`portal_settings`). Un INSERT con la sesión las deja en su default (guardia SV003), así que «Duplicar»
 * las copia después con `app_servicio.svc_copy_variant_setup`, la misma función de «Copiar de otra variante».
 *
 * Esa función mira los permisos adentro; acá se miran ANTES de crear la copia para no dejar una variante
 * a medias que se pueda vender sin su servicio (decisión de producto).
 */

export type VariantSetupPart = "journey" | "service" | "portal";

export interface VariantSetupRow {
  journey_template?: unknown;
  service_settings?: unknown;
  portal_settings?: unknown;
}

function isObject(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === "object" && !Array.isArray(x);
}

/** Las partes que tienen algo configurado (en el orden en que las copia la función). */
export function variantSetupParts(row: VariantSetupRow | null | undefined): VariantSetupPart[] {
  if (!row) return [];
  const parts: VariantSetupPart[] = [];
  const phases = isObject(row.journey_template) ? row.journey_template.phases : null;
  if (Array.isArray(phases) && phases.length > 0) parts.push("journey");
  const mode = isObject(row.service_settings) ? row.service_settings.mode : null;
  if (mode === "create" || mode === "extend") parts.push("service");
  if (isObject(row.portal_settings) && Object.keys(row.portal_settings).length > 0) parts.push("portal");
  return parts;
}

/** Las claves que pide copiar cada parte (las mismas que exige `svc_copy_variant_setup`). */
export function copyPermissionKeys(parts: readonly VariantSetupPart[]): string[] {
  const keys: string[] = [];
  if (parts.includes("journey") || parts.includes("service")) keys.push("services.configure");
  if (parts.includes("portal")) keys.push("portal.sections", "portal.access_rules");
  return keys;
}

/** `null` si la persona puede copiar todo; si no, el mensaje para mostrar. */
export function missingCopyPermission(parts: readonly VariantSetupPart[], can: (key: string) => boolean): string | null {
  const missing = copyPermissionKeys(parts).filter((k) => !can(k));
  if (missing.length === 0) return null;
  const what = missing.includes("services.configure") ? "configurar Servicios" : "configurar el portal";
  return `Esta variante tiene servicio, camino o portal configurados. Para duplicarla con todo eso necesitás permiso para ${what}: pedíselo a un Admin.`;
}

export const COPY_SETUP_WARNING =
  "Se creó la copia, pero no pude copiar su servicio, camino y portal. Completalos desde la copia con «Copiar de otra variante».";
