/**
 * Los jobs de agenda: que el evento llegue a Google, que un error temporal se
 * reintente a 1, 5 y 15 minutos, y que uno permanente avise a la persona.
 *
 * Google esta simulado: ningun test toca la red.
 */

import { describe, expect, it, vi, beforeEach } from "vitest";
import { memoryDb } from "@/lib/agent/testing/memory-db";
import { GoogleCalendarError } from "@/lib/google-calendar/errors";

const createEvent = vi.fn();
const updateEvent = vi.fn();
const deleteEvent = vi.fn();

vi.mock("@/lib/google-calendar/client", () => ({
  createEvent: (...args: unknown[]) => createEvent(...args),
  updateEvent: (...args: unknown[]) => updateEvent(...args),
  deleteEvent: (...args: unknown[]) => deleteEvent(...args),
}));

const {
  handleBookingGoogleSync,
  handleBookingEnded,
  nextSyncRunAt,
  buildDescription,
  googleEventTimezone,
  inviteeTimeLine,
  SYNC_RETRY_MINUTES,
} = await import("./booking-sync");

const WS = "ws-1";
const HOST = "user-1";

function world(booking: Record<string, unknown> = {}) {
  return memoryDb({
    workspaces: [{ id: WS, scheduling_public_base_url: "https://agenda.ejemplo.com" }],
    scheduling_profiles: [{ workspace_id: WS, user_id: HOST, default_destination_calendar_id: "cal-1" }],
    calendars: [
      {
        id: "cal-1",
        workspace_id: WS,
        user_id: HOST,
        connection_id: "conn-1",
        external_calendar_id: "ana@ejemplo.com",
        is_active: true,
        can_write: true,
        access_role: "owner",
        is_primary: true,
      },
    ],
    event_types: [{ id: "ev-1", destination_calendar_id: null, conflict_calendar_ids: [], location_type: "google_meet" }],
    bookings: [
      {
        id: "bk-1",
        uid: "abcdefghijklmnopqrstuv",
        workspace_id: WS,
        host_user_id: HOST,
        event_type_id: "ev-1",
        title: "Llamada de triaje",
        start_at: "2026-10-01T15:00:00.000Z",
        end_at: "2026-10-01T15:30:00.000Z",
        host_timezone: "America/Costa_Rica",
        status: "scheduled",
        status_group: "upcoming",
        booker_name: "Juan Pérez",
        booker_email: "juan@ejemplo.com",
        booker_phone: "+50688887777",
        responses: { name: "Juan Pérez", email: "juan@ejemplo.com", notas: "Vengo de Instagram" },
        location_type: "google_meet",
        location_text: null,
        google_event_id: null,
        google_connection_id: null,
        google_calendar_id: null,
        meet_url: null,
        contact_id: "c-1",
        origin: "public",
        ...booking,
      },
    ],
    scheduled_jobs: [],
    audit_log: [],
    notifications: [],
  });
}

const ctx = (db: ReturnType<typeof memoryDb>, payload: Record<string, unknown>) => ({
  supabase: db.client,
  job: { id: "job-1", type: "booking_google_sync", payload, attempts: 0 },
});

beforeEach(() => {
  createEvent.mockReset();
  updateEvent.mockReset();
  deleteEvent.mockReset();
});

describe("nextSyncRunAt", () => {
  it("reintenta a 1, 5 y 15 minutos y despues se rinde", () => {
    const now = new Date("2026-10-01T12:00:00.000Z");
    expect(SYNC_RETRY_MINUTES).toEqual([1, 5, 15]);
    expect(nextSyncRunAt(0, now)?.toISOString()).toBe("2026-10-01T12:01:00.000Z");
    expect(nextSyncRunAt(1, now)?.toISOString()).toBe("2026-10-01T12:05:00.000Z");
    expect(nextSyncRunAt(2, now)?.toISOString()).toBe("2026-10-01T12:15:00.000Z");
    expect(nextSyncRunAt(3, now)).toBeNull();
  });
});

