import { describe, expect, it } from "vitest";
import { canEditEvent } from "./event-access";

const can = (...keys: string[]) => (k: string) => keys.includes(k);

describe("canEditEvent", () => {
  it("un evento individual: su dueño, o quien configura agendas ajenas", () => {
    const row = { owner_user_id: "u1", scheduling_type: "individual" };
    expect(canEditEvent(can(), "u1", row)).toBe(true);
    expect(canEditEvent(can(), "u2", row)).toBe(false);
    expect(canEditEvent(can("scheduling.manage_others"), "u2", row)).toBe(true);
    // La clave de rotatorios no alcanza para un evento de otra persona.
    expect(canEditEvent(can("scheduling.team_events"), "u2", row)).toBe(false);
  });

  it("un evento rotatorio: solo con scheduling.team_events", () => {
    const row = { owner_user_id: null, scheduling_type: "round_robin" };
    expect(canEditEvent(can("scheduling.team_events"), "u1", row)).toBe(true);
    expect(canEditEvent(can("scheduling.manage_others"), "u1", row)).toBe(false);
    expect(canEditEvent(can(), "u1", row)).toBe(false);
  });
});
