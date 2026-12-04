import { describe, expect, it } from "vitest";
import { bookingPageState, inviteeActions, cancelledByText, confirmationCancelHint } from "./booking-page";

const NOW = new Date("2026-10-01T12:00:00.000Z");
const bk = (over: Partial<Parameters<typeof inviteeActions>[0]> = {}) => ({
  status: "scheduled" as const,
  start_at: "2026-10-01T15:00:00.000Z",
  end_at: "2026-10-01T15:30:00.000Z",
  cancelled_at: null,
  cancelled_by_type: null,
  cancellation_reason: null,
  ...over,
});

describe("bookingPageState", () => {
  it("una agenda futura y activa esta por venir", () => {
    expect(bookingPageState(bk(), NOW)).toBe("upcoming");
    expect(bookingPageState(bk({ status: "confirmed" }), NOW)).toBe("upcoming");
    expect(bookingPageState(bk({ status: "rescheduled" }), NOW)).toBe("upcoming");
  });

  it("empezada cuando ya paso la hora de inicio", () => {
    expect(bookingPageState(bk({ start_at: "2026-10-01T11:59:00.000Z" }), NOW)).toBe("started");
  });

  it("cancelada por cualquiera de los tres motivos", () => {
    for (const status of ["cancelled_other", "cancelled_no_response", "cancelled_not_qualified"] as const) {
      expect(bookingPageState(bk({ status }), NOW)).toBe("cancelled");
    }
  });

  it("no-show y los resultados ya pasaron", () => {
    expect(bookingPageState(bk({ status: "no_show" }), NOW)).toBe("past");
    expect(bookingPageState(bk({ status: "sale" }), NOW)).toBe("past");
    expect(bookingPageState(bk({ status: "followup_warm" }), NOW)).toBe("past");
  });
});

describe("inviteeActions", () => {
  it("por venir: cancela, reagenda y agrega al calendario", () => {
    expect(inviteeActions(bk(), NOW)).toEqual({ state: "upcoming", canCancel: true, canReschedule: true, canAddToCalendar: true, reason: null });
  });

  it("empezada: no cancela ni reagenda, pero todavia se agrega al calendario", () => {
    const a = inviteeActions(bk({ start_at: "2026-10-01T11:45:00.000Z", end_at: "2026-10-01T12:15:00.000Z" }), NOW);
    expect(a).toMatchObject({ state: "started", canCancel: false, canReschedule: false, canAddToCalendar: true });
    expect(a.reason).toBe("Esta reunión ya empezó.");
  });

  it("terminada: nada", () => {
    const a = inviteeActions(bk({ start_at: "2026-10-01T10:00:00.000Z", end_at: "2026-10-01T10:30:00.000Z" }), NOW);
    expect(a).toMatchObject({ canCancel: false, canReschedule: false, canAddToCalendar: false });
    expect(a.reason).toBe("Esta reunión ya pasó.");
  });

  it("cancelada: no se reagenda (cancelar es final)", () => {
    const a = inviteeActions(bk({ status: "cancelled_other" }), NOW);
    expect(a).toMatchObject({ state: "cancelled", canCancel: false, canReschedule: false });
  });

  it("justo en la hora de inicio ya no se toca", () => {
    expect(inviteeActions(bk(), new Date("2026-10-01T15:00:00.000Z")).canCancel).toBe(false);
  });
});

describe("cancelledByText", () => {
  it("dice quien cancelo", () => {
    expect(cancelledByText({ cancelled_by_type: "invitee" }, "Ana")).toBe("La cancelaste vos.");
    expect(cancelledByText({ cancelled_by_type: "host" }, "Ana")).toBe("La canceló Ana.");
    expect(cancelledByText({ cancelled_by_type: "system" }, "Ana")).toBe("La canceló el sistema.");
    expect(cancelledByText({ cancelled_by_type: null }, "Ana")).toBe("Está cancelada.");
  });
});

describe("confirmationCancelHint", () => {
  const base = { fromBooking: true, canCancel: true, sendsGoogleInvite: true, hostWhatsapp: "+506 8888-0000", hostName: "Ana", when: "lunes 7 de diciembre, 15:15" };

  it("fuera de la confirmación, la página de siempre (con «Cancelar»)", () => {
    expect(confirmationCancelHint({ ...base, fromBooking: false })).toBeNull();
  });

  it("si ya no se puede cancelar, no hay aviso", () => {
    expect(confirmationCancelHint({ ...base, canCancel: false })).toBeNull();
  });

  it("con correo y WhatsApp: el link abre el chat con el pedido ya escrito y solo dígitos", () => {
    const hint = confirmationCancelHint(base);
    expect(hint).toEqual({
      email: true,
      whatsappHref: `https://wa.me/50688880000?text=${encodeURIComponent("Hola, necesito cancelar mi reunión del lunes 7 de diciembre, 15:15")}`,
      hostName: "Ana",
    });
  });

  it("sin invitación por correo, solo WhatsApp", () => {
    expect(confirmationCancelHint({ ...base, sendsGoogleInvite: false })).toMatchObject({ email: false, whatsappHref: expect.stringContaining("wa.me/50688880000") });
  });

  it("sin WhatsApp cargado (o un número que no sirve), solo el correo", () => {
    expect(confirmationCancelHint({ ...base, hostWhatsapp: null })).toMatchObject({ email: true, whatsappHref: null });
    expect(confirmationCancelHint({ ...base, hostWhatsapp: "123" })).toMatchObject({ whatsappHref: null });
  });

  it("sin correo ni WhatsApp sigue sin «Cancelar»: el aviso queda sin canales", () => {
    expect(confirmationCancelHint({ ...base, sendsGoogleInvite: false, hostWhatsapp: null })).toEqual({ email: false, whatsappHref: null, hostName: "Ana" });
  });
});
