/**
 * Editar una reunión desde su panel (diciembre 2026): qué se puede cambiar y qué hay que hacer en Google. PURO.
 *
 * - La fecha y la hora se cambian solo en una reunión activa: moverla es reagendar (`rescheduleAsHost`), y eso
 *   la deja en «Reagenda» (a una con resultado le borraría el resultado).
 * - La ubicación se corrige en cualquiera que no esté cancelada. Se puede pasar de Google Meet a otro link o lugar
 *   (al evento de Google se le saca el Meet) y volver (Google crea un Meet nuevo).
 *
 * Lo usan la pantalla (qué botones mostrar) y la acción `updateBookingLocation` (qué escribir y qué encolar).
 */

import type { BookingStatus } from "@/lib/scheduling/types";
import { groupOf } from "@/lib/scheduling/booking-status";

/** Tope del texto de «Dónde» (un link largo de Zoom entra de sobra). */
export const LOCATION_TEXT_MAX = 500;

export type LocationKind = "google_meet" | "manual";

export function canEditWhen(status: BookingStatus): boolean {
  return groupOf(status) === "active";
}

export function canEditLocation(status: BookingStatus): boolean {
  return groupOf(status) !== "cancelled";
}

/** Sin tipo guardado (reuniones viejas o pasadas desde Google) cuenta como un lugar escrito a mano. */
export function locationKindOf(locationType: string | null | undefined): LocationKind {
  return locationType === "google_meet" ? "google_meet" : "manual";
}

export interface LocationEditCurrent {
  locationType: string | null;
  locationText: string | null;
  hasGoogleEvent: boolean;
  /** 00510: pasada al sistema desde Google. `organizerSelf = false`: el evento es de otra persona. */
  googleImport: { organizerSelf: boolean } | null;
}

export interface LocationEditNext {
  kind: LocationKind;
  text?: string | null;
}

/** Qué pedirle al job de Google. `conference` solo cuando cambia el tipo y el evento ya existe. */
export type LocationSync = { action: "update"; conference?: "create" | "remove" } | { action: "create" } | null;

export type LocationPlan =
  | { ok: false; error: string }
  | {
      ok: true;
      change: "none" | "text" | "to_meet" | "to_manual";
      /** Lo que se escribe en `bookings` (vacío si no cambia nada). */
      patch: { location_type?: LocationKind; location_text?: string | null; meet_url?: null };
      sync: LocationSync;
    };

export function planLocationEdit(current: LocationEditCurrent, next: LocationEditNext, opts: { meetAllowed: boolean }): LocationPlan {
  const from = locationKindOf(current.locationType);
  const text = (next.text ?? "").trim();
  if (text.length > LOCATION_TEXT_MAX) return { ok: false, error: `La ubicación puede tener hasta ${LOCATION_TEXT_MAX} caracteres.` };
  const otherOrganizer = current.googleImport ? !current.googleImport.organizerSelf : false;

  if (next.kind === "google_meet") {
    if (from === "google_meet") return { ok: true, change: "none", patch: {}, sync: null };
    if (otherOrganizer) return { ok: false, error: "Esta reunión la organiza otra persona en Google: el Meet se cambia desde su calendario." };
    if (!opts.meetAllowed) {
      return { ok: false, error: "Para usar Google Meet, quien atiende tiene que tener Google Calendar conectado con un calendario donde pueda crear eventos." };
    }
    return {
      ok: true,
      change: "to_meet",
      patch: { location_type: "google_meet", location_text: null, meet_url: null },
      sync: current.hasGoogleEvent ? { action: "update", conference: "create" } : { action: "create" },
    };
  }

  const value = text || null;
  if (from === "google_meet") {
    if (otherOrganizer) return { ok: false, error: "Esta reunión la organiza otra persona en Google: el Meet se cambia desde su calendario." };
    return {
      ok: true,
      change: "to_manual",
      patch: { location_type: "manual", location_text: value, meet_url: null },
      sync: current.hasGoogleEvent ? { action: "update", conference: "remove" } : null,
    };
  }
  if ((current.locationText ?? null) === value && current.locationType === "manual") return { ok: true, change: "none", patch: {}, sync: null };
  return {
    ok: true,
    change: "text",
    patch: { location_type: "manual", location_text: value },
    sync: current.hasGoogleEvent ? { action: "update" } : null,
  };
}

/** Un `requestId` de Google que no se repite (Google rechaza reusar el de la creación). Se arma al encolar, no en el job: así los reintentos usan el mismo. */
export function meetRequestId(bookingUid: string, now: Date = new Date()): string {
  return `${bookingUid}-m${now.getTime().toString(36)}`;
}
