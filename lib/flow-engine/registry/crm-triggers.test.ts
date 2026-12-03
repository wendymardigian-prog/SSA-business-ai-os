import { describe, it, expect } from "vitest";
import { crmEventMatches } from "./triggers";
import { listTriggers, getTrigger } from "./index";
import { windowHours } from "@/app/api/cron/inactivity/route";

describe("F4 — que evento del CRM dispara que flow", () => {
  const tagAgregado = {
    event_type: "tag_added",
    payload: { tag_name: "interesado", tag_id: "abc" },
  };

  it("dispara cuando coincide el evento y el valor", () => {
    expect(crmEventMatches({ event: "tag_added", value: "interesado" }, tagAgregado)).toBe(true);
  });

  it("no dispara con otro tag", () => {
    expect(crmEventMatches({ event: "tag_added", value: "frio" }, tagAgregado)).toBe(false);
  });

  it("no dispara cuando el evento es otro", () => {
    expect(crmEventMatches({ event: "tag_removed", value: "interesado" }, tagAgregado)).toBe(false);
  });

  it("sin valor, alcanza con el tipo de evento", () => {
    expect(crmEventMatches({ event: "tag_added" }, tagAgregado)).toBe(true);
    expect(crmEventMatches({ event: "tag_added", value: "" }, tagAgregado)).toBe(true);
  });

  it("ignora mayusculas y espacios: el operador escribe el tag a mano", () => {
    expect(crmEventMatches({ event: "tag_added", value: "  INTERESADO " }, tagAgregado)).toBe(true);
  });

  it("los campos personalizados se filtran por cual cambio, no por su valor", () => {
    const cambio = {
      event_type: "field_changed",
      payload: { field_slug: "presupuesto", value: "5000" },
    };
    expect(crmEventMatches({ event: "field_changed", value: "presupuesto" }, cambio)).toBe(true);
    expect(crmEventMatches({ event: "field_changed", value: "5000" }, cambio)).toBe(false);
  });

  it("la asignacion se filtra por rol", () => {
    const asignado = {
      event_type: "assignment_changed",
      payload: { role: "vendedor", user_id: "u1" },
    };
    expect(crmEventMatches({ event: "assignment_changed", value: "vendedor" }, asignado)).toBe(true);
    expect(crmEventMatches({ event: "assignment_changed", value: "setter" }, asignado)).toBe(false);
  });

  it("no dispara si el payload no trae el dato que se filtra", () => {
    expect(
      crmEventMatches({ event: "tag_added", value: "interesado" }, {
        event_type: "tag_added",
        payload: {},
      })
    ).toBe(false);
  });
});

describe("Pipeline (00245) — cambió el estado del contacto", () => {
  const aCalificado = { event_type: "status_changed", payload: { role: "setter", status: "calificado", previous_status: "contactado" } };

  it("sin valor, cualquier cambio de estado", () => {
    expect(crmEventMatches({ event: "status_changed" }, aCalificado)).toBe(true);
  });

  it("con el rol, cualquier cambio de ESE estado", () => {
    expect(crmEventMatches({ event: "status_changed", value: "setter" }, aCalificado)).toBe(true);
    expect(crmEventMatches({ event: "status_changed", value: "closer" }, aCalificado)).toBe(false);
  });

  it("con rol y estado, cuando pasa a ese estado", () => {
    expect(crmEventMatches({ event: "status_changed", value: "setter:calificado" }, aCalificado)).toBe(true);
    expect(crmEventMatches({ event: "status_changed", value: "setter:perdido" }, aCalificado)).toBe(false);
    // El mismo nombre de estado en el otro rol no dispara.
    expect(crmEventMatches({ event: "status_changed", value: "closer:calificado" }, aCalificado)).toBe(false);
  });

  it("quitar el estado no dispara un 'pasó a X'", () => {
    const quitado = { event_type: "status_changed", payload: { role: "setter", status: null, previous_status: "calificado" } };
    expect(crmEventMatches({ event: "status_changed", value: "setter:calificado" }, quitado)).toBe(false);
    expect(crmEventMatches({ event: "status_changed", value: "setter" }, quitado)).toBe(true);
  });
});

