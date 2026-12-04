// @plantilla-quitar(servicios)
/**
 * Qué pide la plantilla del servicio según el tipo de producto (00548). Puro: la pestaña Servicio solo lo compone.
 *
 *  - Programa, Mentoría, Curso, Servicio (`duration`): fecha de inicio a elegir; «si vuelve a comprar» con extender.
 *  - Evento (`event`): la fecha del evento, fija (00547); sin fecha cargada, se elige y se avisa. Sin «extender el
 *    anterior» (un evento no se alarga con otra compra).
 *  - Producto (`none`): no tiene duración: empieza el día que se crea y no se extiende.
 */
import { variantTiming } from "@/lib/catalog/products";
import { startRuleView, type StartRuleView } from "./service-start";

export type TemplateStartField = StartRuleView | { kind: "on_create" };

export interface TemplateFields {
  start: TemplateStartField;
  /** Las opciones de «Si vuelve a comprar». */
  renewalOptions: Array<"new_linked" | "extend" | "ask">;
  /** «Dura 3 meses», «Sin vencimiento» o null (un producto no dura). */
  durationText: string | null;
}

const UNIT: Record<string, [string, string]> = { days: ["día", "días"], weeks: ["semana", "semanas"], months: ["mes", "meses"] };

export function durationText(durationType: string | null | undefined, durationValue: number | null | undefined): string | null {
  if (durationType === "lifetime") return "Sin vencimiento";
  const u = durationType ? UNIT[durationType] : undefined;
  if (!u || !durationValue || durationValue < 1) return null;
  return `Dura ${durationValue} ${durationValue === 1 ? u[0] : u[1]}`;
}

export function templateFieldsFor(
  productType: string | null | undefined,
  variant: { eventDate?: string | null; durationType?: string | null; durationValue?: number | null },
): TemplateFields {
  const timing = variantTiming(productType ?? "producto");
  if (timing === "none") return { start: { kind: "on_create" }, renewalOptions: ["new_linked", "ask"], durationText: null };
  return {
    start: startRuleView(productType, variant.eventDate),
    renewalOptions: timing === "event" ? ["new_linked", "ask"] : ["new_linked", "extend", "ask"],
    durationText: durationText(variant.durationType, variant.durationValue),
  };
}
