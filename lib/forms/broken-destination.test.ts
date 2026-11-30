import { describe, it, expect } from "vitest";
import { brokenPathLabel, parseSuccessAlerts, pathsUsingEvent, planBrokenAlerts } from "./broken-destination";
import { bookingLinkDecision } from "./booking-link";
import { ridParam } from "@/lib/scheduling/booker/embed-params";
import type { SuccessConfig } from "./success";

const success: SuccessConfig = {
  mode: "branches",
  branches: [
    { id: "c_alta0001", name: "Facturación alta", conditions: { logic: "and", conditions: [] }, result: { kind: "page", dest: "event", eventTypeId: "ev-a", params: [] } },
    { id: "c_media002", name: "", conditions: { logic: "and", conditions: [] }, result: { kind: "message" } },
  ],
  fallback: { kind: "page", dest: "event", eventTypeId: "ev-a", params: [] },
};

describe("Destino roto: avisar una sola vez hasta que se arregle", () => {
  it("el primer envío que encuentra el destino roto avisa y lo anota", () => {
    const plan = planBrokenAlerts({}, { path: null, kind: "message", broken: [{ id: "c_alta0001", eventTypeId: "ev-a" }] }, "branches");
    expect(plan.toAlert).toEqual([{ id: "c_alta0001", eventTypeId: "ev-a" }]);
    expect(plan.next).toEqual({ c_alta0001: "ev-a" });
  });

  it("los siguientes envíos no vuelven a avisar ni a escribir", () => {
    const plan = planBrokenAlerts({ c_alta0001: "ev-a" }, { path: null, kind: "message", broken: [{ id: "c_alta0001", eventTypeId: "ev-a" }] }, "branches");
    expect(plan.toAlert).toEqual([]);
    expect(plan.next).toBeNull();
  });

  it("si el camino vuelve a funcionar se limpia, y si se rompe otra vez vuelve a avisar", () => {
    const fixed = planBrokenAlerts({ c_alta0001: "ev-a" }, { path: { id: "c_alta0001", name: "x" }, kind: "page" }, "branches");
    expect(fixed.next).toEqual({});
    const again = planBrokenAlerts(fixed.next!, { path: null, kind: "message", broken: [{ id: "c_alta0001", eventTypeId: "ev-a" }] }, "branches");
    expect(again.toAlert).toHaveLength(1);
  });

  it("con otro evento en el mismo camino vuelve a avisar", () => {
    const plan = planBrokenAlerts({ c_alta0001: "ev-a" }, { path: null, kind: "message", broken: [{ id: "c_alta0001", eventTypeId: "ev-b" }] }, "branches");
    expect(plan.toAlert).toEqual([{ id: "c_alta0001", eventTypeId: "ev-b" }]);
  });

  it("al apagar un evento (no es un envío) no se limpia nada", () => {
    const plan = planBrokenAlerts({ fallback: "ev-a" }, { path: null, kind: "message", broken: [{ id: "c_alta0001", eventTypeId: "ev-a" }] }, null);
    expect(plan.next).toEqual({ fallback: "ev-a", c_alta0001: "ev-a" });
  });

  it("qué caminos usan un evento y cómo se nombran en el aviso", () => {
    expect(pathsUsingEvent(success, "ev-a")).toEqual(["c_alta0001", "fallback"]);
    expect(pathsUsingEvent(success, "otro")).toEqual([]);
    expect(brokenPathLabel(success, "c_alta0001")).toBe("el camino 1 («Facturación alta»)");
    expect(brokenPathLabel(success, "c_media002")).toBe("el camino 2");
    expect(brokenPathLabel(success, "fallback")).toBe("«Si no se cumple ninguno»");
  });

  it("lo guardado se lee con cuidado", () => {
    expect(parseSuccessAlerts(null)).toEqual({});
    expect(parseSuccessAlerts({ a: "x", b: 3 })).toEqual({ a: "x" });
  });
});

describe("rid: la reunión se une a la respuesta solo si es del mismo contacto", () => {
  const booking = { workspace_id: "w1", contact_id: "c1", form_submission_id: null };
  it("mismo negocio y mismo contacto: se une", () => {
    expect(bookingLinkDecision(booking, { workspace_id: "w1", contact_id: "c1" })).toBe("ok");
  });
  it("otro contacto (alguien adivinó el número), otro negocio o sin contacto: no", () => {
    expect(bookingLinkDecision(booking, { workspace_id: "w1", contact_id: "c2" })).toBe("other_contact");
    expect(bookingLinkDecision(booking, { workspace_id: "w2", contact_id: "c1" })).toBe("no_submission");
    expect(bookingLinkDecision(booking, { workspace_id: "w1", contact_id: null })).toBe("other_contact");
    expect(bookingLinkDecision(booking, null)).toBe("no_submission");
  });
  it("una reunión que ya tiene respuesta no se cambia", () => {
    expect(bookingLinkDecision({ ...booking, form_submission_id: "s0" }, { workspace_id: "w1", contact_id: "c1" })).toBe("already_linked");
  });
  it("rid en el link: solo dígitos", () => {
    expect(ridParam("1043")).toBe("1043");
    expect(ridParam("0")).toBeNull();
    expect(ridParam("12a")).toBeNull();
    expect(ridParam("1".repeat(19))).toBeNull();
    expect(ridParam(null)).toBeNull();
  });
});