describe("buildDescription", () => {
  it("pone el contacto, las respuestas y los dos enlaces", () => {
    const text = buildDescription({
      bookerName: "Juan",
      bookerEmail: "juan@ejemplo.com",
      bookerPhone: null,
      responses: { name: "Juan", email: "juan@ejemplo.com", notas: "Hola" },
      manageUrl: "https://agenda.ejemplo.com/calendario/agenda/abc",
    });
    expect(text).toContain("Contacto: Juan");
    expect(text).toContain("· notas: Hola");
    // El nombre y el email no se repiten como respuesta.
    expect(text).not.toContain("· name:");
    expect(text).toContain("https://agenda.ejemplo.com/calendario/agenda/abc/reagendar");
  });
});

describe("buildDescription · HTML, WhatsApp y formulario", () => {
  const base = {
    bookerName: "Ana <b>",
    bookerEmail: "ana@ejemplo.com",
    bookerPhone: "+54 351 614 1192",
    responses: { name: "Ana", email: "ana@ejemplo.com", presupuesto: "Más de 1000 & algo" },
    manageUrl: "https://agenda.ejemplo.com/calendario/agenda/abc",
  };

  it("el teléfono abre WhatsApp y todo valor va escapado", () => {
    const html = buildDescription(base);
    expect(html).toContain('Teléfono: <a href="https://wa.me/543516141192">+54 351 614 1192</a>');
    expect(html).toContain("Contacto: Ana &lt;b&gt;");
    expect(html).toContain("Más de 1000 &amp; algo");
    expect(html).toContain('<a href="mailto:ana@ejemplo.com">ana@ejemplo.com</a>');
    expect(html).toContain('<a href="https://agenda.ejemplo.com/calendario/agenda/abc/reagendar">');
    expect(html).not.toContain("\n");
  });

  it("un @lid no se convierte en link", () => {
    const html = buildDescription({ ...base, bookerPhone: "123456789012345@lid" });
    expect(html).toContain("Teléfono: 123456789012345@lid");
    expect(html).not.toContain("wa.me");
  });

  it("las respuestas de la agenda llevan el texto de la pregunta", () => {
    const html = buildDescription({ ...base, fieldLabels: { presupuesto: "¿Cuánto querés invertir?" } });
    expect(html).toContain("· ¿Cuánto querés invertir?: Más de 1000 &amp; algo");
  });

  it("la sección del formulario no repite lo que ya se mostró", () => {
    const html = buildDescription({
      ...base,
      sections: [
        {
          title: "Formulario «Aplicación»",
          lines: [
            { key: "nombre", label: "Nombre", value: "Ana <b>" },
            { key: "tel", label: "WhatsApp", value: "+543516141192" },
            { key: "presupuesto", label: "Presupuesto", value: "otra cosa" },
            { key: "negocio", label: "¿A qué te dedicás?", value: "Coaching <script>" },
          ],
        },
      ],
    });
    expect(html).toContain("<b>Formulario «Aplicación»:</b>");
    expect(html).toContain("· ¿A qué te dedicás?: Coaching &lt;script&gt;");
    expect(html).not.toContain("· Nombre:");
    expect(html).not.toContain("· WhatsApp:");
    expect(html).not.toContain("· Presupuesto: otra cosa");
  });

  it("una sección que queda vacía no aparece", () => {
    const html = buildDescription({ ...base, sections: [{ title: "Formulario «X»", lines: [{ key: "a", label: "Email", value: "ANA@ejemplo.com" }] }] });
    expect(html).not.toContain("Formulario");
  });
});

