/**
 * Caracterización de un evento INDIVIDUAL, escrita antes de sumar los eventos rotatorios.
 *
 * Fija lo que hoy devuelven los horarios, la reserva y la página pública de un evento de una
 * persona. Los rotatorios no pueden cambiar nada de esto: si un snapshot cambia, se rompió un
 * evento individual (no se regenera para "arreglarlo").
 */

import { beforeEach, describe, expect, it } from "vitest";
import { createBooking } from "@/lib/scheduling/booking/create";
import { getPublicSlots, getPublicEvent } from "@/lib/scheduling/slots-service";
import { resetBusyCache } from "@/lib/scheduling/data/slots-input";
import { schedulingWorld, EVENT } from "@/lib/scheduling/testing/world";

const NOW = new Date("2026-09-30T16:00:00.000Z");
const START = "2026-10-01T16:00:00.000Z";

beforeEach(() => resetBusyCache());

describe("evento individual (caracterización)", () => {
  it("los horarios por usuario y slug", async () => {
    const db = schedulingWorld();
    const result = await getPublicSlots(db.client, {
      username: "ana",
      slug: "llamada-de-triaje",
      from: "2026-10-01T00:00:00.000Z",
      to: "2026-10-03T00:00:00.000Z",
      timezone: "America/Costa_Rica",
      now: NOW,
    });
    expect(result).toMatchSnapshot();
  });

  it("los horarios por id de evento", async () => {
    const db = schedulingWorld();
    const result = await getPublicSlots(db.client, {
      eventTypeId: EVENT,
      from: "2026-10-01T00:00:00.000Z",
      to: "2026-10-02T00:00:00.000Z",
      timezone: "America/Argentina/Buenos_Aires",
      now: NOW,
    });
    expect(result).toMatchSnapshot();
  });

  it("la reserva pública y lo que queda escrito", async () => {
    const db = schedulingWorld();
    const result = await createBooking(db.client, {
      username: "ana",
      slug: "llamada-de-triaje",
      startUtc: START,
      inviteeTz: "America/Costa_Rica",
      origin: "public_page",
      now: NOW,
      responses: { name: "Persona Uno", email: "uno@ejemplo.com" },
    });
    expect(result.ok).toBe(true);
    const booking = { ...db.rows("bookings")[0] };
    delete booking.id;
    delete booking.uid;
    expect(booking).toMatchSnapshot();
    expect({ ...result, uid: "<uid>", bookingId: "<id>" }).toMatchSnapshot();
  });

  it("la reserva por id (agendar a mano) usa al dueño del evento", async () => {
    const db = schedulingWorld();
    const result = await createBooking(db.client, {
      eventTypeId: EVENT,
      startUtc: START,
      inviteeTz: "America/Costa_Rica",
      origin: "manual",
      now: NOW,
      ignoreMinimumNotice: true,
      responses: { name: "Persona Dos", email: "dos@ejemplo.com" },
    });
    expect(result.ok).toBe(true);
    expect(db.rows("bookings")[0].host_user_id).toMatchSnapshot();
    expect(db.rows("bookings")[0].metadata).toMatchSnapshot();
  });

  it("el horario tomado devuelve slot_taken o slot_unavailable igual que hoy", async () => {
    const db = schedulingWorld();
    const first = await createBooking(db.client, {
      username: "ana",
      slug: "llamada-de-triaje",
      startUtc: START,
      inviteeTz: "America/Costa_Rica",
      origin: "public_page",
      now: NOW,
      responses: { name: "Persona Uno", email: "uno@ejemplo.com" },
    });
    expect(first.ok).toBe(true);
    const second = await createBooking(db.client, {
      username: "ana",
      slug: "llamada-de-triaje",
      startUtc: START,
      inviteeTz: "America/Costa_Rica",
      origin: "public_page",
      now: NOW,
      responses: { name: "Persona Tres", email: "tres@ejemplo.com" },
    });
    expect(second).toMatchSnapshot();
  });

  it("lo que ve la página pública", async () => {
    const db = schedulingWorld();
    expect(await getPublicEvent(db.client, "ana", "llamada-de-triaje")).toMatchSnapshot();
  });
});
