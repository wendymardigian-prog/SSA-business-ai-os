/**
 * El motor de un evento rotatorio (00557), del lado del servidor. SOLO servidor.
 *
 * - Quién puede recibir reuniones (RR-01): participante activo, miembro del negocio, con perfil de
 *   agenda activo y, si el evento usa Google Meet, con un calendario donde crearlo.
 * - Los horarios de cada persona salen del MISMO motor que un evento individual
 *   (`buildSlotsInput` + `availableSlots`): con su horario y sus calendarios, y sus topes propios
 *   contados solo sobre sus reuniones de este evento.
 * - A quién le toca cada horario lo decide `roundRobinOrder` (gemela de la base). La base vuelve a
 *   decidir al reservar, bajo un bloqueo (`book_round_robin`).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import type { SlotsByDate } from "@/lib/scheduling/types";
import { availableSlots, type SlotsInput } from "@/lib/scheduling/slots";
import { buildSlotsInput, type BuildSlotsOptions } from "@/lib/scheduling/data/slots-input";
import { loadMeetContext } from "@/lib/scheduling/data/meet-availability";
import { meetAvailableFor } from "@/lib/scheduling/meet-availability";
import { dateInTz } from "@/lib/scheduling/time/tz";
import { parseRoundRobin, type RoundRobinParticipant, type RoundRobinSettings } from "./settings";
import { roundRobinState, type RoundRobinRow, type RoundRobinState } from "./state";
import { roundRobinOrder, type PickAnchor, type PickResult } from "./pick";
import type { CandidateIssue } from "./candidate-issue";

export { CANDIDATE_ISSUE_TEXT, type CandidateIssue } from "./candidate-issue";

type Db = SupabaseClient<Database>;
type EventRow = Database["public"]["Tables"]["event_types"]["Row"];
type ProfileRow = Database["public"]["Tables"]["scheduling_profiles"]["Row"];

/** Cuántos días mira «tiene horarios»: la ventaja se mide contra quienes tienen alguno (decisión de producto). */
export const REACHABLE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export function isRoundRobinEvent(event: { scheduling_type?: string | null; owner_user_id?: string | null }): boolean {
  return event.scheduling_type === "round_robin";
}

export interface RoundRobinTarget {
  event: EventRow;
  settings: RoundRobinSettings;
  /** La zona del negocio: con ella se cuentan las reuniones del período. */
  workspaceTz: string;
}

export async function loadRoundRobinTarget(service: Db, event: EventRow): Promise<RoundRobinTarget | null> {
  if (!isRoundRobinEvent(event)) return null;
  const settings = parseRoundRobin(event.round_robin);
  if (!settings) return null;
  const { data: ws } = await service.from("workspaces").select("timezone").eq("id", event.workspace_id).maybeSingle();
  return { event, settings, workspaceTz: ws?.timezone || "UTC" };
}


export interface Candidate {
  userId: string;
  participant: RoundRobinParticipant;
  profile: ProfileRow;
}

export interface CandidatesResult {
  candidates: Candidate[];
  issues: Map<string, CandidateIssue>;
  profiles: Map<string, ProfileRow>;
}

export async function loadCandidates(service: Db, target: RoundRobinTarget): Promise<CandidatesResult> {
  const ids = target.settings.participants.map((p) => p.user_id);
  const issues = new Map<string, CandidateIssue>();
  const profiles = new Map<string, ProfileRow>();
  if (ids.length === 0) return { candidates: [], issues, profiles };

  const [{ data: members }, { data: profileRows }, meet] = await Promise.all([
    service.from("workspace_members").select("user_id").eq("workspace_id", target.event.workspace_id).in("user_id", ids),
    service.from("scheduling_profiles").select("*").eq("workspace_id", target.event.workspace_id).in("user_id", ids),
    target.event.location_type === "google_meet" ? loadMeetContext(service, target.event.workspace_id, ids) : Promise.resolve(null),
  ]);
  const memberIds = new Set((members ?? []).map((m) => m.user_id.toLowerCase()));
  for (const p of profileRows ?? []) profiles.set(p.user_id.toLowerCase(), p);

  const candidates: Candidate[] = [];
  for (const participant of target.settings.participants) {
    const uid = participant.user_id;
    const profile = profiles.get(uid);
    if (!participant.active) issues.set(uid, "paused");
    else if (!memberIds.has(uid)) issues.set(uid, "not_member");
    else if (!profile) issues.set(uid, "no_profile");
    else if (!profile.is_active) issues.set(uid, "profile_inactive");
    else if (meet && !meetAvailableFor(meet, profile.user_id, null)) issues.set(uid, "no_meet");
    else candidates.push({ userId: uid, participant, profile });
  }
  return { candidates, issues, profiles };
}

