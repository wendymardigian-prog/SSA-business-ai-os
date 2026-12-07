import { describe, expect, it } from "vitest";
import { shareEventHostLabel, shareEventSubtitle } from "./share-event";
import { defaultRoundRobinSettings, newParticipant } from "./round-robin/settings";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const names = new Map([
  [A, "Persona Uno"],
  [B, "Persona Dos"],
]);

describe("shareEventSubtitle", () => {
  it("anfitrión, duración y después categoría y tipo", () => {
    expect(shareEventSubtitle({ hostLabel: "Persona Uno", durationMinutes: 45, areaLabel: "Ventas · Cierre" })).toBe("Persona Uno · 45 min · Ventas · Cierre");
  });
  it("sin área queda anfitrión y duración", () => {
    expect(shareEventSubtitle({ hostLabel: "Persona Uno", durationMinutes: 30, areaLabel: null })).toBe("Persona Uno · 30 min");
  });
});

describe("shareEventHostLabel", () => {
  it("un evento de una persona muestra su nombre", () => {
    expect(shareEventHostLabel({ owner_user_id: A }, names)).toBe("Persona Uno");
  });
  it("una persona sin nombre conocido", () => {
    expect(shareEventHostLabel({ owner_user_id: "33333333-3333-4333-8333-333333333333" }, names)).toBe("Sin nombre");
  });
  it("un rotatorio sin configuración legible", () => {
    expect(shareEventHostLabel({ owner_user_id: null, round_robin: null }, names)).toBe("Rotatorio");
  });
  it("un rotatorio muestra a sus participantes activos", () => {
    const inactive = { ...newParticipant("33333333-3333-4333-8333-333333333333"), active: false };
    const round_robin = { ...defaultRoundRobinSettings(), participants: [newParticipant(A), newParticipant(B), inactive] };
    expect(shareEventHostLabel({ owner_user_id: null, round_robin }, names)).toBe("Rotatorio (Persona Uno, Persona Dos)");
  });
});