describe("F6 — palabra clave en respuesta a historia", () => {
  const keyword = listTriggers("message").find((t) => t.type === "keyword")!;
  const base = { trigger: {} as never, isFirstMessage: false };

  it("con el filtro puesto, una respuesta a historia con la palabra dispara", () => {
    expect(
      keyword.matches!({
        ...base,
        config: { keywords: ["quiero"], storyReply: true },
        message: { text: "quiero info", isStoryReply: true },
        text: "quiero info",
      })
    ).toBe(true);
  });

  it("con el filtro puesto, una respuesta a historia SIN la palabra no dispara", () => {
    expect(
      keyword.matches!({
        ...base,
        config: { keywords: ["quiero"], storyReply: true },
        message: { text: "hola", isStoryReply: true },
        text: "hola",
      })
    ).toBe(false);
  });

  it("con el filtro puesto, un DM comun con la palabra no dispara", () => {
    expect(
      keyword.matches!({
        ...base,
        config: { keywords: ["quiero"], storyReply: true },
        message: { text: "quiero info", isStoryReply: false },
        text: "quiero info",
      })
    ).toBe(false);
  });

  it("sin el filtro, sigue disparando con cualquier mensaje", () => {
    expect(
      keyword.matches!({
        ...base,
        config: { keywords: ["quiero"] },
        message: { text: "quiero info" },
        text: "quiero info",
      })
    ).toBe(true);
  });
});

describe("F5 — ventana de inactividad", () => {
  it("interpreta horas y dias", () => {
    expect(windowHours({ amount: 24, unit: "hours" })).toBe(24);
    expect(windowHours({ amount: 3, unit: "days" })).toBe(72);
  });

  it("sin unidad asume horas", () => {
    expect(windowHours({ amount: 48 })).toBe(48);
  });

  it("rechaza una ventana invalida en vez de disparar sobre todo", () => {
    expect(windowHours({})).toBeNull();
    expect(windowHours({ amount: 0 })).toBeNull();
    expect(windowHours({ amount: -5 })).toBeNull();
    expect(windowHours({ amount: NaN })).toBeNull();
  });
});

