/**
 * Unir una reunión con su respuesta de formulario: solo del mismo contacto, y al unirla se pide a Google que vuelva a
 * escribir la descripción (con las respuestas), sin avisar al invitado.
 */
import { describe, expect, it } from "vitest";
import { memoryDb } from "@/lib/agent/testing/memory-db";
import { linkBookingToSubmission } from "./booking-link";

function world(submissionContact: string | null) {
  return memoryDb({
    bookings: [{ id: "bk-1", workspace_id: "ws-1", contact_id: "c-1", form_submission_id: null }],
    form_submissions: [{ id: "sub-1", workspace_id: "ws-1", contact_id: submissionContact, number: 12 }],
    scheduled_jobs: [],
  });
}

describe("linkBookingToSubmission", () => {
  it("une la reunión y encola refresh_description", async () => {
    const db = world("c-1");
    expect(await linkBookingToSubmission(db.client, { bookingId: "bk-1", rid: "12" })).toBe("linked");
    expect(db.rows("bookings")[0].form_submission_id).toBe("sub-1");
    const job = db.rows("scheduled_jobs")[0];
    expect(job).toMatchObject({ type: "booking_google_sync", dedupe_key: "booking-desc:bk-1" });
    expect(job.payload).toEqual({ booking_id: "bk-1", action: "refresh_description" });
  });

  it("una respuesta de otro contacto no se une ni encola nada", async () => {
    const db = world("c-2");
    expect(await linkBookingToSubmission(db.client, { bookingId: "bk-1", rid: "12" })).toBe("other_contact");
    expect(db.rows("bookings")[0].form_submission_id).toBeNull();
    expect(db.rows("scheduled_jobs")).toHaveLength(0);
  });

  it("un rid inválido no consulta nada", async () => {
    const db = world("c-1");
    expect(await linkBookingToSubmission(db.client, { bookingId: "bk-1", rid: "abc" })).toBe("no_rid");
  });
});
