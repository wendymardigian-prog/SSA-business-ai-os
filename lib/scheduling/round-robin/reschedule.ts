/**
 * Cuando el lead reagenda una reunión de un evento rotatorio (RR-07). SOLO servidor.
 *
 * - «Con la misma persona»: se queda con quien la tiene; si esa persona no tiene horarios en los
 *   próximos 7 días (o ya no participa), se reparte entre el resto.
 * - «Volver a repartir»: se elige como si fuera nueva.
 *
 * Reagendar es la MISMA reunión (no suma en el conteo); si cambia de persona, cuenta para la nueva.
 * Cuando reagenda el equipo, la persona no cambia (esto no se llama).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { pickNextSlots } from "@/lib/scheduling/next-slots";
import { hostSlots, loadCandidates, loadRoundRobinState, loadRoundRobinTarget, reachableParticipants, sameHostAnchor } from "./engine";
import { roundRobinOrder } from "./pick";
import type { RoundRobinMeta } from "./reason";

type Db = SupabaseClient<Database>;
type EventRow = Database["public"]["Tables"]["event_types"]["Row"];
type ProfileRow = Database["public"]["Tables"]["scheduling_profiles"]["Row"];

export type RoundRobinRescheduleDecision =
  | { ok: true; hostUserId: string; profile: ProfileRow; hostTimezone: string; meta: RoundRobinMeta }
  | { ok: false; status: number; reason: "slot_unavailable" | "temporarily_unavailable" | "not_found"; message?: string; alternatives?: string[] };

export async function decideRoundRobinReschedule(
  service: Db,
  event: EventRow,
  booking: { id: string; host_user_id: string; booker_timezone: string | null },
  startUtc: string,
  endUtc: string,
  now: Date,
): Promise<RoundRobinRescheduleDecision> {
  const target = await loadRoundRobinTarget(service, event);
  if (!target) return { ok: false, status: 404, reason: "not_found" };
  const { candidates } = await loadCandidates(service, target);
  if (candidates.length === 0) return { ok: false, status: 409, reason: "slot_unavailable", message: "Ese horario ya no está disponible." };

  const from = new Date(Date.parse(startUtc) - 24 * 60 * 60 * 1000).toISOString();
  const to = new Date(Date.parse(endUtc) + 24 * 60 * 60 * 1000).toISOString();
  const [slots, reachable, state] = await Promise.all([
    hostSlots(service, target, candidates, { from, to, inviteeTz: booking.booker_timezone ?? "UTC", now, freshGoogle: true, excludeBookingId: booking.id }),
    reachableParticipants(service, target, candidates, now, booking.id),
    loadRoundRobinState(service, target, now),
  ]);
  if (slots.failed.size === candidates.length) return { ok: false, status: 503, reason: "temporarily_unavailable" };

  const anchor = sameHostAnchor(target, booking.host_user_id);
  const start = new Date(startUtc).toISOString();
  const pick = roundRobinOrder(target.settings, state, slots.freeByStart.get(start) ?? new Set<string>(), reachable, anchor);
  if (pick.order.length === 0) {
    const offered = [...slots.freeByStart.entries()]
      .filter(([, set]) => roundRobinOrder(target.settings, state, set, reachable, anchor).order.length > 0)
      .map(([s]) => s)
      .sort();
    return { ok: false, status: 409, reason: "slot_unavailable", message: "Ese horario ya no está disponible.", alternatives: pickNextSlots(offered, start) };
  }

  const hostUserId = pick.order[0];
  const candidate = candidates.find((c) => c.userId === hostUserId)!;
  const participant = target.settings.participants.find((p) => p.user_id === hostUserId);
  return {
    ok: true,
    hostUserId: candidate.profile.user_id,
    profile: candidate.profile,
    hostTimezone: slots.hostTimezones.get(hostUserId) ?? candidate.profile.timezone,
    meta: {
      v: 1,
      how: pick.how === "rule" ? "rule" : pick.how,
      rule: pick.rule,
      mode: target.settings.mode,
      period: target.settings.period,
      count: state[hostUserId]?.count ?? 0,
      priority: participant?.priority ?? null,
    },
  };
}
