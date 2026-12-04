/**
 * Reabrir una agenda cancelada: qué queda escrito, qué se programa y qué NO se repite. Google está simulado.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { schedulingWorld, EVENT, HOST } from "@/lib/scheduling/testing/world";
import { resetBusyCache } from "@/lib/scheduling/data/slots-input";
import { groupOf } from "@/lib/scheduling/booking-status";

vi.mock("@/lib/scheduling/notifications", () => ({ notifyBooking: vi.fn(async () => {}) }));

const { reopenBooking, REOPEN_OVERLAP_MESSAGE, REOPEN_SERIES_MESSAGE } = await import("./reopen");

const NOW = new Date("2026-09-30T16:00:00.000Z");
const START = "2026-10-01T16:00:00.000Z";
const END = "2026-10-01T16:30:00.000Z";

function withCancelled(over: Record<string, unknown> = {}) {
  const status = (over.status as string) ?? "cancelled_other";
  return schedulingWorld({
    bookings: [
      {
        id: "bk-1",
        uid: "abcdefghijklmnopqrstuv",
        workspace_id: "ws-1",
        event_type_id: EVENT,
        host_user_id: HOST,
        contact_id: "c-1",
        title: "Llamada de triaje",
        start_at: START,
        end_at: END,
        booker_timezone: "America/Costa_Rica",
        host_timezone: "America/Costa_Rica",
        booker_name: "Juan",
        booker_email: "juan@ejemplo.com",
        booker_phone: null,
        responses: {},
        origin: "public_page",
        location_type: "google_meet",
        location_text: null,
        reschedule_count: 0,
        google_event_id: "gev-borrado",
        google_sync_status: "synced",
        cancelled_at: "2026-09-29T10:00:00.000Z",
        cancelled_by_type: "host",
        cancelled_by_user_id: HOST,
        cancellation_reason: "Cancelada en Google Calendar",
        metadata: {},
        created_at: "2026-09-20T10:00:00.000Z",
        ...over,
        status,
        status_group: groupOf(status as never),
      },
    ],
    contacts: [{ id: "c-1", workspace_id: "ws-1", email: "juan@ejemplo.com", phone: null }],
  });
}

beforeEach(() => resetBusyCache());

describe("reopenBooking", () => {
  it("sin Google: vuelve a activa, limpia la cancelación, programa el fin y no repite «agenda creada»", async () => {
    const db = withCancelled();
    const result = await reopenBooking(db.client, { bookingId: "bk-1", status: "confirmed", recreateGoogle: false, actorUserId: HOST, now: NOW });
    expect(result).toEqual({ ok: true, bookingId: "bk-1", google: "not_recreated" });

    const bk = db.rows("bookings")[0];
    expect(bk.status).toBe("confirmed");
    expect(bk.cancelled_at).toBeNull();
    expect(bk.cancelled_by_type).toBeNull();
    expect(bk.cancellation_reason).toBeNull();
    expect(bk.google_event_id).toBeNull();
    expect(bk.google_sync_status).toBe("not_applicable");
    expect(bk.status_changed_by).toBe(HOST);

    const jobs = db.rows("scheduled_jobs");
    expect(jobs.find((j) => j.type === "booking_ended")).toMatchObject({ run_at: END, status: "pending" });
    expect(jobs.some((j) => j.type === "booking_google_sync")).toBe(false);

    const events = db.rows("automation_events");
    expect(events.some((e) => e.event_type === "booking_created")).toBe(false);
    expect(events.find((e) => e.event_type === "booking_status_changed")?.payload).toMatchObject({
      booking_id: "bk-1",
      from_status: "cancelled_other",
      to_status: "confirmed",
      reopened: true,
    });

    const audit = db.rows("audit_log").find((a) => a.action === "booking.reopened");
    expect(audit?.changes).toEqual({ status: { old: "cancelled_other", new: "confirmed" } });
    expect(audit?.metadata).toMatchObject({ google: "not_recreated", previous_reason: "Cancelada en Google Calendar" });
  });

  it("con Google: encola crear el evento y deja la sincronización pendiente", async () => {
    const db = withCancelled();
    const result = await reopenBooking(db.client, { bookingId: "bk-1", status: "scheduled", recreateGoogle: true, actorUserId: HOST, now: NOW });
    expect(result).toMatchObject({ ok: true, google: "recreated" });
    expect(db.rows("bookings")[0].google_sync_status).toBe("pending");
    const sync = db.rows("scheduled_jobs").find((j) => j.type === "booking_google_sync");
    expect(sync?.payload).toMatchObject({ booking_id: "bk-1", action: "create" });
  });

  it("una reunión importada de Google no se recrea aunque se pida", async () => {
    const db = withCancelled({ metadata: { google_import: { connection_id: "conn-1", calendar_id: "cal-1", event_id: "ev-g", organizer_self: true } } });
    const result = await reopenBooking(db.client, { bookingId: "bk-1", status: "scheduled", recreateGoogle: true, actorUserId: HOST, now: NOW });
    expect(result).toMatchObject({ ok: true, google: "not_recreated" });
    expect(db.rows("scheduled_jobs").some((j) => j.type === "booking_google_sync")).toBe(false);
  });

  it("no reabre una reunión de una serie", async () => {
    const db = withCancelled({ metadata: { series_id: "serie-1" } });
    const result = await reopenBooking(db.client, { bookingId: "bk-1", status: "scheduled", recreateGoogle: false, actorUserId: HOST, now: NOW });
    expect(result).toEqual({ ok: false, status: 409, message: REOPEN_SERIES_MESSAGE });
    expect(db.rows("bookings")[0].status).toBe("cancelled_other");
  });

  it("no reabre una que no está cancelada", async () => {
    const db = withCancelled({ status: "scheduled", cancelled_at: null });
    const result = await reopenBooking(db.client, { bookingId: "bk-1", status: "confirmed", recreateGoogle: false, actorUserId: HOST, now: NOW });
    expect(result).toMatchObject({ ok: false, status: 409 });
  });

  it("a un resultado solo si ya empezó; a otra cancelada, nunca", async () => {
    const db = withCancelled();
    expect(await reopenBooking(db.client, { bookingId: "bk-1", status: "sale", recreateGoogle: false, actorUserId: HOST, now: NOW })).toMatchObject({ ok: false });
    expect(await reopenBooking(db.client, { bookingId: "bk-1", status: "cancelled_no_response", recreateGoogle: false, actorUserId: HOST, now: NOW })).toMatchObject({ ok: false });

    const after = new Date("2026-10-01T17:00:00.000Z");
    const result = await reopenBooking(db.client, { bookingId: "bk-1", status: "no_show", recreateGoogle: true, actorUserId: HOST, now: after });
    // Ya terminó: no se recrea en Google ni se programa el fin.
    expect(result).toMatchObject({ ok: true, google: "not_recreated" });
    expect(db.rows("scheduled_jobs").length).toBe(0);
  });

  it("la exclusión de la base (horario ocupado) da un mensaje claro", async () => {
    const db = withCancelled();
    const client = new Proxy(db.client, {
      get(target, prop) {
        if (prop !== "from") return Reflect.get(target, prop);
        return (table: string) => {
          const q = target.from(table as never);
          if (table !== "bookings") return q;
          return new Proxy(q, {
            get(t, p) {
              if (p !== "update") return Reflect.get(t, p);
              const chain = {
                eq: () => chain,
                select: async () => ({ data: null, error: { code: "23P01", message: "conflicting key value violates exclusion constraint" } }),
              };
              return () => chain;
            },
          });
        };
      },
    });
    const result = await reopenBooking(client as typeof db.client, { bookingId: "bk-1", status: "scheduled", recreateGoogle: false, actorUserId: HOST, now: NOW });
    expect(result).toEqual({ ok: false, status: 409, message: REOPEN_OVERLAP_MESSAGE });
  });
});