describe("los tres tipos nuevos estan registrados", () => {
  it.each(["new_contact", "crm_event", "inactivity"])("%s", (type) => {
    expect(getTrigger(type)).toBeDefined();
  });

  it("no se evaluan contra mensajes entrantes", () => {
    const deMensaje = listTriggers("message").map((t) => t.type);
    expect(deMensaje).not.toContain("new_contact");
    expect(deMensaje).not.toContain("crm_event");
    expect(deMensaje).not.toContain("inactivity");
  });

  it("los de evento y los agendados estan separados", () => {
    // `email_received` es de evento: lo dispara el receptor de Resend, no el
    // matcher de la bandeja ni un cron. Los seis de agenda tambien son de
    // evento: nacen de la cola de automation_events.
    // Tambien los dos de Llamadas (call_analyzed, call_linked),  @plantilla-quitar(llamadas)
    // los tres de Formularios (form_submitted, survey_answered, contract_signed)  @plantilla-quitar(formularios)
    // y los cuatro inmediatos de Ventas (sale_created, sale_status_changed,  @plantilla-quitar(ventas)
    // payment_created, payment_status_changed).  @plantilla-quitar(ventas)
    expect(listTriggers("event").map((t) => t.type).sort()).toEqual([
      "booking_cancelled",
      "booking_created",
      "booking_ended",
      "booking_rescheduled",
      "booking_status_changed",
      "booking_updated",
      "call_analyzed", // @plantilla-quitar(llamadas)
      "call_linked", // @plantilla-quitar(llamadas)
      "contract_signed", // @plantilla-quitar(formularios)
      "crm_event",
      "email_received",
      // Reporte de fin de día (E16): el primero sin contacto. // @plantilla-quitar(formularios)
      "eod_submitted", // @plantilla-quitar(formularios)
      // «Formulario sin terminar» (00541): lo emite el chequeo de abandono. // @plantilla-quitar(formularios)
      "form_abandoned", // @plantilla-quitar(formularios)
      "form_submitted", // @plantilla-quitar(formularios)
      "new_contact",
      "payment_created", // @plantilla-quitar(ventas)
      "payment_status_changed", // @plantilla-quitar(ventas)
      "sale_created", // @plantilla-quitar(ventas)
      "sale_status_changed", // @plantilla-quitar(ventas)
      "survey_answered", // @plantilla-quitar(formularios)
      // Tareas (F25): se completo una tarea / quedo vencida. Atienden tambien eventos sin contacto. // @plantilla-quitar(tareas)
      "task_completed", // @plantilla-quitar(tareas)
      "task_overdue", // @plantilla-quitar(tareas)
      // Webhooks entrantes (Extra L): de evento, pero corre directo y no por la cola. // @plantilla-quitar(webhooks)
      "webhook_received", // @plantilla-quitar(webhooks)
      // Grupos de WhatsApp (00282): alguien se unio, reacciono o voto en un grupo activado.
      "whatsapp_group_joined",
      "whatsapp_group_poll_vote",
      "whatsapp_group_reaction",
      // Servicios (00336): los 26 disparadores del modulo, de evento sobre el contacto. // @plantilla-quitar(servicios)
      "service_created", // @plantilla-quitar(servicios)
      "service_started", // @plantilla-quitar(servicios)
      "service_ending_soon", // @plantilla-quitar(servicios)
      "service_status_changed", // @plantilla-quitar(servicios)
      "service_extended", // @plantilla-quitar(servicios)
      "service_paused", // @plantilla-quitar(servicios)
      "service_resumed", // @plantilla-quitar(servicios)
      "service_phase_started", // @plantilla-quitar(servicios)
      "service_phase_completed", // @plantilla-quitar(servicios)
      "service_item_completed", // @plantilla-quitar(servicios)
      "service_item_overdue", // @plantilla-quitar(servicios)
      "service_light_changed", // @plantilla-quitar(servicios)
      "service_relative", // @plantilla-quitar(servicios)
      "service_phase_periodic", // @plantilla-quitar(servicios)
      "service_metric_reached", // @plantilla-quitar(servicios)
      "program_lesson_completed", // @plantilla-quitar(servicios)
      "program_module_completed", // @plantilla-quitar(servicios)
      "quiz_passed", // @plantilla-quitar(servicios)
      "quiz_failed", // @plantilla-quitar(servicios)
      "task_submission_received", // @plantilla-quitar(servicios)
      "task_submission_reviewed", // @plantilla-quitar(servicios)
      "live_session_missed", // @plantilla-quitar(servicios)
      "challenge_started", // @plantilla-quitar(servicios)
      "challenge_occurrence_due_soon", // @plantilla-quitar(servicios)
      "challenge_occurrence_overdue", // @plantilla-quitar(servicios)
      "challenge_completed", // @plantilla-quitar(servicios)
      "points_level_up", // @plantilla-quitar(servicios)
      "service_upgrade_interest", // @plantilla-quitar(servicios)
      "certificate_issued", // @plantilla-quitar(servicios)
      "portal_access_expiring", // @plantilla-quitar(servicios)
      "portal_access_expired", // @plantilla-quitar(servicios)
      // Afiliados (Servicios A1, 00343): los tres de evento sobre el contacto. // @plantilla-quitar(ventas)
      "affiliate_lead_created", // @plantilla-quitar(ventas)
      "affiliate_sale_created", // @plantilla-quitar(ventas)
      "affiliate_assignment_expired", // @plantilla-quitar(ventas)
    ].sort());
    // Los tres relativos de agenda los agenda un job, igual que inactividad.
    // Tambien los dos de pagos (antes y despues del vencimiento).  @plantilla-quitar(ventas)
    expect(listTriggers("scheduled").map((t) => t.type).sort()).toEqual([
      "booking_after_created",
      "booking_after_end",
      "booking_before_start",
      // «Agenda del día de cada persona»: lo agenda la cola al publicar (una vez por persona).
      "daily_agenda",
      "inactivity",
      "payment_after_due", // @plantilla-quitar(ventas)
      "payment_before_due", // @plantilla-quitar(ventas)
      // «En una fecha y hora»: lo agenda la cola al publicar (sin contacto).
      "scheduled_time",
    ]);
  });

  it("el de email tampoco se evalua contra mensajes entrantes", () => {
    // Un correo no pasa por el matcher de la bandeja: si estuviera ahi,
    // cualquier DM con la palabra del asunto arrancaria el flow de email.
    expect(listTriggers("message").map((t) => t.type)).not.toContain("email_received");
  });
});

describe("roles: vendedor y closer son lo mismo", () => {
  it("asignación con «closer» escrito a mano coincide con «vendedor»", async () => {
    const { crmEventMatches } = await import("./triggers");
    expect(crmEventMatches({ event: "assignment_changed", value: "closer" }, { event_type: "assignment_changed", payload: { role: "vendedor" } })).toBe(true);
    expect(crmEventMatches({ event: "assignment_changed", value: "vendedor" }, { event_type: "assignment_changed", payload: { role: "vendedor" } })).toBe(true);
    expect(crmEventMatches({ event: "assignment_changed", value: "setter" }, { event_type: "assignment_changed", payload: { role: "vendedor" } })).toBe(false);
  });
  it("estado del pipeline con «vendedor» coincide con «closer»", async () => {
    const { crmEventMatches } = await import("./triggers");
    expect(crmEventMatches({ event: "status_changed", value: "vendedor:ganado" }, { event_type: "status_changed", payload: { role: "closer", status: "ganado" } })).toBe(true);
  });
});
