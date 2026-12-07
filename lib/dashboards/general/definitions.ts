/**
 * Dashboard General: qué cuenta como qué, en UN solo lugar.
 *
 * Las pantallas, los paneles de detalle y los gráficos llaman a estas reglas;
 * nadie arma la suya. Puro: lo prueba `definitions.test.ts`.
 */

import { touchChannel } from "@/lib/attribution/channel";

// ── Reuniones ───────────────────────────────────────────────────────────────

/**
 * Lo que saca a una persona del calendario del closer, en el orden en que se
 * muestra. «En triaje» son las dos primeras (no califica / no contesta).
 */
export const CANCEL_REASONS = [
  { status: "cancelled_not_qualified", label: "Cancelada – no califica", triage: true },
  { status: "cancelled_no_response", label: "Cancelada – no contesta", triage: true },
  { status: "rescheduled", label: "Reagenda", triage: false },
  { status: "cancelled_other", label: "Cancelada", triage: false },
] as const;

const CANCEL_SET = new Set<string>(CANCEL_REASONS.map((r) => r.status));

/** Confirmada = no se canceló ni se reagendó (sigue en el calendario o ya tuvo resultado). */
export function isConfirmedBooking(status: string): boolean {
  return !CANCEL_SET.has(status);
}

/** Asistida = la reunión tiene un resultado cargado. «No se presentó» no cuenta. */
export function isAttendedBooking(statusGroup: string): boolean {
  return statusGroup === "outcome";
}

// ── Ventas ──────────────────────────────────────────────────────────────────

/** Una venta que no cuenta como cierre: anulada, reembolsada o sin el primer pago. */
const NOT_A_CLOSE = new Set(["cancelled", "refunded", "pending_payment"]);

export function isClose(status: string): boolean {
  return !NOT_A_CLOSE.has(status);
}

/** Reserva o venta cargada que todavía no tiene su primer pago: se muestra aparte. */
export function isAwaitingFirstPayment(status: string): boolean {
  return status === "pending_payment";
}

// ── Pagos ───────────────────────────────────────────────────────────────────

/** Moroso: marcado así por el barrido, o programado con la fecha ya pasada. */
export function isOverdue(status: string, dueDate: string | null, today: string): boolean {
  if (status === "overdue") return true;
  return status === "scheduled" && dueDate !== null && dueDate < today;
}

/** Por cobrar: todo lo que todavía no entró (morosos incluidos). */
export function isReceivable(status: string): boolean {
  return status === "overdue" || status === "scheduled";
}

// ── Fuente ──────────────────────────────────────────────────────────────────

export const NO_SOURCE = "Sin fuente";
export const OTHER_SOURCES = "Otras fuentes";

export interface FirstTouchLike {
  source: string | null;
  medium: string | null;
  origin: string | null;
  hasAd: boolean;
  hasContent: boolean;
}

const META = new Set(["meta", "metaads", "meta-ads", "meta_ads", "facebook_ads", "fb_ads", "facebook-ads"]);
const NETWORK_NAMES: Record<string, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  threads: "Threads",
  twitter: "X",
  x: "X",
};

/**
 * El nombre de la primera fuente de un contacto, en lenguaje claro. Agrupa lo
 * que es lo mismo para el negocio (Meta con o sin id de anuncio, los
 * importados), y deja el nombre que vino para lo demás.
 */
export function sourceLabel(t: FirstTouchLike | null): string {
  if (!t || (!t.source && !t.medium && !t.origin)) return NO_SOURCE;
  const source = t.source?.trim().toLowerCase() ?? null;
  const medium = t.medium?.trim().toLowerCase() ?? null;
  const origin = t.origin?.trim().toLowerCase() ?? null;

  if (source && META.has(source)) return "Meta Ads";
  if (source === "google" && (t.hasAd || medium === "cpc")) return "Google Ads";

  const channel = touchChannel({
    source,
    medium,
    origin,
    ad_id: t.hasAd ? "x" : null,
    social_post_id: t.hasContent ? "x" : null,
  });

  if (channel === "paid") {
    if (source && ["instagram", "facebook"].includes(source)) return "Meta Ads";
    if (source === "tiktok") return "TikTok Ads";
    return "Pauta (otras)";
  }
  if (channel === "referral") return "Referidos";
  if (source === "whatsapp") return "WhatsApp";
  if (origin === "import" || medium === "import") return "Importados";
  if (source && NETWORK_NAMES[source]) return `${NETWORK_NAMES[source]} orgánico`;
  if (origin === "form" || origin === "booking" || source === "web") return "Web";
  if (!source) return NO_SOURCE;
  return source.charAt(0).toUpperCase() + source.slice(1);
}

/** Lee la primera fuente tal como la guarda `contacts.attribution.first_touch`. */
export function firstTouchFromJson(raw: unknown): FirstTouchLike | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const j = raw as Record<string, unknown>;
  const str = (k: string) => (typeof j[k] === "string" && (j[k] as string).trim() ? (j[k] as string) : null);
  return {
    source: str("source"),
    medium: str("medium"),
    origin: str("origin"),
    hasAd: ["ad_id", "adset_id", "campaign_id", "gclid", "ttclid", "li_fat_id", "ctwa_clid"].some((k) => str(k) !== null),
    hasContent: str("social_post_id") !== null || str("content_post_id") !== null,
  };
}

// ── Cuentas ─────────────────────────────────────────────────────────────────

/** Un cociente, o null si no hay base (se muestra «—», nunca 0). */
export function ratio(num: number, den: number): number | null {
  return den > 0 ? num / den : null;
}

/** Variación contra el período anterior, o null si no hay con qué comparar. */
export function change(now: number, before: number | null): number | null {
  if (before === null || before === 0) return null;
  return (now - before) / before;
}
