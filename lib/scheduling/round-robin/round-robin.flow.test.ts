/**
 * Un evento rotatorio de punta a punta (00557), contra la base en memoria: horarios, reserva
 * pública y a mano, reparto parejo, prioridad, persona elegida a mano, responsable del contacto y
 * reagendar. La transacción real (bloqueo y concurrencia) la prueba scripts/verify-round-robin.mjs.
 *
 * Google está simulado: los calendarios no revisan conflictos, así ningún test toca la red.
 */

import { beforeEach, describe, expect, it } from "vitest";
import { createBooking } from "@/lib/scheduling/booking/create";
import { rescheduleBooking } from "@/lib/scheduling/booking/reschedule";
import { getPublicEvent, getPublicSlots } from "@/lib/scheduling/slots-service";
import { resetBusyCache } from "@/lib/scheduling/data/slots-input";
import { schedulingWorld, WS, HOST } from "@/lib/scheduling/testing/world";
import { defaultWeeklyHours } from "@/lib/scheduling/availability-schema";
import { defaultBookingFields } from "@/lib/scheduling/booking-fields";
import { defaultRoundRobinSettings, newParticipant, type RoundRobinSettings } from "./settings";
import { readRoundRobinMeta } from "./reason";

// Jueves 1 de octubre de 2026, 10:00 en Costa Rica (UTC-6) = 16:00 UTC.
const NOW = new Date("2026-09-30T16:00:00.000Z");
const SLOT_1 = "2026-10-01T16:00:00.000Z";
const SLOT_2 = "2026-10-01T17:00:00.000Z";
const SLOT_3 = "2026-10-01T18:00:00.000Z";
const SLOT_4 = "2026-10-01T19:00:00.000Z";
const A = HOST; // "user-1"
const B = "user-2";
const RR = "ev-rr";

function rrWorld(over: Partial<RoundRobinSettings> = {}) {
  const db = schedulingWorld();
  const ws = db.rows("workspaces")[0];
  ws.scheduling_username = "negocio";
  ws.name = "Negocio de prueba";
  ws.brand_name = "Negocio de prueba";
  db.rows("scheduling_profiles").push({ id: "prof-2", workspace_id: WS, user_id: B, username: "persona-dos", display_name: "Persona Dos", is_active: true, default_destination_calendar_id: "cal-2" });
  db.rows("availability_schedules").push({
    id: "sch-2", workspace_id: WS, user_id: B, name: "Horario", timezone: "America/Costa_Rica", is_default: true,
    weekly_hours: defaultWeeklyHours(), date_overrides: [], deleted_at: null, created_at: "2026-09-01T00:00:00.000Z",
  });
  db.rows("oauth_connections").push({ id: "conn-2", workspace_id: WS, user_id: B, provider: "google_calendar", status: "active", granted_scopes: ["https://www.googleapis.com/auth/calendar.events"], external_account_id: "sub-2" });
  db.rows("calendars").push({ id: "cal-2", workspace_id: WS, user_id: B, connection_id: "conn-2", external_calendar_id: "dos@ejemplo.com", name: "dos@ejemplo.com", is_active: true, can_write: true, access_role: "owner", is_primary: true, check_conflicts: false });
  for (const user_id of [A, B]) {
    (db.rows("workspace_members") as Record<string, unknown>[]).push({ workspace_id: WS, user_id, role: "member" });
  }
  const base = db.rows("event_types")[0];
  db.rows("event_types").push({
    ...base,
    id: RR,
    owner_user_id: null,
    scheduling_type: "round_robin",
    round_robin: { ...defaultRoundRobinSettings("equal"), participants: [newParticipant(A), newParticipant(B)], ...over },
    title: "Llamada de ventas",
    slug: "ventas",
    location_type: "manual",
    location_text: "Zoom",
    schedule_id: null,
    destination_calendar_id: null,
    conflict_calendar_ids: [],
    booking_fields: defaultBookingFields(),
  });
  return db;
}

const book = (db: ReturnType<typeof rrWorld>, startUtc: string, email: string, extra: Record<string, unknown> = {}) =>
  createBooking(db.client, {
    username: "negocio",
    slug: "ventas",
    startUtc,
    inviteeTz: "America/Costa_Rica",
    origin: "public_page",
    now: NOW,
    responses: { name: "Persona", email },
    ...extra,
  });

const hostOf = (db: ReturnType<typeof rrWorld>, bookingId: string | null) => db.rows("bookings").find((b) => b.id === bookingId)?.host_user_id;

beforeEach(() => resetBusyCache());

