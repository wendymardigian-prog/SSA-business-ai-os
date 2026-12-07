import { activeParticipants, parseRoundRobin } from "@/lib/scheduling/round-robin/settings";

/**
 * Lo que se lee debajo del título de un evento en «Compartir» (y en la Agenda vacía):
 * anfitrión · duración · categoría y tipo. El anfitrión va primero porque varias personas
 * tienen eventos con el mismo título y es lo único que los distingue.
 */
export function shareEventSubtitle(e: { hostLabel: string; durationMinutes: number; areaLabel: string | null }): string {
  return [e.hostLabel, `${e.durationMinutes} min`, e.areaLabel].filter(Boolean).join(" · ");
}

/** El anfitrión de un evento: la persona dueña o, en un rotatorio, «Rotatorio (Ana, Juan)». */
export function shareEventHostLabel(e: { owner_user_id: string | null; round_robin?: unknown }, names: Map<string, string>): string {
  if (e.owner_user_id) return names.get(e.owner_user_id) ?? "Sin nombre";
  const settings = parseRoundRobin(e.round_robin);
  const people = settings ? activeParticipants(settings).map((p) => names.get(p.user_id)).filter((n): n is string => !!n) : [];
  return people.length ? `Rotatorio (${people.join(", ")})` : "Rotatorio";
}