describe("handleBookingGoogleSync · respuestas del formulario", () => {
  function withForm(booking: Record<string, unknown> = {}) {
    const db = world({ form_submission_id: "sub-1", ...booking });
    db.rows("event_types")[0].booking_fields = [{ id: "notas", identifier: "notas", label: "¿Algo más?", type: "long_text" }];
    db.rows("form_submissions").push({
      id: "sub-1",
      workspace_id: WS,
      form_id: "form-1",
      form_version_id: "ver-1",
      number: 12,
      answers: {
        negocio: { label: "¿A qué te dedicás?", type: "short_text", value: "Coaching" },
        utm_campaign: { label: "Campaña", type: "hidden", value: "verano" },
      },
    });
    db.rows("forms").push({ id: "form-1", workspace_id: WS, name: "Aplicación" });
    db.rows("form_versions").push({ id: "ver-1", form_id: "form-1", definition: { fields: [{ key: "negocio" }, { key: "utm_campaign" }] } });
    return db;
  }

  it("al crear, la descripción suma las respuestas visibles del formulario y el texto de la pregunta", async () => {
    const db = withForm();
    createEvent.mockResolvedValue({ eventId: "gev-1", iCalUID: "gev-1@google.com", meetUrl: null });
    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "create" }));
    const [, , , body] = createEvent.mock.calls[0];
    expect(body.description).toContain("· ¿Algo más?: Vengo de Instagram");
    expect(body.description).toContain("<b>Formulario «Aplicación»:</b>");
    expect(body.description).toContain("· ¿A qué te dedicás?: Coaching");
    expect(body.description).not.toContain("verano");
  });

  it("refresh_description reescribe solo la descripción, sin avisar al invitado", async () => {
    const db = withForm({ google_event_id: "gev-1", google_connection_id: "conn-1", google_calendar_id: "cal-1" });
    updateEvent.mockResolvedValue({ meetUrl: null });
    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "refresh_description" }));
    const [, , , eventId, body] = updateEvent.mock.calls[0];
    expect(eventId).toBe("gev-1");
    expect(body.sendUpdates).toBe("none");
    expect(body.startUtc).toBeUndefined();
    expect(body.description).toContain("Coaching");
  });

  it("refresh_description sin evento todavía no hace nada", async () => {
    const db = withForm();
    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "refresh_description" }));
    expect(updateEvent).not.toHaveBeenCalled();
    expect(createEvent).not.toHaveBeenCalled();
  });
});

describe("handleBookingGoogleSync · crear", () => {
  it("una reserva publica pasada del tope de emails por direccion no invita al invitado (Google no le escribe)", async () => {
    const db = world({ metadata: { guest_emails_suppressed: true } });
    createEvent.mockResolvedValue({ eventId: "gev-1", iCalUID: "gev-1@google.com", meetUrl: null });

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "create" }));

    const [, , , body] = createEvent.mock.calls[0];
    expect(body.attendeeEmail).toBeNull();
  });

  it("crea el evento y guarda el id, el iCalUID y el Meet", async () => {
    const db = world();
    createEvent.mockResolvedValue({ eventId: "gev-1", iCalUID: "gev-1@google.com", meetUrl: "https://meet.google.com/abc-defg-hij" });

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "create" }));

    expect(createEvent).toHaveBeenCalledTimes(1);
    const [, connectionId, externalId, body] = createEvent.mock.calls[0];
    expect(connectionId).toBe("conn-1");
    expect(externalId).toBe("ana@ejemplo.com");
    expect(body).toMatchObject({ bookingUid: "abcdefghijklmnopqrstuv", attendeeEmail: "juan@ejemplo.com", timeZone: "America/Costa_Rica" });
    expect(body.location).toEqual({ kind: "google_meet" });

    const booking = db.rows("bookings")[0];
    expect(booking.google_event_id).toBe("gev-1");
    expect(booking.ical_uid).toBe("gev-1@google.com");
    expect(booking.meet_url).toBe("https://meet.google.com/abc-defg-hij");
    expect(booking.google_sync_status).toBe("synced");
    expect(db.rows("audit_log").map((r) => r.action)).toContain("booking.sync_ok");
  });

  it("sin calendario destino no reintenta: queda no aplicable", async () => {
    const db = world();
    db.tables.calendars = [];
    db.tables.scheduling_profiles[0].default_destination_calendar_id = null;

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "create" }));

    expect(createEvent).not.toHaveBeenCalled();
    expect(db.rows("bookings")[0].google_sync_status).toBe("not_applicable");
    expect(db.rows("scheduled_jobs")).toHaveLength(0);
  });

  it("una agenda cancelada no se crea", async () => {
    const db = world({ status: "cancelled_invitee", status_group: "cancelled" });
    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "create" }));
    expect(createEvent).not.toHaveBeenCalled();
  });
});

