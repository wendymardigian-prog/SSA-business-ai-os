/**
 * Quién puede editar un evento, en UN lugar (la página del editor, las acciones de eventos, los
 * flujos de un evento y Google lo usan). Puro.
 *
 * - Un evento individual: su dueño, o quien configura agendas ajenas (`scheduling.manage_others`).
 * - Un evento rotatorio (00557): quien tiene `scheduling.team_events` (Owner y Admin la tienen).
 *   La base aplica la misma regla en las políticas de `event_types`.
 */

export interface EventAccessRow {
  owner_user_id: string | null;
  scheduling_type?: string | null;
}

export function isRoundRobinRow(row: EventAccessRow): boolean {
  return row.scheduling_type === "round_robin" || !row.owner_user_id;
}

export function canEditEvent(can: (key: string) => boolean, userId: string, row: EventAccessRow): boolean {
  if (isRoundRobinRow(row)) return can("scheduling.team_events");
  return row.owner_user_id === userId || can("scheduling.manage_others");
}

/** El texto cuando no puede. */
export function editEventDeniedMessage(row: EventAccessRow): string {
  return isRoundRobinRow(row)
    ? "No tenés permiso para editar los eventos rotatorios del negocio"
    : "No tenés permiso para editar eventos de otra persona";
}