/** El evento con los topes de esta persona (los suyos o, si no tiene, los del evento). */
function eventForParticipant(event: EventRow, participant: RoundRobinParticipant): EventRow {
  return {
    ...event,
    max_per_day: participant.max_per_day ?? event.max_per_day,
    max_per_week: participant.max_per_week ?? event.max_per_week,
  };
}

export interface HostSlotsResult {
  /** Inicio (ISO) → quiénes están libres. */
  freeByStart: Map<string, Set<string>>;
  /** Fin de cada horario (mismo evento, misma duración). */
  endByStart: Map<string, string>;
  inputs: Map<string, SlotsInput>;
  hostTimezones: Map<string, string>;
  /** Quienes no se pudieron leer (Google no contestó): no se ofrecen. */
  failed: Set<string>;
}

export async function hostSlots(service: Db, target: RoundRobinTarget, candidates: Candidate[], options: BuildSlotsOptions): Promise<HostSlotsResult> {
  const freeByStart = new Map<string, Set<string>>();
  const endByStart = new Map<string, string>();
  const inputs = new Map<string, SlotsInput>();
  const hostTimezones = new Map<string, string>();
  const failed = new Set<string>();

  const built = await Promise.all(
    candidates.map(async (c) => ({
      c,
      result: await buildSlotsInput(service, eventForParticipant(target.event, c.participant), c.profile, { ...options, countHostUserId: c.profile.user_id }),
    })),
  );
  for (const { c, result } of built) {
    if (!result.ok) {
      failed.add(c.userId);
      continue;
    }
    inputs.set(c.userId, result.input);
    hostTimezones.set(c.userId, result.context.hostTimezone);
    for (const slot of availableSlots(result.input)) {
      const key = new Date(slot.startUtc).toISOString();
      const set = freeByStart.get(key) ?? new Set<string>();
      set.add(c.userId);
      freeByStart.set(key, set);
      endByStart.set(key, new Date(slot.endUtc).toISOString());
    }
  }
  return { freeByStart, endByStart, inputs, hostTimezones, failed };
}

/** Quienes tienen al menos un horario libre en los próximos 7 días. */
export async function reachableParticipants(service: Db, target: RoundRobinTarget, candidates: Candidate[], now: Date, excludeBookingId?: string): Promise<Set<string>> {
  const from = now.toISOString();
  const to = new Date(now.getTime() + REACHABLE_DAYS * DAY_MS).toISOString();
  const slots = await hostSlots(service, target, candidates, { from, to, inviteeTz: "UTC", now, excludeBookingId });
  const out = new Set<string>();
  for (const set of slots.freeByStart.values()) for (const uid of set) out.add(uid);
  return out;
}

