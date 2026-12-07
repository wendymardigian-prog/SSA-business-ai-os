/**
 * «Agendar a mano» en un evento rotatorio (00557). SOLO servidor.
 *
 * Sin persona elegida, se le da a quien le toca por el reparto en ese horario (RR-08 incluido: el
 * contacto ya se conoce). Con persona elegida a mano (RR-10) va a ella, si participa del evento; la
 * superposición la sigue frenando la base. El motivo queda en `metadata.round_robin`.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { hostSlots, loadCandidates, loadRoundRobinState, loadRoundRobinTarget, ownerAnchor, reachableParticipants } from "./engine";
import { roundRobinOrder } from "./pick";
import type { RoundRobinMeta } from "./reason";

type Db = SupabaseClient<Database>;
type EventRow = Database["public"]["Tables"]["event_types"]["Row"];

export type ManualRoundRobinPick = { ok: true; hostUserId: string; meta: RoundRobinMeta } | { ok: false; error: string };

export async function pickManualRoundRobinHost(
  service: Db,
  event: EventRow,
  input: { startUtc: string; endUtc: string; contactId: string | null; chosenHost: string | null; now: Date },
): Promise<ManualRoundRobinPick> {
  const target = await loadRoundRobinTarget(service, event);
  if (!target) return { ok: false, error: "No encontré ese evento." };

  if (input.chosenHost) {
    const participant = target.settings.participants.find((p) => p.user_id === input.chosenHost!.toLowerCase() && p.active);
    if (!participant) return { ok: false, error: "Esa persona no participa de este evento rotatorio." };
    return {
      ok: true,
      hostUserId: input.chosenHost,
      meta: { v: 1, how: "manual", rule: "manual", mode: target.settings.mode, period: target.settings.period, count: 0, priority: participant.priority },
    };
  }

  const { candidates } = await loadCandidates(service, target);
  if (candidates.length === 0) return { ok: false, error: "Este evento rotatorio no tiene a nadie que pueda recibir reuniones." };
  const from = new Date(Date.parse(input.startUtc) - 24 * 60 * 60 * 1000).toISOString();
  const to = new Date(Date.parse(input.endUtc) + 24 * 60 * 60 * 1000).toISOString();
  const [slots, reachable, state, anchor] = await Promise.all([
    hostSlots(service, target, candidates, { from, to, inviteeTz: "UTC", now: input.now, ignoreMinimumNotice: true }),
    reachableParticipants(service, target, candidates, input.now),
    loadRoundRobinState(service, target, input.now),
    ownerAnchor(service, target, input.contactId, true),
  ]);
  const start = new Date(input.startUtc).toISOString();
  const pick = roundRobinOrder(target.settings, state, slots.freeByStart.get(start) ?? new Set<string>(), reachable, anchor);
  if (pick.order.length === 0) {
    return { ok: false, error: "Nadie del evento rotatorio está libre en ese horario. Elegí otra hora o elegí a mano quién atiende." };
  }
  const hostUserId = pick.order[0];
  const candidate = candidates.find((c) => c.userId === hostUserId)!;
  return {
    ok: true,
    hostUserId: candidate.profile.user_id,
    meta: {
      v: 1,
      how: pick.how,
      rule: pick.rule,
      mode: target.settings.mode,
      period: target.settings.period,
      count: state[hostUserId]?.count ?? 0,
      priority: target.settings.participants.find((p) => p.user_id === hostUserId)?.priority ?? null,
    },
  };
}