describe("handleBookingGoogleSync · errores", () => {
  it("un error temporal reagenda el intento siguiente y no marca fallida", async () => {
    const db = world();
    createEvent.mockRejectedValue(new GoogleCalendarError("Google no da más", "temporary", 503, "backendError"));

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "create", attempt: 0 }));

    const jobs = db.rows("scheduled_jobs");
    expect(jobs).toHaveLength(1);
    expect(jobs[0].type).toBe("booking_google_sync");
    expect(jobs[0].payload).toMatchObject({ booking_id: "bk-1", action: "create", attempt: 1 });
    expect(db.rows("bookings")[0].google_sync_status).not.toBe("failed");
    expect(db.rows("notifications")).toHaveLength(0);
  });

  it("agotados los tres reintentos, marca fallida y avisa a la persona", async () => {
    const db = world();
    createEvent.mockRejectedValue(new GoogleCalendarError("Google no da más", "temporary", 503, "backendError"));

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "create", attempt: 3 }));

    expect(db.rows("scheduled_jobs")).toHaveLength(0);
    expect(db.rows("bookings")[0].google_sync_status).toBe("failed");
    expect(db.rows("audit_log").map((r) => r.action)).toContain("booking.sync_failed");
    const notif = db.rows("notifications")[0];
    expect(notif.type).toBe("booking_sync_failed");
    expect(notif.recipient_id).toBe(HOST);
  });

  it("un error permanente no reintenta ni una vez", async () => {
    const db = world();
    createEvent.mockRejectedValue(new GoogleCalendarError("Sin permisos", "permanent", 403, "insufficientPermissions"));

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "create", attempt: 0 }));

    expect(db.rows("scheduled_jobs")).toHaveLength(0);
    expect(db.rows("bookings")[0].google_sync_status).toBe("failed");
  });
});

describe("handleBookingGoogleSync · mover y borrar", () => {
  it("mover manda el rango nuevo al evento que ya existe", async () => {
    const db = world({
      google_event_id: "gev-1",
      google_connection_id: "conn-1",
      google_calendar_id: "cal-1",
      start_at: "2026-10-02T16:00:00.000Z",
      end_at: "2026-10-02T16:30:00.000Z",
    });
    updateEvent.mockResolvedValue({ eventId: "gev-1", meetUrl: null });

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "update" }));

    const [, , , eventId, body] = updateEvent.mock.calls[0];
    expect(eventId).toBe("gev-1");
    expect(body).toMatchObject({ startUtc: "2026-10-02T16:00:00.000Z" });
    expect(db.rows("bookings")[0].google_sync_status).toBe("synced");
  });

  it("borrar deja la marca de borrado, incluso si la agenda esta cancelada", async () => {
    const db = world({
      status: "cancelled_invitee",
      status_group: "cancelled",
      google_event_id: "gev-1",
      google_connection_id: "conn-1",
      google_calendar_id: "cal-1",
    });
    deleteEvent.mockResolvedValue(undefined);

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "delete" }));

    expect(deleteEvent).toHaveBeenCalledTimes(1);
    expect(db.rows("bookings")[0].google_event_deleted_at).toBeTruthy();
  });

  it("borrar sin evento en Google no falla", async () => {
    const db = world();
    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "delete" }));
    expect(deleteEvent).not.toHaveBeenCalled();
    expect(db.rows("bookings")[0].google_sync_status).toBe("synced");
  });
});

describe("handleBookingGoogleSync · liberar espacio (Agenda v2)", () => {
  it("release manda transparency=transparent y sendUpdates=none", async () => {
    const db = world({ google_event_id: "gev-1", google_connection_id: "conn-1", google_calendar_id: "cal-1" });
    updateEvent.mockResolvedValue({ meetUrl: null });

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "release" }));

    expect(updateEvent).toHaveBeenCalledWith(expect.anything(), "conn-1", "ana@ejemplo.com", "gev-1", { transparency: "transparent", sendUpdates: "none" });
    expect(db.rows("bookings")[0].google_sync_status).toBe("synced");
  });

  it("occupy manda transparency=opaque", async () => {
    const db = world({ google_event_id: "gev-1", google_connection_id: "conn-1", google_calendar_id: "cal-1" });
    updateEvent.mockResolvedValue({ meetUrl: null });

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "occupy" }));

    expect(updateEvent).toHaveBeenCalledWith(expect.anything(), "conn-1", "ana@ejemplo.com", "gev-1", { transparency: "opaque", sendUpdates: "none" });
  });

  it("liberar sin evento en Google no llama a updateEvent: el efecto ya lo tiene la base", async () => {
    const db = world();
    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "release" }));
    expect(updateEvent).not.toHaveBeenCalled();
    expect(db.rows("bookings")[0].google_sync_status).toBe("synced");
  });
});

