/**
 * Las gemelas del reparto contra sus casos. Los mismos casos corren contra la base en
 * scripts/verify-round-robin.mjs: si SQL y TypeScript dejan de coincidir, falla uno de los dos.
 */

import { describe, expect, it } from "vitest";
import settingsCases from "./settings.cases.json";
import stateCases from "./state.cases.json";
import pickCases from "./pick.cases.json";
import { roundRobinSettingsProblems } from "./settings";
import { roundRobinState, type RoundRobinState } from "./state";
import { roundRobinOrder, type PickAnchor } from "./pick";

type StateCase = (typeof stateCases)[number];
type PickCase = (typeof pickCases)[number];

describe("forma de las reglas (round_robin_settings_problems)", () => {
  for (const c of settingsCases) {
    it(c.name, () => {
      expect(roundRobinSettingsProblems(c.input)).toEqual(c.problems);
    });
  }
});

describe("conteo (round_robin_state)", () => {
  for (const c of stateCases as StateCase[]) {
    it(c.name, () => {
      const got = roundRobinState(c.settings as never, c.rows, new Date(c.now), c.tz);
      const normalized = Object.fromEntries(
        Object.entries(got).map(([k, v]) => [k, { count: v.count, real: v.real, bonus: v.bonus, last_at: v.lastAt ? Date.parse(v.lastAt) : null }]),
      );
      const expected = Object.fromEntries(
        Object.entries(c.expected as Record<string, { count: number; real: number; bonus: number; last_at: string | null }>).map(([k, v]) => [
          k,
          { ...v, last_at: v.last_at ? Date.parse(v.last_at) : null },
        ]),
      );
      expect(normalized).toEqual(expected);
    });
  }
});

describe("a quién le toca (round_robin_order)", () => {
  for (const c of pickCases as PickCase[]) {
    it(c.name, () => {
      const state: RoundRobinState = Object.fromEntries(
        Object.entries(c.state as Record<string, { count: number; last_at: string | null }>).map(([k, v]) => [
          k,
          { count: v.count, real: v.count, bonus: 0, lastAt: v.last_at },
        ]),
      );
      const anchor = c.anchor as { user_id: string; kind: PickAnchor["kind"]; strict: boolean } | null;
      const got = roundRobinOrder(
        c.settings as never,
        state,
        c.free,
        c.reachable,
        anchor ? { userId: anchor.user_id, kind: anchor.kind, strict: anchor.strict } : null,
      );
      expect(got).toEqual(c.expected);
    });
  }
});
