/**
 * Cuando un mensaje de WhatsApp llega TARDE y desde donde se recupera lo que falta
 * al reconectar un numero.
 *
 * Es PURO. Lo usan el receptor (`app/api/webhooks/evolution`) y la recuperacion del
 * hueco (`./gap-sync.ts`).
 *
 * Al reconectar, WhatsApp vuelve a mandar mensajes viejos. Un mensaje que llega en
 * vivo tarda segundos; uno que tiene su fecha mucho antes de llegar es historia: se
 * guarda en su lugar del hilo, pero no reabre nada, no dispara automatizaciones ni
 * el agente, y solo deja el chat «no leido» si queda como el ultimo y nadie le
 * contesto (`note_late_inbound`, 00544).
 */

/** Mas atraso que esto, el mensaje es historia y no algo que esta pasando ahora. */
export const LATE_MESSAGE_MS = 10 * 60_000;

/** Margen antes del ultimo mensaje que tenemos: la conexion pudo caerse un rato antes. */
export const GAP_MARGIN_MS = 60 * 60_000;

/** Lo mas atras que mira la recuperacion automatica. Mas que esto es «Importar historial». */
export const GAP_MAX_LOOKBACK_MS = 14 * 24 * 60 * 60_000;

export type InboundTiming = "live" | "late";

/**
 * `at` es la fecha del mensaje (ISO) y `receivedAt` cuando llego. Un `at` invalido
 * cuenta como en vivo: ante la duda, el mensaje sigue el camino de siempre.
 */
export function classifyInboundTiming(at: string, receivedAt: Date): InboundTiming {
  const sent = new Date(at).getTime();
  if (!Number.isFinite(sent)) return "live";
  return receivedAt.getTime() - sent > LATE_MESSAGE_MS ? "late" : "live";
}

/**
 * Desde cuando se buscan mensajes que falten al reconectar: el ultimo mensaje que
 * tenemos del canal, menos un margen, y nunca mas atras que el tope. null si el
 * canal no tiene ningun mensaje (traer todo es «Importar historial», con su boton).
 */
export function gapWindowStart(lastStoredAt: string | null, now: Date): Date | null {
  if (!lastStoredAt) return null;
  const last = new Date(lastStoredAt).getTime();
  if (!Number.isFinite(last)) return null;
  const floor = now.getTime() - GAP_MAX_LOOKBACK_MS;
  return new Date(Math.max(last - GAP_MARGIN_MS, floor));
}