describe("handleBookingGoogleSync · reasignar (Agenda v2)", () => {
  it("suma al nuevo anfitrión como invitado confirmado y libera la copia del organizador", async () => {
    const db = world({ google_event_id: "gev-1", google_connection_id: "conn-1", google_calendar_id: "cal-1" });
    updateEvent.mockResolvedValue({ meetUrl: null });

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "reassign", new_host_email: "nuevo@ejemplo.com", new_host_name: "Lucía" }));

    expect(updateEvent).toHaveBeenCalledWith(expect.anything(), "conn-1", "ana@ejemplo.com", "gev-1", {
      attendees: [{ email: "juan@ejemplo.com", displayName: "Juan Pérez" }, { email: "nuevo@ejemplo.com", displayName: "Lucía", responseStatus: "accepted" }],
      guestsCanModify: true,
      transparency: "transparent",
      sendUpdates: "none",
    });
    expect(db.rows("bookings")[0].google_sync_status).toBe("synced");
  });

  it("reasignar sin evento en Google no falla", async () => {
    const db = world();
    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "reassign", new_host_email: "nuevo@ejemplo.com" }));
    expect(updateEvent).not.toHaveBeenCalled();
    expect(db.rows("bookings")[0].google_sync_status).toBe("synced");
  });
});

describe("handleBookingGoogleSync · reasignar con reunión nueva", () => {
  const NUEVO = "user-2";
  const OLD = { old_connection_id: "conn-1", old_calendar_id: "cal-1", old_event_id: "gev-1" };

  /** La agenda ya es del nuevo anfitrión; el evento de Google sigue siendo el del anterior. */
  function rehostWorld(booking: Record<string, unknown> = {}) {
    const db = world({ host_user_id: NUEVO, google_event_id: "gev-1", google_connection_id: "conn-1", google_calendar_id: "cal-1", meet_url: "https://meet.google.com/vie-jaaa-aaa", ...booking });
    db.tables.scheduling_profiles.push({ workspace_id: WS, user_id: NUEVO, default_destination_calendar_id: "cal-2" });
    db.tables.calendars.push({ id: "cal-2", workspace_id: WS, user_id: NUEVO, connection_id: "conn-2", external_calendar_id: "lucia@ejemplo.com", is_active: true, can_write: true, access_role: "owner", is_primary: true });
    return db;
  }

  it("crea la nueva en el calendario del nuevo anfitrión, guarda el Meet nuevo y borra la anterior con la cuenta vieja", async () => {
    const db = rehostWorld();
    const order: string[] = [];
    createEvent.mockImplementation(async () => {
      order.push("create");
      return { eventId: "gev-2", iCalUID: "gev-2@google.com", meetUrl: "https://meet.google.com/nue-vooo-ooo" };
    });
    deleteEvent.mockImplementation(async () => {
      order.push("delete");
    });

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "rehost", ...OLD }));

    expect(order).toEqual(["create", "delete"]);
    const [, connectionId, externalId, body] = createEvent.mock.calls[0];
    expect(connectionId).toBe("conn-2");
    expect(externalId).toBe("lucia@ejemplo.com");
    expect(body).toMatchObject({ attendeeEmail: "juan@ejemplo.com", location: { kind: "google_meet" } });
    expect(deleteEvent).toHaveBeenCalledWith(expect.anything(), "conn-1", "ana@ejemplo.com", "gev-1");

    const booking = db.rows("bookings")[0];
    expect(booking).toMatchObject({ google_event_id: "gev-2", google_connection_id: "conn-2", google_calendar_id: "cal-2", meet_url: "https://meet.google.com/nue-vooo-ooo", google_sync_status: "synced" });
  });

  it("el destino propio del evento es del anfitrión anterior: usa el calendario por defecto del nuevo", async () => {
    const db = rehostWorld();
    db.tables.event_types[0].destination_calendar_id = "cal-1";
    createEvent.mockResolvedValue({ eventId: "gev-2", iCalUID: "gev-2@google.com", meetUrl: null });

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "rehost", ...OLD }));

    expect(createEvent.mock.calls[0][1]).toBe("conn-2");
  });

  it("un reintento después de crear no vuelve a crear: solo termina de borrar", async () => {
    const db = rehostWorld({ google_event_id: "gev-2", google_connection_id: "conn-2", google_calendar_id: "cal-2" });

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "rehost", ...OLD, attempt: 1 }));

    expect(createEvent).not.toHaveBeenCalled();
    expect(deleteEvent).toHaveBeenCalledWith(expect.anything(), "conn-1", "ana@ejemplo.com", "gev-1");
  });

  it("si el nuevo no tiene calendario, no borra la anterior y queda fallida", async () => {
    const db = world({ host_user_id: NUEVO, google_event_id: "gev-1", google_connection_id: "conn-1", google_calendar_id: "cal-1" });

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "rehost", ...OLD }));

    expect(createEvent).not.toHaveBeenCalled();
    expect(deleteEvent).not.toHaveBeenCalled();
    expect(db.rows("bookings")[0].google_sync_status).toBe("failed");
    expect(db.rows("bookings")[0].google_event_id).toBe("gev-1");
  });

  it("si el espacio estaba liberado, la reunión nueva también queda «Disponible»", async () => {
    const db = rehostWorld({ slot_released_at: "2026-09-30T12:00:00.000Z" });
    createEvent.mockResolvedValue({ eventId: "gev-2", iCalUID: "gev-2@google.com", meetUrl: null });
    updateEvent.mockResolvedValue({ meetUrl: null });

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "rehost", ...OLD }));

    expect(updateEvent).toHaveBeenCalledWith(expect.anything(), "conn-2", "lucia@ejemplo.com", "gev-2", { transparency: "transparent", sendUpdates: "none" });
  });
});

