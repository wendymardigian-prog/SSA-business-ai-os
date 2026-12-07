/**
 * A quién le toca una reserva de un rotatorio (RR-02, RR-03, RR-07 y RR-08).
 *
 * Gemela de `private.round_robin_order` (00557), con los mismos casos (`pick.cases.json`).
 * La base decide de verdad al reservar (`book_round_robin`, bajo un bloqueo); esta copia sirve
 * para saber qué horarios ofrecer y para el recuadro «Próxima reserva».
 *
 * - `free`: quienes están libres en ESE horario.
 * - `reachable`: quienes tienen al menos un horario libre en los próximos 7 días. En «Por igual»
 *   la ventaja se mide contra ellos (decisión de producto, 6/12/2026).
 * - `anchor`: el responsable del contacto (`owner`) o la persona que ya tiene la reunión al
 *   reagendar (`same_host`). `strict` = solo sus horarios.
 *
 * El orden vacío quiere decir que ese horario no se ofrece.
 */

import type { RoundRobinSettings } from "./settings";
import type { RoundRobinState } from "./state";

export type PickRule = "fewest" | "priority" | "longest_idle" | "list_order" | "only_one" | "owner" | "same_host" | "none";
export type PickHow = "rule" | "owner" | "same_host" | "fallback";

export interface PickAnchor {
  userId: string;
  kind: "owner" | "same_host";
  strict: boolean;
}

export interface PickResult {
  order: string[];
  rule: PickRule;
  how: PickHow;
}

interface Part {
  uid: string;
  idx: number;
  priority: number;
  cnt: number;
  lastAt: number | null;
  isFree: boolean;
  isReach: boolean;
}

/** Ascendente con los vacíos primero (nunca recibió = el que más tiempo lleva sin recibir). */
function compareLast(a: number | null, b: number | null): number {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  return a - b;
}

export function roundRobinOrder(
  settings: Pick<RoundRobinSettings, "mode" | "max_lead" | "participants">,
  state: RoundRobinState,
  free: Iterable<string>,
  reachable: Iterable<string>,
  anchor: PickAnchor | null,
): PickResult {
  const freeSet = new Set([...free].map((u) => u.toLowerCase()));
  const reachSet = new Set([...reachable].map((u) => u.toLowerCase()));
  const parts: Part[] = [];
  settings.participants.forEach((p, i) => {
    if (!p.active) return;
    const uid = p.user_id.toLowerCase();
    const s = state[uid];
    parts.push({
      uid,
      idx: i + 1,
      priority: p.priority,
      cnt: s?.count ?? 0,
      lastAt: s?.lastAt ? Date.parse(s.lastAt) : null,
      isFree: freeSet.has(uid),
      isReach: reachSet.has(uid),
    });
  });

  let anchorId: string | null = anchor ? anchor.userId.toLowerCase() : null;
  let how: PickHow = "rule";
  if (anchor && anchorId) {
    const active = parts.some((p) => p.uid === anchorId);
    if (active && freeSet.has(anchorId)) {
      if (anchor.strict) return { order: [anchorId], rule: anchor.kind, how: anchor.kind };
      how = anchor.kind;
    } else if (anchor.strict && active && reachSet.has(anchorId)) {
      return { order: [], rule: "none", how: anchor.kind };
    } else if (anchor.strict || anchor.kind === "same_host") {
      how = "fallback";
      anchorId = null;
    } else {
      anchorId = null;
    }
  }

  let candidates: Part[];
  if (settings.mode === "equal") {
    const reach = parts.filter((p) => p.isReach);
    const pool = reach.length > 0 ? reach : parts.filter((p) => p.isFree);
    const min = pool.length > 0 ? Math.min(...pool.map((p) => p.cnt)) : null;
    candidates = parts
      .filter((p) => p.isFree && min !== null && p.cnt + 1 - min <= settings.max_lead && p.uid !== anchorId)
      .sort((a, b) => a.cnt - b.cnt || a.priority - b.priority || compareLast(a.lastAt, b.lastAt) || a.idx - b.idx);
  } else {
    candidates = parts
      .filter((p) => p.isFree && p.uid !== anchorId)
      .sort((a, b) => a.priority - b.priority || compareLast(a.lastAt, b.lastAt) || a.cnt - b.cnt || a.idx - b.idx);
  }
  const order = candidates.map((p) => p.uid);

  if (anchorId) return { order: [anchorId, ...order], rule: anchor!.kind, how };
  if (order.length === 0) return { order: [], rule: "none", how };
  if (order.length === 1) return { order, rule: "only_one", how };

  const [a, b] = candidates;
  let rule: PickRule;
  if (settings.mode === "equal") {
    rule = a.cnt !== b.cnt ? "fewest" : a.priority !== b.priority ? "priority" : a.lastAt !== b.lastAt ? "longest_idle" : "list_order";
  } else {
    rule = a.priority !== b.priority ? "priority" : a.lastAt !== b.lastAt ? "longest_idle" : a.cnt !== b.cnt ? "fewest" : "list_order";
  }
  return { order, rule, how };
}