describe("evento rotatorio", () => {
  it("la página pública muestra el negocio, no una persona", async () => {
    const db = rrWorld();
    const event = await getPublicEvent(db.client, "negocio", "ventas");
    expect(event?.hostName).toBe("Negocio de prueba");
  });

  it("ofrece horarios: los de cualquiera de las dos personas", async () => {
    const db = rrWorld();
    const result = await getPublicSlots(db.client, { username: "negocio", slug: "ventas", from: "2026-10-01T00:00:00.000Z", to: "2026-10-02T00:00:00.000Z", timezone: "America/Costa_Rica", now: NOW });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const starts = Object.values(result.slots).flat().map((s) => s.startUtc);
    expect(starts).toContain(SLOT_1);
  });

  it("«Por igual»: dos reservas al mismo horario van a las dos personas; la tercera no entra", async () => {
    const db = rrWorld();
    const r1 = await book(db, SLOT_1, "uno@ejemplo.com");
    const r2 = await book(db, SLOT_1, "dos@ejemplo.com");
    const r3 = await book(db, SLOT_1, "tres@ejemplo.com");
    expect(r1.ok && r2.ok).toBe(true);
    if (!r1.ok || !r2.ok) return;
    expect(new Set([hostOf(db, r1.bookingId), hostOf(db, r2.bookingId)])).toEqual(new Set([A, B]));
    expect(r3.ok).toBe(false);
    // El motivo queda en la reunión.
    const meta = readRoundRobinMeta(db.rows("bookings").find((b) => b.id === r1.bookingId)?.metadata);
    expect(meta?.how).toBe("rule");
  });

  it("«Por igual»: cuatro reservas en horarios distintos quedan 2 y 2", async () => {
    const db = rrWorld();
    const results = [];
    for (const [i, slot] of [SLOT_1, SLOT_2, SLOT_3, SLOT_4].entries()) results.push(await book(db, slot, `p${i}@ejemplo.com`));
    const hosts = results.map((r) => (r.ok ? hostOf(db, r.bookingId) : null));
    expect(hosts.filter((h) => h === A)).toHaveLength(2);
    expect(hosts.filter((h) => h === B)).toHaveLength(2);
  });

  it("«Por prioridad»: siempre la de mayor prioridad libre, sin tope", async () => {
    const db = rrWorld({ mode: "priority", participants: [{ ...newParticipant(A), priority: 5 }, { ...newParticipant(B), priority: 1 }] });
    for (const [i, slot] of [SLOT_1, SLOT_2, SLOT_3].entries()) {
      const r = await book(db, slot, `p${i}@ejemplo.com`);
      expect(r.ok && hostOf(db, r.bookingId)).toBe(B);
    }
  });

  it("un participante pausado no recibe", async () => {
    const db = rrWorld({ participants: [newParticipant(A), { ...newParticipant(B), active: false }] });
    const r = await book(db, SLOT_1, "uno@ejemplo.com");
    expect(r.ok && hostOf(db, r.bookingId)).toBe(A);
  });

  it("elegida a mano (RR-10): va a esa persona y queda como «manual»", async () => {
    const db = rrWorld();
    const r = await createBooking(db.client, {
      eventTypeId: RR,
      startUtc: SLOT_1,
      inviteeTz: "America/Costa_Rica",
      origin: "manual",
      now: NOW,
      ignoreMinimumNotice: true,
      hostOverride: B,
      responses: { name: "Persona", email: "uno@ejemplo.com" },
    });
    expect(r.ok && hostOf(db, r.bookingId)).toBe(B);
    if (!r.ok) return;
    expect(readRoundRobinMeta(db.rows("bookings").find((b) => b.id === r.bookingId)?.metadata)?.how).toBe("manual");
  });

  it("responsable del contacto libre (RR-08, «A él si está libre»): va a él aunque no le toque", async () => {
    const db = rrWorld();
    // B ya tiene una reunión: por igual le tocaría a A.
    await book(db, SLOT_2, "previa@ejemplo.com", { hostOverride: B, origin: "manual", ignoreMinimumNotice: true });
    db.rows("contacts").push({ id: "c-dueno", workspace_id: WS, name: "Con dueño", email: "dueno@ejemplo.com", phone: null, vendedor_id: B, setter_id: null, deleted_at: null });
    // El contacto ya se conoce (agendar a mano): su vendedor está libre a esa hora.
    const r = await createBooking(db.client, {
      eventTypeId: RR,
      startUtc: SLOT_1,
      inviteeTz: "America/Costa_Rica",
      origin: "manual",
      now: NOW,
      ignoreMinimumNotice: true,
      contactId: "c-dueno",
      responses: { name: "Con dueño", email: "dueno@ejemplo.com" },
    });
    expect(r.ok && hostOf(db, r.bookingId)).toBe(B);
    if (!r.ok) return;
    expect(readRoundRobinMeta(db.rows("bookings").find((b) => b.id === r.bookingId)?.metadata)?.how).toBe("owner");
  });

  it("reagendar con «la misma persona»: la reunión no cambia de persona", async () => {
    const db = rrWorld();
    const r = await book(db, SLOT_1, "uno@ejemplo.com");
    if (!r.ok || !r.uid) throw new Error("no se creó");
    const before = hostOf(db, r.bookingId);
    const moved = await rescheduleBooking(db.client, { uid: r.uid, startUtc: SLOT_3, by: "invitee", now: NOW });
    expect(moved.ok).toBe(true);
    expect(hostOf(db, r.bookingId)).toBe(before);
  });

  it("reagendar con «volver a repartir»: pasa a quien le toca, en la misma fila", async () => {
    const db = rrWorld({ on_reschedule: "redistribute" });
    // A recibe dos reuniones a mano: al repartir de nuevo, le toca a B.
    const first = await book(db, SLOT_1, "uno@ejemplo.com", { hostOverride: A, origin: "manual", ignoreMinimumNotice: true });
    await book(db, SLOT_2, "dos@ejemplo.com", { hostOverride: A, origin: "manual", ignoreMinimumNotice: true });
    if (!first.ok || !first.uid) throw new Error("no se creó");
    const moved = await rescheduleBooking(db.client, { uid: first.uid, startUtc: SLOT_4, by: "invitee", now: NOW });
    expect(moved.ok).toBe(true);
    const row = db.rows("bookings").find((b) => b.id === first.bookingId);
    expect(row?.host_user_id).toBe(B);
    expect(row?.status).toBe("rescheduled");
    expect(readRoundRobinMeta(row?.metadata)?.how).toBe("rule");
  });
});