describe("handleBookingEnded", () => {
  it("emite booking_ended con el evento y el anfitrion", async () => {
    const db = world();
    db.tables.automation_events = [];
    await handleBookingEnded({ supabase: db.client, job: { id: "j", type: "booking_ended", payload: { booking_id: "bk-1" }, attempts: 0 } });

    const events = db.rows("automation_events");
    expect(events).toHaveLength(1);
    expect(events[0].event_type).toBe("booking_ended");
    expect(events[0].contact_id).toBe("c-1");
    expect(events[0].payload).toMatchObject({ booking_id: "bk-1", event_type_id: "ev-1", host_user_id: HOST, origin: "public" });
  });

  it("una agenda cancelada no emite nada", async () => {
    const db = world({ status: "cancelled_invitee", status_group: "cancelled" });
    db.tables.automation_events = [];
    await handleBookingEnded({ supabase: db.client, job: { id: "j", type: "booking_ended", payload: { booking_id: "bk-1" }, attempts: 0 } });
    expect(db.rows("automation_events")).toHaveLength(0);
  });
});

describe("la zona del invitado en Google", () => {
  it("el evento se marca con la zona del invitado, y si no hay, la del anfitrion", () => {
    expect(googleEventTimezone({ booker_timezone: "America/Mexico_City", host_timezone: "America/Argentina/Buenos_Aires" })).toBe("America/Mexico_City");
    expect(googleEventTimezone({ booker_timezone: null, host_timezone: "America/Argentina/Buenos_Aires" })).toBe("America/Argentina/Buenos_Aires");
    expect(googleEventTimezone({ booker_timezone: "basura", host_timezone: "America/Lima" })).toBe("America/Lima");
    expect(googleEventTimezone({})).toBe("UTC");
  });

  it("la hora se escribe en la descripcion solo si las zonas son distintas", () => {
    const start_at = "2026-10-06T20:00:00.000Z";
    const line = inviteeTimeLine({ start_at, booker_timezone: "America/Mexico_City", host_timezone: "America/Argentina/Buenos_Aires" });
    expect(line).toContain("14:00");
    expect(line).toContain("Ciudad de México");
    expect(inviteeTimeLine({ start_at, booker_timezone: "America/Lima", host_timezone: "America/Lima" })).toBeNull();
    expect(inviteeTimeLine({ start_at, booker_timezone: null, host_timezone: "America/Lima" })).toBeNull();

    const text = buildDescription({ bookerName: "Ana", bookerEmail: null, bookerPhone: null, responses: {}, manageUrl: "https://x/y", inviteeTime: line });
    expect(text.split("<br>")[0]).toBe(`Hora del invitado: ${line}`);
  });
});

