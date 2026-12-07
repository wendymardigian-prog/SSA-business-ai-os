/**
 * La forma de lo que dibuja la sección «Reparto» (00557). Solo tipos: la importa el navegador.
 * Lo arma `loadRoundRobinPanel` (panel.ts, solo servidor).
 */

import type { CandidateIssue } from "./candidate-issue";
import type { RoundRobinSettings } from "./settings";

export interface RoundRobinPanelParticipant {
  userId: string;
  name: string;
  avatarUrl: string | null;
  priority: number;
  active: boolean;
  maxPerDay: number | null;
  maxPerWeek: number | null;
  count: number;
  real: number;
  bonus: number;
  lastAt: string | null;
  issue: CandidateIssue | null;
  issueText: string | null;
  /** Reuniones futuras de este evento: para confirmar antes de quitarlo (RR-09). */
  futureBookings: number;
}

export interface RoundRobinPanel {
  settings: RoundRobinSettings;
  participants: RoundRobinPanelParticipant[];
  addable: Array<{ userId: string; name: string }>;
  next: { name: string; startUtc: string; reason: string } | { none: string };
  receiving: number;
}

