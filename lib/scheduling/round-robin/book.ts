/**
 * Reservar en un evento rotatorio (00557). SOLO servidor. Lo llama `createBooking` cuando el
 * evento es rotatorio: la validación del formulario, el antispam y el contacto ya pasaron.
 *
 * 1. Quién está libre en ESE horario, con Google sin caché (el servidor nunca confía en lo que
 *    mostró el navegador).
 * 2. Quién tiene horarios en la semana (la ventaja de «Por igual» se mide contra ellos).
 * 3. El ancla: la persona elegida a mano (RR-10) o el responsable del contacto (RR-08).
 * 4. `book_round_robin` decide de verdad bajo un bloqueo, crea la reunión con `create_booking`
 *    (sin modificarla) y, si a la elegida se le ocupó el horario en el medio, pasa a la siguiente.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/types/database";
import { pickNextSlots } from "@/lib/scheduling/next-slots";
import { findContact } from "@/lib/contacts/find-or-create";
import {
  hostSlots,
  loadCandidates,
  loadRoundRobinState,
  ownerAnchor,
  reachableParticipants,
  type RoundRobinTarget,
} from "./engine";
import { roundRobinOrder, type PickAnchor } from "./pick";

type Db = SupabaseClient<Database>;

export interface RoundRobinBookingInput {
  target: RoundRobinTarget;
  startUtc: string;
  endUtc: string;
  inviteeTz: string;
  now: Date;
  ignoreMinimumNotice?: boolean;
  /** RR-10: la persona elegida a mano en «Agendar a mano». */
  hostOverride?: string | null;
  /** El contacto elegido de antemano (agendar a mano, el agente). */
  contactId?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  /** Los parámetros de create_booking salvo anfitrión y su zona horaria. */
  booking: Record<string, unknown>;
}

export type RoundRobinBookingResult =
  | { ok: true; bookingId: string; contactId: string; hostUserId: string }
  | { ok: false; status: number; reason: "slot_unavailable" | "slot_taken" | "temporarily_unavailable" | "not_found"; message?: string; alternatives?: string[] };

const SLOT_UNAVAILABLE = "Ese horario ya no está disponible.";

export async function bookRoundRobin(service: Db, input: RoundRobinBookingInput): Promise<RoundRobinBookingResult> {
  const { target, now } = input;
  const { candidates } = await loadCandidates(service, target);
  if (candidates.length === 0) return { ok: false, status: 409, reason: "slot_unavailable", message: SLOT_UNAVAILABLE };

  // 1. Libres en el horario, con datos frescos.
  const from = new Date(Date.parse(input.startUtc) - 24 * 60 * 60 * 1000).toISOString();
  const to = new Date(Date.parse(input.endUtc) + 24 * 60 * 60 * 1000).toISOString();
  const start = new Date(input.startUtc).toISOString();
  const [slots, reachable, state] = await Promise.all([
    hostSlots(service, target, candidates, { from, to, inviteeTz: input.inviteeTz, now, freshGoogle: true, ignoreMinimumNotice: input.ignoreMinimumNotice }),
    reachableParticipants(service, target, candidates, now),
    loadRoundRobinState(service, target, now),
  ]);
  if (slots.failed.size === candidates.length) return { ok: false, status: 503, reason: "temporarily_unavailable" };
  const free = [...(slots.freeByStart.get(start) ?? new Set<string>())];

  // 2. El ancla.
  let anchor: PickAnchor | null = null;
  let manualHost: string | null = null;
  if (input.hostOverride) {
    manualHost = input.hostOverride.toLowerCase();
    if (!free.includes(manualHost)) return { ok: false, status: 409, reason: "slot_unavailable", message: "Esa persona no está libre en ese horario." };
  } else {
    let contactId = input.contactId ?? null;
    const knownInAdvance = !!contactId;
    if (!contactId && (input.contactEmail || input.contactPhone)) {
      try {
        const found = await findContact(service, { workspaceId: target.event.workspace_id, identity: { email: input.contactEmail ?? null, phone: input.contactPhone ?? null } });
        contactId = found.contactId;
      } catch (err) {
        // Sin saber si ya existe, se reparte como a cualquier lead: no frena la reserva.
        console.error("[agenda] rotatorio: no pude buscar el contacto:", err instanceof Error ? err.message : err);
      }
    }
    anchor = await ownerAnchor(service, target, contactId, knownInAdvance);
  }

  // 3. ¿A alguien le toca este horario? (Lo mismo que se ofreció.)
  const alternatives = () => {
    const offered = [...slots.freeByStart.entries()]
      .filter(([, set]) => roundRobinOrder(target.settings, state, set, reachable, anchor).order.length > 0)
      .map(([s]) => s)
      .sort();
    return pickNextSlots(offered, start);
  };
  if (!manualHost && roundRobinOrder(target.settings, state, free, reachable, anchor).order.length === 0) {
    return { ok: false, status: 409, reason: "slot_unavailable", message: SLOT_UNAVAILABLE, alternatives: alternatives() };
  }

  // 4. La base decide y crea.
  const { data, error } = await service.rpc("book_round_robin", {
    p_event_type_id: target.event.id,
    p_free: free,
    p_reachable: [...reachable],
    p_anchor: (anchor ? { user_id: anchor.userId, kind: anchor.kind, strict: anchor.strict } : null) as unknown as Json,
    p_manual_host: manualHost,
    p_host_timezones: Object.fromEntries(slots.hostTimezones) as unknown as Json,
    p_booking: input.booking as unknown as Json,
    p_now: now.toISOString(),
  });
  if (error) {
    if (error.code === "23P01") {
      return { ok: false, status: 409, reason: "slot_taken", message: "Ese horario se acaba de ocupar.", alternatives: alternatives().filter((s) => s !== start) };
    }
    if (error.code === "RR002") return { ok: false, status: 404, reason: "not_found" };
    if (error.code === "RR004") return { ok: false, status: 409, reason: "slot_unavailable", message: "Esa persona ya no participa del evento." };
    if (error.code === "CB001") throw Object.assign(new Error(error.message), { code: "CB001" });
    console.error("[agenda] book_round_robin falló:", error.message);
    return { ok: false, status: 500, reason: "temporarily_unavailable" };
  }
  const result = data as unknown as { booking_id: string; contact_id: string; host_user_id: string };
  return { ok: true, bookingId: result.booking_id, contactId: result.contact_id, hostUserId: result.host_user_id };
}
