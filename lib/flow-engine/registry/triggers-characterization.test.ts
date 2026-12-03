/**
 * Caracterizacion de los triggers registrados: el conjunto exacto de tipos,
 * con su alcance y prioridad. Lo nuevo solo puede agregar; ningun tipo
 * existente cambia.
 */
import { describe, expect, it } from "vitest";
import { listTriggers, listNodes } from "./index";

const BEFORE_CALLS = [
  "keyword", "postback", "quick_reply", "welcome", "default", "comment_keyword",
  "new_contact", "crm_event", "inactivity", "email_received",
  "booking_created", "booking_rescheduled", "booking_cancelled", "booking_updated",
  "booking_ended", "booking_status_changed", "booking_before_start", "booking_after_end",
  "booking_after_created",
];

describe("triggers registrados", () => {
  it("incluyen los 19 de antes de Llamadas, con la misma forma", () => {
    const all = listTriggers();
    const byType = new Map(all.map((t) => [t.type, t]));
    for (const type of BEFORE_CALLS) expect(byType.has(type), type).toBe(true);
    // La forma de los nueve de agenda no cambia.
    for (const type of BEFORE_CALLS.filter((t) => t.startsWith("booking_"))) {
      const t = byType.get(type)!;
      expect(t.priority, type).toBe(45);
      expect(["event", "scheduled"], type).toContain(t.scope);
      expect(t.eventTypes, type).toEqual([type]);
    }
  });

  // @plantilla-desde(llamadas)
  it("Llamadas suma exactamente call_analyzed y call_linked, de alcance evento y prioridad 45", () => {
    const byType = new Map(listTriggers().map((t) => [t.type, t]));
    for (const type of ["call_analyzed", "call_linked"]) {
      const t = byType.get(type)!;
      expect(t, type).toBeDefined();
      expect(t.scope).toBe("event");
      expect(t.priority).toBe(45);
      expect(t.eventTypes).toEqual([type]);
    }
    // + los tres de Formularios, los seis de Ventas, el del reporte de fin de día y el de webhooks (ver abajo),
    // + los dos de Tareas (task_completed, task_overdue), los tres de grupos de WhatsApp y «En una fecha y hora».
    // + los 26 de Servicios (Servicios A1, 00336), los 3 de afiliados (00343) y los 2 relativos de Servicios A4
    // (00372), «Subió de nivel» de Servicios A3 (00379) y «Tocó la invitación para pasarse» (00404) y «Una cifra del
    // estudiante llega a…» (00460), «Formulario sin terminar» (00541) y «Agenda del día de cada persona» (00545). Este
    // bloque entero no viaja a la plantilla (es de Llamadas).
    expect(listTriggers()).toHaveLength(BEFORE_CALLS.length + 2 + 3 + 6 + 1 + 1 + 2 + 3 + 1 + 26 + 3 + 2 + 1 + 1 + 1 + 1 + 1);
  });
  // @plantilla-hasta(llamadas)

  // @plantilla-desde(formularios)
  it("Formularios suma exactamente form_submitted, survey_answered y contract_signed, de alcance evento y prioridad 45", () => {
    const byType = new Map(listTriggers().map((t) => [t.type, t]));
    for (const type of ["form_submitted", "survey_answered", "contract_signed"]) {
      const t = byType.get(type)!;
      expect(t, type).toBeDefined();
      expect(t.scope).toBe("event");
      expect(t.priority).toBe(45);
      expect(t.eventTypes).toEqual([type]);
    }
  });
  // @plantilla-hasta(formularios)

  // @plantilla-desde(ventas)
  it("Ventas suma exactamente seis triggers de prioridad 45: cuatro de evento y dos relativos (scheduled)", () => {
    const byType = new Map(listTriggers().map((t) => [t.type, t]));
    for (const type of ["sale_created", "sale_status_changed", "payment_created", "payment_status_changed", "payment_before_due", "payment_after_due"]) {
      const t = byType.get(type)!;
      expect(t, type).toBeDefined();
      expect(t.priority).toBe(45);
      expect(t.eventTypes).toEqual([type]);
      expect(t.scope).toBe(type.endsWith("_due") ? "scheduled" : "event");
    }
  });
  // @plantilla-hasta(ventas)

  it("el orden de prioridad de los de mensaje sigue igual", () => {
    const order = listTriggers("message").map((t) => t.type);
    expect(order[0]).not.toBe("default");
    expect(order[order.length - 1]).toBe("default");
  });

  it("no hay dos triggers con el mismo tipo", () => {
    const types = listTriggers().map((t) => t.type);
    expect(new Set(types).size).toBe(types.length);
  });

  it("los nodos registrados siguen sin repetirse", () => {
    const types = listNodes().map((n) => n.type);
    expect(new Set(types).size).toBe(types.length);
  });
});

// @plantilla-desde(formularios)
describe("reporte de fin de día (E16)", () => {
  it("eod_submitted y la agenda del día son los únicos sobre una persona; todos los demás siguen siendo sobre un contacto", () => {
    const members = listTriggers().filter((t) => t.subject === "member").map((t) => t.type);
    // «Agenda del día de cada persona» (00545) también es sobre una persona del equipo: cambio a propósito.
    expect(members).toEqual(["eod_submitted", "daily_agenda"]);
    const t = listTriggers().find((x) => x.type === "eod_submitted")!;
    expect(t).toMatchObject({ scope: "event", priority: 45, eventTypes: ["eod_submitted"] });
    // Los demás son sobre un contacto, salvo el de webhooks y «En una fecha y hora» (sujetos propios, ver abajo).
    expect(listTriggers().filter((x) => x.type !== "eod_submitted" && x.type !== "daily_agenda" && x.type !== "webhook_received" && x.type !== "scheduled_time").every((x) => (x.subject ?? "contact") === "contact")).toBe(true);
  });
});
// @plantilla-hasta(formularios)

// @plantilla-desde(webhooks)
describe("webhooks entrantes (Extra L)", () => {
  it("webhook_received es el ÚNICO disparador de sujeto webhook, de alcance evento, sin cola de eventos", () => {
    const webhook = listTriggers().filter((t) => t.subject === "webhook").map((t) => t.type);
    expect(webhook).toEqual(["webhook_received"]);
    const t = listTriggers().find((x) => x.type === "webhook_received")!;
    expect(t).toMatchObject({ scope: "event", priority: 45 });
    // Sin `eventTypes`: el cron de `automation_events` nunca lo levanta (corre directo).
    expect(t.eventTypes).toBeUndefined();
  });
});
// @plantilla-hasta(webhooks)

describe("«En una fecha y hora»", () => {
  it("scheduled_time es el ÚNICO disparador de sistema: agendado, sin cola de eventos", () => {
    const system = listTriggers().filter((t) => t.subject === "system");
    expect(system.map((t) => t.type)).toEqual(["scheduled_time"]);
    expect(system[0]).toMatchObject({ scope: "scheduled", sourceType: "system" });
    expect(system[0].eventTypes).toBeUndefined();
  });
});
