import { describe, it, expect } from "vitest";
import { notifyRecipients, contactOutcome, notificationContent, muteMeFromFormNotify } from "./notify";

describe("notifyRecipients", () => {
  it("apagado: a nadie", () => {
    expect(notifyRecipients({ notifyEnabled: false, notifyUserIds: ["u1"] })).toEqual([]);
  });
  it("sin personas elegidas: Owner y Admin (null)", () => {
    expect(notifyRecipients({ notifyEnabled: true, notifyUserIds: [] })).toEqual([null]);
  });
  it("con personas: una por cada una, sin repetir", () => {
    expect(notifyRecipients({ notifyEnabled: true, notifyUserIds: ["u1", "u2", "u1", ""] })).toEqual(["u1", "u2"]);
  });
});

describe("contactOutcome", () => {
  it("distingue creado, vinculado y sin contacto", () => {
    expect(contactOutcome({ contactId: "c1", contactCreated: true })).toBe("created");
    expect(contactOutcome({ contactId: "c1", contactCreated: false })).toBe("linked");
    expect(contactOutcome({ contactId: null, contactCreated: false })).toBe("none");
  });
});

describe("notificationContent", () => {
  it("nombra el formulario y no lleva datos de la persona", () => {
    const { title, body } = notificationContent({ formName: "Aplicación", type: "custom", outcome: "created" });
    expect(title).toBe("Nueva respuesta en «Aplicación»");
    expect(body).toMatch(/contacto nuevo/);
  });
  it("la encuesta lo dice", () => {
    expect(notificationContent({ formName: "NPS", type: "survey", outcome: "none" }).title).toBe("Nueva respuesta a la encuesta «NPS»");
  });
  it("un nombre vacío no rompe el título", () => {
    expect(notificationContent({ formName: "  ", type: "custom", outcome: "linked" }).title).toBe("Nueva respuesta en «Formulario»");
  });
});

describe("muteMeFromFormNotify", () => {
  const base = { me: "yo", adminIds: ["yo", "otra-admin"] };
  it("me saca de la lista y los demás siguen", () => {
    expect(muteMeFromFormNotify({ ...base, notifyEnabled: true, notifyUserIds: ["yo", "ana"] })).toEqual({ notifyEnabled: true, notifyUserIds: ["ana"], changed: true });
  });
  it("si era la única, el aviso se apaga (no vuelve a caer en todos los admins)", () => {
    expect(muteMeFromFormNotify({ ...base, notifyEnabled: true, notifyUserIds: ["yo"] })).toEqual({ notifyEnabled: false, notifyUserIds: [], changed: true });
  });
  it("con la lista vacía (todos los admins) pasa a los demás admins", () => {
    expect(muteMeFromFormNotify({ ...base, notifyEnabled: true, notifyUserIds: [] })).toEqual({ notifyEnabled: true, notifyUserIds: ["otra-admin"], changed: true });
  });
  it("con la lista vacía y sin otros admins, se apaga", () => {
    expect(muteMeFromFormNotify({ me: "yo", adminIds: ["yo"], notifyEnabled: true, notifyUserIds: [] })).toEqual({ notifyEnabled: false, notifyUserIds: [], changed: true });
  });
  it("si no me llegaba o estaba apagado, no cambia nada", () => {
    expect(muteMeFromFormNotify({ ...base, notifyEnabled: true, notifyUserIds: ["ana"] }).changed).toBe(false);
    expect(muteMeFromFormNotify({ ...base, notifyEnabled: false, notifyUserIds: ["yo"] }).changed).toBe(false);
  });
});
