/**
 * Lo que dibuja la sección «Reparto» del editor de un rotatorio (00557, P2). SOLO servidor.
 *
 * Participantes con su conteo del período, su última reunión y por qué no reciben (si no reciben),
 * a quién le tocaría una reserva hecha ahora (recuadro «Próxima reserva») y a quién se puede sumar.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { getWorkspaceMembers } from "@/lib/workspace-members";
import { CANDIDATE_ISSUE_TEXT, loadRoundRobinTarget, roundRobinSlots, type CandidateIssue } from "./engine";
import { roundRobinReason } from "./reason";
import type { RoundRobinPanel, RoundRobinPanelParticipant } from "./panel-types";

export type { RoundRobinPanel, RoundRobinPanelParticipant };

type Db = SupabaseClient<Database>;
type EventRow = Database["public"]["Tables"]["event_types"]["Row"];

/** Cuántos días mira el recuadro «Próxima reserva». */
const NEXT_WINDOW_DAYS = 14;

export async function loadRoundRobinPanel(service: Db, event: EventRow, now = new Date()): Promise<RoundRobinPanel | null> {
  const target = await loadRoundRobinTarget(service, event);
  if (!target) return null;

  const to = new Date(now.getTime() + NEXT_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const [members, profiles, slots, future] = await Promise.all([
    getWorkspaceMembers(event.workspace_id),
    service.from("scheduling_profiles").select("user_id").eq("workspace_id", event.workspace_id),
    roundRobinSlots(service, target, { from: now.toISOString(), to, inviteeTz: target.workspaceTz, now }),
    service
      .from("bookings")
      .select("host_user_id")
      .eq("event_type_id", event.id)
      .eq("status_group", "active")
      .gt("start_at", now.toISOString()),
  ]);
  const byId = new Map(members.map((m) => [m.userId.toLowerCase(), m]));
  const futureBy = new Map<string, number>();
  for (const b of future.data ?? []) futureBy.set(b.host_user_id.toLowerCase(), (futureBy.get(b.host_user_id.toLowerCase()) ?? 0) + 1);

  const state = slots.ok ? slots.state : {};
  const issues = slots.ok ? slots.candidates.issues : new Map<string, CandidateIssue>();
  const participants: RoundRobinPanelParticipant[] = target.settings.participants.map((p) => {
    const member = byId.get(p.user_id);
    const s = state[p.user_id];
    const issue = issues.get(p.user_id) ?? null;
    return {
      userId: p.user_id,
      name: member?.name || member?.email || "Persona que ya no está en el equipo",
      avatarUrl: member?.avatarUrl ?? null,
      priority: p.priority,
      active: p.active,
      maxPerDay: p.max_per_day,
      maxPerWeek: p.max_per_week,
      count: s?.count ?? 0,
      real: s?.real ?? 0,
      bonus: s?.bonus ?? 0,
      lastAt: s?.lastAt ?? null,
      issue,
      issueText: issue ? CANDIDATE_ISSUE_TEXT[issue] : null,
      futureBookings: futureBy.get(p.user_id) ?? 0,
    };
  });

  const inList = new Set(target.settings.participants.map((p) => p.user_id));
  const withAgenda = new Set((profiles.data ?? []).map((p) => p.user_id.toLowerCase()));
  const addable = members
    .filter((m) => !inList.has(m.userId.toLowerCase()) && withAgenda.has(m.userId.toLowerCase()))
    .map((m) => ({ userId: m.userId, name: m.name || m.email }));

  let next: RoundRobinPanel["next"];
  if (!slots.ok) {
    next = { none: "Ahora no se pudo leer Google Calendar de los participantes. Probá de nuevo en un rato." };
  } else {
    const firstStart = [...slots.picks.keys()].sort()[0];
    if (!firstStart) {
      next = { none: noneReason(participants, slots.candidates.candidates.length) };
    } else {
      const pick = slots.picks.get(firstStart)!;
      const uid = pick.order[0];
      const person = participants.find((p) => p.userId === uid);
      next = {
        name: person?.name ?? "Alguien del equipo",
        startUtc: firstStart,
        reason: roundRobinReason({
          v: 1,
          how: pick.how,
          rule: pick.rule,
          mode: target.settings.mode,
          period: target.settings.period,
          count: person?.count ?? 0,
          priority: person?.priority ?? null,
        }),
      };
    }
  }

  return { settings: target.settings, participants, addable, next, receiving: slots.ok ? slots.candidates.candidates.length : 0 };
}

/** Por qué no hay a quién darle una reserva. */
function noneReason(participants: RoundRobinPanelParticipant[], receiving: number): string {
  if (participants.length === 0) return "Todavía no hay participantes: sumá al menos una persona.";
  if (participants.every((p) => !p.active)) return "Todos los participantes están pausados.";
  if (receiving === 0) return "Ningún participante puede recibir reuniones ahora: revisá los avisos de cada uno.";
  return `Nadie tiene horarios libres en los próximos ${NEXT_WINDOW_DAYS} días (por sus horarios, su Google Calendar o sus topes).`;
}
