import { describe, expect, it } from "vitest";
import { canEditLocation, canEditWhen, LOCATION_TEXT_MAX, locationKindOf, meetRequestId, planLocationEdit, type LocationEditCurrent } from "./edit-rules";

const meet: LocationEditCurrent = { locationType: "google_meet", locationText: null, hasGoogleEvent: true, googleImport: null };
const manual: LocationEditCurrent = { locationType: "manual", locationText: "Oficina", hasGoogleEvent: true, googleImport: null };

describe("qué se puede editar", () => {
  it("la fecha, solo en una reunión activa", () => {
    expect(canEditWhen("scheduled")).toBe(true);
    expect(canEditWhen("rescheduled")).toBe(true);
    expect(canEditWhen("no_show")).toBe(false);
    expect(canEditWhen("cancelled_other")).toBe(false);
  });

  it("la ubicación, en cualquiera que no esté cancelada", () => {
    expect(canEditLocation("scheduled")).toBe(true);
    expect(canEditLocation("no_show")).toBe(true);
    expect(canEditLocation("cancelled_other")).toBe(false);
  });

  it("sin tipo guardado cuenta como lugar escrito a mano", () => {
    expect(locationKindOf(null)).toBe("manual");
    expect(locationKindOf("google_meet")).toBe("google_meet");
  });
});

describe("planLocationEdit", () => {
  it("de Meet a un link propio: saca el Meet del evento", () => {
    const plan = planLocationEdit(meet, { kind: "manual", text: "  https://zoom.us/j/1  " }, { meetAllowed: true });
    expect(plan).toEqual({
      ok: true,
      change: "to_manual",
      patch: { location_type: "manual", location_text: "https://zoom.us/j/1", meet_url: null },
      sync: { action: "update", conference: "remove" },
    });
  });

  it("de un lugar a Meet: pide un Meet nuevo en el evento", () => {
    const plan = planLocationEdit(manual, { kind: "google_meet" }, { meetAllowed: true });
    expect(plan).toEqual({
      ok: true,
      change: "to_meet",
      patch: { location_type: "google_meet", location_text: null, meet_url: null },
      sync: { action: "update", conference: "create" },
    });
  });

  it("a Meet sin evento en Google todavía: el job crea el evento con Meet", () => {
    const plan = planLocationEdit({ ...manual, hasGoogleEvent: false }, { kind: "google_meet" }, { meetAllowed: true });
    expect(plan.ok && plan.sync).toEqual({ action: "create" });
  });

  it("a Meet sin Google que lo pueda crear: error claro, nada se escribe", () => {
    const plan = planLocationEdit(manual, { kind: "google_meet" }, { meetAllowed: false });
    expect(plan.ok).toBe(false);
  });

  it("una reunión de Google que organiza otra persona no cambia de Meet", () => {
    const other = { ...meet, googleImport: { organizerSelf: false } };
    expect(planLocationEdit(other, { kind: "manual", text: "x" }, { meetAllowed: true }).ok).toBe(false);
    expect(planLocationEdit({ ...manual, googleImport: { organizerSelf: false } }, { kind: "google_meet" }, { meetAllowed: true }).ok).toBe(false);
  });

  it("Meet a Meet o el mismo texto: no hace nada", () => {
    expect(planLocationEdit(meet, { kind: "google_meet" }, { meetAllowed: true })).toMatchObject({ ok: true, change: "none", sync: null });
    expect(planLocationEdit(manual, { kind: "manual", text: " Oficina " }, { meetAllowed: true })).toMatchObject({ ok: true, change: "none", sync: null });
  });

  it("solo el texto: actualiza el evento si existe, sin tocar la conferencia", () => {
    expect(planLocationEdit(manual, { kind: "manual", text: "Casa" }, { meetAllowed: false })).toEqual({
      ok: true,
      change: "text",
      patch: { location_type: "manual", location_text: "Casa" },
      sync: { action: "update" },
    });
    expect(planLocationEdit({ ...manual, hasGoogleEvent: false }, { kind: "manual", text: "Casa" }, { meetAllowed: false })).toMatchObject({ sync: null });
  });

  it("vacío queda en null (se ve «A confirmar») y el tope se respeta", () => {
    expect(planLocationEdit(meet, { kind: "manual", text: "   " }, { meetAllowed: true })).toMatchObject({ patch: { location_text: null } });
    expect(planLocationEdit(manual, { kind: "manual", text: "a".repeat(LOCATION_TEXT_MAX + 1) }, { meetAllowed: true }).ok).toBe(false);
  });

  it("el requestId del Meet no se repite entre dos pedidos", () => {
    const a = meetRequestId("uid1", new Date("2026-12-07T10:00:00Z"));
    const b = meetRequestId("uid1", new Date("2026-12-07T10:00:01Z"));
    expect(a).not.toBe(b);
    expect(a.startsWith("uid1-")).toBe(true);
  });
});