describe("handleBookingGoogleSync · reunión pasada desde Google (00510)", () => {
  const imported = (organizer_self: boolean) => ({
    metadata: { google_import: { calendar_id: "cal-1", connection_id: "conn-1", event_id: "gev-9", ical_uid: "gev-9@google.com", organizer_self } },
  });

  it("al crear NO crea otro evento: vincula el que ya existe", async () => {
    const db = world(imported(true));
    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "create" }));
    expect(createEvent).not.toHaveBeenCalled();
    expect(db.rows("bookings")[0]).toMatchObject({ google_event_id: "gev-9", google_calendar_id: "cal-1", google_sync_status: "synced" });
  });

  it("al mover solo cambia el horario (no pisa la descripción de Google)", async () => {
    const db = world(imported(true));
    updateEvent.mockResolvedValue({ meetUrl: null });
    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "update" }));
    const [, , , eventId, body] = updateEvent.mock.calls[0];
    expect(eventId).toBe("gev-9");
    expect(body.description).toBeUndefined();
    expect(body.startUtc).toBe("2026-10-01T15:00:00.000Z");
  });

  it("refresh_description no toca un evento que vino de Google", async () => {
    const db = world({ ...imported(true), google_event_id: "gev-9", google_connection_id: "conn-1", google_calendar_id: "cal-1" });
    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "refresh_description" }));
    expect(updateEvent).not.toHaveBeenCalled();
  });

  it("si el evento lo organiza otra persona, no se escribe en Google", async () => {
    const db = world({ ...imported(false), google_event_id: "gev-9", google_connection_id: "conn-1", google_calendar_id: "cal-1" });
    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "update" }));
    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "delete" }));
    expect(updateEvent).not.toHaveBeenCalled();
    expect(deleteEvent).not.toHaveBeenCalled();
  });
});

describe("handleBookingGoogleSync · cambiar la ubicación desde el panel", () => {
  const linked = { google_event_id: "gev-1", google_connection_id: "conn-1", google_calendar_id: "cal-1" };

  it("pasar a Meet pide un Meet nuevo con el requestId del job y guarda el link", async () => {
    const db = world({ ...linked, location_type: "google_meet", location_text: null, meet_url: null });
    updateEvent.mockResolvedValue({ meetUrl: "https://meet.google.com/nue-vooo-mee" });

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "update", conference: "create", conference_request_id: "req-9", location_changed: true }));

    const [, , , , body] = updateEvent.mock.calls[0];
    expect(body).toMatchObject({ locationText: null, conference: { kind: "create", requestId: "req-9" } });
    expect(db.rows("bookings")[0].meet_url).toBe("https://meet.google.com/nue-vooo-mee");
  });

  it("sacar el Meet manda el lugar nuevo y deja el link vacío", async () => {
    const db = world({ ...linked, location_type: "manual", location_text: "https://zoom.us/j/1", meet_url: null });
    updateEvent.mockResolvedValue({ meetUrl: null });

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "update", conference: "remove", location_changed: true }));

    const [, , , , body] = updateEvent.mock.calls[0];
    expect(body).toMatchObject({ locationText: "https://zoom.us/j/1", conference: { kind: "remove" } });
    expect(db.rows("bookings")[0].meet_url).toBeNull();
  });

  it("un update sin cambio de conferencia no toca el Meet (mover la reunión sigue igual)", async () => {
    const db = world({ ...linked, meet_url: "https://meet.google.com/vie-jooo-mee" });
    updateEvent.mockResolvedValue({ meetUrl: null });

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "update" }));

    const [, , , , body] = updateEvent.mock.calls[0];
    expect(body.conference).toBeUndefined();
    expect(db.rows("bookings")[0].meet_url).toBe("https://meet.google.com/vie-jooo-mee");
  });

  it("una reunión pasada desde Google suma la ubicación solo si cambió", async () => {
    const imported = { google_import: { calendar_id: "cal-1", connection_id: "conn-1", event_id: "gev-1", organizer_self: true } };
    const db = world({ ...linked, metadata: imported, location_type: "manual", location_text: "Oficina" });
    updateEvent.mockResolvedValue({ meetUrl: null });

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "update" }));
    expect(updateEvent.mock.calls[0][4].locationText).toBeUndefined();

    await handleBookingGoogleSync(ctx(db, { booking_id: "bk-1", action: "update", location_changed: true }));
    expect(updateEvent.mock.calls[1][4].locationText).toBe("Oficina");
  });
});
