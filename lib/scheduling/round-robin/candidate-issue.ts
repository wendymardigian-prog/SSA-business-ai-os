/** Por qué un participante de un rotatorio no está recibiendo reuniones (RR-01). Puro. */
export type CandidateIssue = "paused" | "not_member" | "no_profile" | "profile_inactive" | "no_meet";

export const CANDIDATE_ISSUE_TEXT: Record<CandidateIssue, string> = {
  paused: "Pausado",
  not_member: "Ya no es del equipo",
  no_profile: "Sin agenda propia",
  profile_inactive: "Agenda inactiva",
  no_meet: "Sin Google conectado para crear el Meet",
};
