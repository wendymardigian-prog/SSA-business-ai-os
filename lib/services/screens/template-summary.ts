// @plantilla-quitar(servicios)
/**
 * La plantilla del servicio de una variante, para confirmarla en el modal «Crear servicio» (00548). Puro.
 * Dice con qué se va a crear: la fecha de inicio propuesta según la regla, quién va a quedar a cargo y el resto.
 */
import { hasManualTemplate, serviceMode } from "../settings";

export type StartRule = "payment_date" | "sale_date" | "manual";

export interface VariantTemplate {
  mode: "create" | "extend" | "none";
  /** Si hay plantilla (siempre en create; en none, si se configuró). */
  configured: boolean;
  startRule: StartRule;
  /** «Reparto entre Ana y Beto», «Siempre Ana», «La del servicio anterior», «Según condiciones». */
  ownerText: string | null;
  /** «Rojo con 15 días de atraso», «Corta los accesos a los 20 días de mora». */
  extras: string[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function listNames(ids: string[], names: Map<string, string>): string {
  const n = ids.map((id) => names.get(id) ?? "alguien del equipo");
  return n.length <= 1 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} y ${n[n.length - 1]}`;
}

export function variantTemplate(settings: unknown, members: Array<{ id: string; name: string }>): VariantTemplate {
  const s = isObj(settings) ? settings : {};
  const mode = serviceMode(s);
  const names = new Map(members.map((m) => [m.id, m.name]));
  const owner = isObj(s.owner) ? s.owner : null;
  let ownerText: string | null = null;
  if (owner) {
    const ids = Array.isArray(owner.members) ? (owner.members as string[]) : [];
    if (owner.mode === "fixed" && typeof owner.user_id === "string") ownerText = `Siempre ${names.get(owner.user_id) ?? "la misma persona"}`;
    else if (owner.mode === "round_robin" && ids.length) ownerText = `Reparto entre ${listNames(ids, names)}`;
    else if (owner.mode === "previous") ownerText = "La persona del servicio anterior";
    else if (owner.mode === "conditions") ownerText = "Según condiciones";
  }
  const extras: string[] = [];
  const light = isObj(s.light) ? s.light : null;
  if (light && typeof light.overdue_red_days === "number") extras.push(`Semáforo en rojo con ${light.overdue_red_days} días de atraso en un pago`);
  const cut = isObj(s.overdue_cut) ? s.overdue_cut : null;
  if (cut?.enabled === true && typeof cut.days === "number") extras.push(`Corta los accesos a los ${cut.days} días de mora`);
  if (Array.isArray(s.closes_variant_ids) && s.closes_variant_ids.length) extras.push("Cierra el servicio activo de otra variante (ver la plantilla)");
  const start = s.start === "sale_date" || s.start === "manual" ? s.start : "payment_date";
  return { mode, configured: mode === "create" || hasManualTemplate(s), startRule: start, ownerText, extras };
}

export const START_RULE_TEXT: Record<StartRule, string> = {
  payment_date: "La fecha del pago",
  sale_date: "La fecha de la venta",
  manual: "La elige una persona",
};

/**
 * La fecha de inicio que propone el modal. Un Evento con fecha la impone (00547); si no, la regla de la plantilla con
 * los datos de la venta elegida; sin venta (o sin el dato), hoy en la zona del negocio.
 */
export function proposedStart(input: {
  eventDate: string | null;
  startRule: StartRule;
  sale: { saleDate: string; serviceStartsAt: string | null; lastPaidOn: string | null } | null;
  today: string;
}): string {
  if (input.eventDate) return input.eventDate;
  const sale = input.sale;
  if (!sale) return input.today;
  if (input.startRule === "payment_date") return sale.lastPaidOn ?? input.today;
  if (input.startRule === "sale_date") return sale.serviceStartsAt ?? sale.saleDate;
  return input.today;
}
