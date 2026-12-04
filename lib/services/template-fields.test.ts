// @plantilla-quitar(servicios)
import { describe, expect, it } from "vitest";
import { durationText, templateFieldsFor } from "./template-fields";

describe("la plantilla según el tipo de producto", () => {
  it("un programa elige la fecha y puede extender el anterior", () => {
    const f = templateFieldsFor("programa", { durationType: "months", durationValue: 3 });
    expect(f.start).toEqual({ kind: "choice" });
    expect(f.renewalOptions).toEqual(["new_linked", "extend", "ask"]);
    expect(f.durationText).toBe("Dura 3 meses");
  });
  it("un evento con fecha la deja fija y no extiende", () => {
    const f = templateFieldsFor("evento", { eventDate: "2027-03-10", durationType: "days", durationValue: 1 });
    expect(f.start).toEqual({ kind: "event_fixed", date: "2027-03-10" });
    expect(f.renewalOptions).not.toContain("extend");
    expect(f.durationText).toBe("Dura 1 día");
  });
  it("un evento sin fecha avisa", () => {
    expect(templateFieldsFor("evento", { eventDate: null }).start).toEqual({ kind: "event_missing" });
  });
  it("un producto no pide fecha ni extiende ni dura", () => {
    const f = templateFieldsFor("producto", {});
    expect(f.start).toEqual({ kind: "on_create" });
    expect(f.renewalOptions).not.toContain("extend");
    expect(f.durationText).toBeNull();
    expect(templateFieldsFor("otro", {}).start).toEqual({ kind: "on_create" });
  });
  it("la duración se lee para personas", () => {
    expect(durationText("lifetime", null)).toBe("Sin vencimiento");
    expect(durationText("weeks", 1)).toBe("Dura 1 semana");
    expect(durationText("days", null)).toBeNull();
  });
});
