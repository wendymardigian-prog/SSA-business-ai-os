// Adaptado de Cal.diy (https://github.com/calcom/cal.diy), MIT License, Copyright (c) 2020-present Cal.com, Inc.
/**
 * Eventos entre el booker (adentro del iframe) y la página del cliente
 * (F41). Adaptado de `sdk-action-manager.ts` de Cal.diy, reducido a los
 * cinco eventos del plano, el aviso de un formulario enviado (`form:submitted`)
 * y los internos (cargó, cambió la altura, la interfaz, llevar a otra página).
 *
 * Seguridad: los mensajes nunca llevan datos del formulario. El iframe
 * valida el origen de los mensajes entrantes y la página valida el origen de
 * los salientes con `isTrustedOrigin`.
 */
import type { Booking } from "@/lib/scheduling/types";

export const EMBED_MESSAGE_SOURCE = "agenda-embed";

/** Eventos públicos, escuchables con `Agenda("on", {action, callback})`. */
export const EMBED_EVENTS = [
  "agenda:bookerReady",
  "agenda:slotSelected",
  "agenda:bookingSuccessful",
  "agenda:rescheduleSuccessful",
  "agenda:bookingCancelled",
  "form:submitted",
] as const;
export type EmbedEventName = (typeof EMBED_EVENTS)[number];

/** Eventos internos del protocolo (no se exponen con `on`). */
/**
 * `form:step` (formulario de varios pasos): cambió la pregunta a la vista. Sin datos. La página que lo contiene sube
 * hasta el recuadro solo si su parte de arriba quedó fuera de la pantalla.
 */
export const EMBED_INTERNAL_EVENTS = ["agenda:loaded", "agenda:height", "agenda:ui", "form:navigate", "form:step"] as const;
export type EmbedInternalEventName = (typeof EMBED_INTERNAL_EVENTS)[number];

export type EmbedMessageType = EmbedEventName | EmbedInternalEventName;

export interface BookingEventPayload {
  uid: string;
  startTime: string;
  endTime: string;
  eventSlug: string;
  meetUrl?: string;
  /**
   * El código con el que SSA le manda esta reunión a la API de Conversiones de Meta (00328). Una web con Pixel lo usa
   * como `eventID` de su `Schedule`, y Meta la cuenta una sola vez.
   */
  metaEventId?: string;
}

/**
 * Un formulario embebido se envió bien. Nunca lleva respuestas ni datos de la persona: el slug, si sigue a otra
 * página (`continues`: el final es una redirección, por ejemplo a una agenda) y el código con el que SSA le mandaría
 * esa respuesta a la API de Conversiones (`metaEventId`), para que la web lo use como `eventID` de su Pixel y Meta lo
 * cuente una sola vez.
 */
export interface FormSubmittedPayload {
  form: string;
  continues: boolean;
  metaEventId: string | null;
}

/** Arma el aviso de envío con lo justo (puro). Un código que no tiene forma de código queda en null. */
export function formSubmittedPayload(slug: string, continues: boolean, metaEventId: unknown): FormSubmittedPayload {
  const id = typeof metaEventId === "string" && /^[A-Za-z0-9._:-]{1,100}$/.test(metaEventId) ? metaEventId : null;
  return { form: slug, continues, metaEventId: id };
}

export interface EmbedMessage<T = unknown> {
  source: typeof EMBED_MESSAGE_SOURCE;
  type: EmbedMessageType;
  namespace: string;
  payload: T;
}

export function isEmbedEventName(value: unknown): value is EmbedEventName {
  return typeof value === "string" && (EMBED_EVENTS as readonly string[]).includes(value);
}

/**
 * Lo único que viaja de una agenda: uid, inicio, fin, slug del evento y el
 * Meet si ya está. Nunca email, teléfono ni respuestas.
 */
export function serializeEmbedEvent(
  name: "agenda:bookingSuccessful" | "agenda:rescheduleSuccessful" | "agenda:bookingCancelled",
  booking: Pick<Booking, "uid" | "start_at" | "end_at"> & { meet_url?: string | null },
  eventSlug: string,
): { type: typeof name; payload: BookingEventPayload } {
  const payload: BookingEventPayload = {
    uid: booking.uid,
    startTime: booking.start_at,
    endTime: booking.end_at,
    eventSlug,
  };
  if (booking.meet_url) payload.meetUrl = booking.meet_url;
  return { type: name, payload };
}

export function embedMessage<T>(type: EmbedMessageType, payload: T, namespace = ""): EmbedMessage<T> {
  return { source: EMBED_MESSAGE_SOURCE, type, namespace, payload };
}

/** Lee un `MessageEvent.data` y devuelve el mensaje si es nuestro; null si no. */
export function parseEmbedMessage(data: unknown): EmbedMessage | null {
  if (typeof data !== "object" || data === null) return null;
  const d = data as Record<string, unknown>;
  if (d.source !== EMBED_MESSAGE_SOURCE || typeof d.type !== "string") return null;
  const all: readonly string[] = [...EMBED_EVENTS, ...EMBED_INTERNAL_EVENTS];
  if (!all.includes(d.type)) return null;
  return {
    source: EMBED_MESSAGE_SOURCE,
    type: d.type as EmbedMessageType,
    namespace: typeof d.namespace === "string" ? d.namespace : "",
    payload: d.payload,
  };
}

/** Compara orígenes (esquema + host + puerto), tolerando una barra final. */
export function isTrustedOrigin(origin: string, allowed: string | string[]): boolean {
  const list = Array.isArray(allowed) ? allowed : [allowed];
  let o: string;
  try {
    o = new URL(origin).origin;
  } catch {
    return false;
  }
  return list.some((a) => {
    try {
      return new URL(a).origin === o;
    } catch {
      return false;
    }
  });
}

/**
 * «Llevar a otra página» de un formulario insertado en otra web: el formulario le pide a la página que lo
 * contiene que cambie ENTERA a esta dirección. Solo una dirección http(s) válida; cualquier otra cosa se ignora (nunca
 * `javascript:`). El mensaje solo se acepta del origen de la app (`isTrustedOrigin`, en `embed-source`).
 */
export function navigateTarget(payload: unknown): string | null {
  const raw = typeof payload === "object" && payload !== null ? (payload as { url?: unknown }).url : null;
  if (typeof raw !== "string" || raw.length > 4000) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