/** Las reuniones del evento que cuentan para el reparto (todas las no canceladas), de a páginas. */
export async function loadRoundRobinRows(service: Db, eventTypeId: string): Promise<RoundRobinRow[]> {
  const rows: RoundRobinRow[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await service
      .from("bookings")
      .select("host_user_id, created_at, status_group")
      .eq("event_type_id", eventTypeId)
      .neq("status_group", "cancelled")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`no pude leer las reuniones del evento: ${error.message}`);
    rows.push(...((data ?? []) as RoundRobinRow[]));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

export async function loadRoundRobinState(service: Db, target: RoundRobinTarget, now: Date): Promise<RoundRobinState> {
  return roundRobinState(target.settings, await loadRoundRobinRows(service, target.event.id), now, target.workspaceTz);
}

/** El responsable del contacto según el evento (RR-08). */
export async function ownerAnchor(service: Db, target: RoundRobinTarget, contactId: string | null | undefined, knownInAdvance: boolean): Promise<PickAnchor | null> {
  if (!contactId || target.settings.existing_owner === "ignore") return null;
  const { data } = await service.from("contacts").select("vendedor_id, setter_id").eq("id", contactId).maybeSingle();
  const owner = target.settings.owner_role === "setter" ? data?.setter_id : data?.vendedor_id;
  if (!owner) return null;
  return { userId: owner, kind: "owner", strict: target.settings.existing_owner === "only" && knownInAdvance };
}

/** La persona que ya tiene la reunión, al reagendar (RR-07). Sin ancla si el evento vuelve a repartir. */
export function sameHostAnchor(target: RoundRobinTarget, hostUserId: string): PickAnchor | null {
  if (target.settings.on_reschedule !== "same_host") return null;
  return { userId: hostUserId, kind: "same_host", strict: true };
}

export interface RoundRobinSlotsQuery {
  from: string;
  to: string;
  inviteeTz: string;
  now?: Date;
  ignoreMinimumNotice?: boolean;
  excludeBookingId?: string;
  freshGoogle?: boolean;
  /** Al reagendar: la persona que ya tiene la reunión. */
  sameHostUserId?: string;
  /** El contacto, cuando se conoce antes de mostrar los horarios (agendar a mano, el agente). */
  contactId?: string | null;
}

export type RoundRobinSlotsResult =
  | { ok: true; slots: SlotsByDate; picks: Map<string, PickResult>; candidates: CandidatesResult; state: RoundRobinState; reachable: Set<string> }
  | { ok: false; reason: "not_found" | "temporarily_unavailable" };

/** Los horarios que se ofrecen: los que tienen a alguien a quien le tocaría (RR-02, RR-03, RR-07, RR-08). */
export async function roundRobinSlots(service: Db, target: RoundRobinTarget, query: RoundRobinSlotsQuery): Promise<RoundRobinSlotsResult> {
  const now = query.now ?? new Date();
  const candidates = await loadCandidates(service, target);
  const empty = new Set<string>();
  if (candidates.candidates.length === 0) {
    return { ok: true, slots: {}, picks: new Map(), candidates, state: {}, reachable: empty };
  }

  const [slots, reachable, state, anchor] = await Promise.all([
    hostSlots(service, target, candidates.candidates, {
      from: query.from,
      to: query.to,
      inviteeTz: query.inviteeTz,
      now,
      ignoreMinimumNotice: query.ignoreMinimumNotice,
      excludeBookingId: query.excludeBookingId,
      freshGoogle: query.freshGoogle,
    }),
    reachableParticipants(service, target, candidates.candidates, now, query.excludeBookingId),
    loadRoundRobinState(service, target, now),
    query.sameHostUserId ? Promise.resolve(sameHostAnchor(target, query.sameHostUserId)) : ownerAnchor(service, target, query.contactId, true),
  ]);
  // Nadie se pudo leer: igual que un evento individual, no se ofrecen horarios a ciegas.
  if (slots.failed.size === candidates.candidates.length) return { ok: false, reason: "temporarily_unavailable" };

  const byDate: SlotsByDate = {};
  const picks = new Map<string, PickResult>();
  for (const start of [...slots.freeByStart.keys()].sort()) {
    const pick = roundRobinOrder(target.settings, state, slots.freeByStart.get(start)!, reachable, anchor);
    if (pick.order.length === 0) continue;
    picks.set(start, pick);
    const key = dateInTz(start, query.inviteeTz);
    (byDate[key] ??= []).push({ startUtc: start, endUtc: slots.endByStart.get(start)! });
  }
  return { ok: true, slots: byDate, picks, candidates, state, reachable };
}
