/**
 * Crear una agenda (F26). Lo usan la pagina publica, el agendar manual (F37)
 * y el agente (F55): los tres pasan por aca.
 *
 * El orden importa:
 *   1. Validar la entrada con el esquema del formulario del evento.
 *   2. Antispam (campo trampa y tope por IP), solo para lo publico.
 *   3. Recalcular en el SERVIDOR que el horario siga libre, con datos frescos
 *      de Google. El cliente nunca decide si un horario es valido.
 *   4. La RPC `create_booking`: contacto, asignacion, agenda, historial,
 *      evento de automatizacion y jobs, en UNA transaccion.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/types/database";
import { buildBookingSchema, contactDataFromResponses } from "@/lib/scheduling/booking-fields";
import { availableSlots, isSlotAvailable } from "@/lib/scheduling/slots";
import { categorySnapshot } from "@/lib/scheduling/categories";
import { listCategories, toCategoryRow } from "@/lib/scheduling/data/event-types";
import { buildSlotsInput, findPublicEvent } from "@/lib/scheduling/data/slots-input";
import { pickNextSlots, suggestNextSlots } from "@/lib/scheduling/next-slots";
import { checkRateLimit, newBookingUid, HONEYPOT_FIELD } from "@/lib/scheduling/antispam";
import { minutesToWallTime } from "@/lib/scheduling/time/tz";
import { syncRelativeJobs } from "@/lib/scheduling/automation/relative";
// Se reexporta: vive en phone-countries porque tambien la usa el formulario
// publico, que corre en el navegador (ver lib/vault-boundary.test.ts).
import { countryFromTimezone } from "@/lib/scheduling/phone-countries";
import { isSafeRedirectUrl } from "@/lib/scheduling/event-validation";
import { checkLimit } from "@/lib/antispam/rate-limit";
import { GUEST_EMAIL_LIMITS, GUEST_EMAIL_WINDOW_MS, GUEST_EMAILS_SUPPRESSED, guestEmailLimitKey } from "./guest-email-limit";
import { isRoundRobinEvent, loadRoundRobinTarget } from "@/lib/scheduling/round-robin/engine";
import { bookRoundRobin } from "@/lib/scheduling/round-robin/book";

export { countryFromTimezone };

type Db = SupabaseClient<Database>;

export interface CreateBookingInput {
  /** El evento, por usuario y slug (publico) o por id (manual y agente). */
  username?: string;
  slug?: string;
  eventTypeId?: string;
  startUtc: string;
  inviteeTz: string;
  responses: Record<string, unknown>;
  /** Contacto ya conocido: se saltea la deduplicacion (F37, F55). */
  contactId?: string | null;
  origin: "public_page" | "embed" | "manual" | "agent" | "api";
  /** La atribucion: UTM, ids de clic y de anuncio (strings) y, desde el Extra L, la primera visita (objeto). */
  utm?: Record<string, unknown>;
  referrerUrl?: string | null;
  /** La página donde se reservó: el booker la manda (Agenda v2); sin ella, no se guarda landing page. */
  landingPage?: string | null;
  /** El campo trampa del formulario publico. */
  honeypot?: unknown;
  /** La IP, para el tope. Solo en lo publico. */
  ip?: string | null;
  createdBy?: string | null;
  metadata?: Record<string, unknown>;
  /** Solo el equipo (F37). */
  ignoreMinimumNotice?: boolean;
  /** Eventos rotatorios, solo «Agendar a mano» con permiso (RR-10): la persona elegida a mano. */
  hostOverride?: string | null;
  now?: Date;
}

/** Sin email ni telefono no se agenda: no hay con que reconocer a la persona. */
const IDENTITY_REQUIRED_MESSAGE = "Necesitamos un email o un teléfono para agendar.";

export type CreateBookingResult =
  | { ok: true; uid: string; bookingId: string; contactId: string; startUtc: string; endUtc: string; redirectUrl: string | null; hostUserId?: string }
  /** El honeypot: se responde como si hubiera salido bien, sin crear nada. */
  | { ok: true; uid: null; bookingId: null; contactId: null; startUtc: string; endUtc: string; redirectUrl: null; ignored: true }
  | {
      ok: false;
      status: number;
      reason: "not_found" | "rate_limited" | "invalid" | "slot_taken" | "slot_unavailable" | "temporarily_unavailable";
      message?: string;
      fields?: Record<string, string>;
      /** con `slot_taken` o `slot_unavailable`, los huecos libres siguientes (UTC), a confirmar. */
      alternatives?: string[];
    };

export async function createBooking(service: Db, input: CreateBookingInput): Promise<CreateBookingResult> {
  const now = input.now ?? new Date();

  // 1. El evento.
  let event: Database["public"]["Tables"]["event_types"]["Row"] | null = null;
  let profile: Database["public"]["Tables"]["scheduling_profiles"]["Row"] | null = null;
  if (input.eventTypeId) {
    const { data: row } = await service.from("event_types").select("*").eq("id", input.eventTypeId).is("deleted_at", null).maybeSingle();
    if (!row) return { ok: false, status: 404, reason: "not_found" };
    event = row;
    // Un rotatorio (00557) no tiene dueño: la persona sale del reparto, más abajo.
    if (!isRoundRobinEvent(row)) {
      if (!row.owner_user_id) return { ok: false, status: 404, reason: "not_found" };
      const { data: p } = await service.from("scheduling_profiles").select("*").eq("workspace_id", row.workspace_id).eq("user_id", row.owner_user_id).maybeSingle();
      if (!p) return { ok: false, status: 404, reason: "not_found" };
      profile = p;
    }
  } else if (input.username && input.slug) {
    const found = await findPublicEvent(service, input.username, input.slug);
    if (!found) return { ok: false, status: 404, reason: "not_found" };
    event = found.event;
    profile = found.kind === "individual" ? found.profile : null;
  } else {
    return { ok: false, status: 404, reason: "not_found" };
  }

  const endUtc = new Date(new Date(input.startUtc).getTime() + event.duration_minutes * 60_000).toISOString();

  // 2. El campo trampa: respuesta falsa, sin crear nada.
  const honeypot = input.honeypot ?? (input.responses as Record<string, unknown>)[HONEYPOT_FIELD];
  if (typeof honeypot === "string" && honeypot.trim().length > 0) {
    return { ok: true, uid: null, bookingId: null, contactId: null, startUtc: input.startUtc, endUtc, redirectUrl: null, ignored: true };
  }

  // 3. El tope por IP (solo lo publico).
  if (input.ip && (input.origin === "public_page" || input.origin === "embed")) {
    const limit = await checkRateLimit(service, "create", input.ip, now);
    if (!limit.allowed) return { ok: false, status: 429, reason: "rate_limited", message: "Demasiados intentos. Probá de nuevo en un rato." };
  }

  // 4. Las respuestas de la reserva.
  const { data: workspace } = await service.from("workspaces").select("timezone").eq("id", event.workspace_id).maybeSingle();
  const fields = (event.booking_fields as unknown as Parameters<typeof buildBookingSchema>[0]) ?? [];
  const schema = buildBookingSchema(fields, { defaultCountry: countryFromTimezone(workspace?.timezone ?? null) });
  const parsed = schema.safeParse(input.responses);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path.join(".") || "_"] = issue.message;
    return { ok: false, status: 400, reason: "invalid", message: parsed.error.issues[0]?.message, fields: fieldErrors };
  }
  const responses = parsed.data as Record<string, unknown>;
  const contactData = contactDataFromResponses(responses);
  if (!input.contactId && !contactData.email && !contactData.phone) {
    return { ok: false, status: 422, reason: "invalid", message: IDENTITY_REQUIRED_MESSAGE };
  }

  // 4b. Un contacto que llega ya elegido (agendar a mano, el agente) tiene que ser de ESTE negocio y estar vivo:
  // `create_booking` es SECURITY DEFINER y completa los datos de ese contacto sin mirar el workspace. Un error de
  // la base no se toma como "no existe": no se agenda.
  if (input.contactId) {
    const { data: known, error: knownError } = await service
      .from("contacts")
      .select("id")
      .eq("id", input.contactId)
      .eq("workspace_id", event.workspace_id)
      .is("deleted_at", null)
      .maybeSingle();
    if (knownError) return { ok: false, status: 503, reason: "temporarily_unavailable" };
    if (!known) return { ok: false, status: 404, reason: "not_found", message: "No encontré ese contacto." };
  }

  // 5'. Un evento rotatorio: el reparto elige a la persona y la base crea la reunión (book_round_robin).
  if (isRoundRobinEvent(event)) {
    return createRoundRobin(service, event, input, { now, endUtc, responses, contactData });
  }
  if (!profile) return { ok: false, status: 404, reason: "not_found" };

  // 5. El horario, recalculado con datos frescos: Google sin cache.
  const from = new Date(new Date(input.startUtc).getTime() - 24 * 60 * 60 * 1000).toISOString();
  const to = new Date(new Date(endUtc).getTime() + 24 * 60 * 60 * 1000).toISOString();
  const built = await buildSlotsInput(service, event, profile, {
    from,
    to,
    inviteeTz: input.inviteeTz,
    now,
    freshGoogle: true,
    ignoreMinimumNotice: input.ignoreMinimumNotice,
  });
  if (!built.ok) {
    // Google no contesto: no se crea nada y se dice que vuelva a probar.
    return { ok: false, status: 503, reason: "temporarily_unavailable" };
  }
  if (!isSlotAvailable(built.input, input.startUtc)) {
    // con los datos frescos que ya se leyeron, los huecos siguientes salen sin otra consulta.
    const alternatives = pickNextSlots(availableSlots(built.input).map((s) => s.startUtc), input.startUtc);
    return { ok: false, status: 409, reason: "slot_unavailable", message: "Ese horario ya no está disponible.", alternatives };
  }

  // 5b. Tope de emails al invitado por direccion (solo lo publico): pasado, la reserva se guarda igual pero al
  // invitado no le sale nada (ni la invitacion de Google ni los emails de los flujos). Al publico no se le dice.
  let metadata = input.metadata ?? {};
  if (contactData.email && (input.origin === "public_page" || input.origin === "embed")) {
    const perAddress = await checkLimit(
      service,
      { key: guestEmailLimitKey(event.id, contactData.email), max: GUEST_EMAIL_LIMITS.perAddressPerDay, windowMs: GUEST_EMAIL_WINDOW_MS },
      now,
    );
    if (!perAddress.allowed) metadata = { ...metadata, [GUEST_EMAILS_SUPPRESSED]: true };
  }

  // 6. La transaccion.
  const categories = (await listCategories(service, event.workspace_id)).map(toCategoryRow);
  const uid = newBookingUid();
  const { data, error } = await service.rpc("create_booking", {
    p_workspace_id: event.workspace_id,
    p_event_type_id: event.id,
    p_host_user_id: profile.user_id,
    p_start_at: input.startUtc,
    p_end_at: endUtc,
    p_title: event.title,
    p_name: contactData.name || null,
    p_email: contactData.email,
    p_phone: contactData.phone,
    p_timezone: input.inviteeTz,
    p_host_timezone: built.context.hostTimezone,
    p_location_type: event.location_type,
    p_location_text: event.location_text,
    p_responses: responses as unknown as Json,
    p_origin: input.origin,
    p_utm: (input.utm ?? {}) as unknown as Json,
    p_referrer_url: input.referrerUrl ?? null,
    p_landing_page: input.landingPage ?? null,
    p_uid: uid,
    p_category_id: event.category_id,
    p_category_snapshot: categorySnapshot(event.category_id, categories) as unknown as Json,
    p_contact_assignment: event.contact_assignment,
    p_created_by: input.createdBy ?? null,
    p_contact_id: input.contactId ?? null,
    p_metadata: metadata as unknown as Json,
  });

  if (error) {
    // 23P01 = la exclusion: otro pedido gano la carrera por el mismo horario.
    if (error.code === "23P01") {
      // la otra reserva ya está guardada, así que el motor ya no ofrece este hueco: se proponen los siguientes.
      const alternatives = await suggestNextSlots(service, event, profile, {
        requestedUtc: input.startUtc,
        inviteeTz: input.inviteeTz,
        now,
        ignoreMinimumNotice: input.ignoreMinimumNotice,
      });
      return { ok: false, status: 409, reason: "slot_taken", message: "Ese horario se acaba de ocupar.", alternatives };
    }
    // CB001 = la regla unica de contactos (00203): sin un email ni un telefono valido no se puede identificar a
    // la persona, y una reserva no crea un contacto solo con el nombre.
    if (error.code === "CB001") return { ok: false, status: 422, reason: "invalid", message: IDENTITY_REQUIRED_MESSAGE };
    console.error("[agenda] create_booking fallo:", error.message);
    return { ok: false, status: 500, reason: "temporarily_unavailable" };
  }

  const result = data as unknown as { booking_id: string; contact_id: string };

  // Los avisos relativos (F44): "24 h antes" hay que agendarlo, no se puede
  // evaluar cuando llega el momento. Si falla, la agenda ya está creada: se
  // loguea y se sigue, porque perder un recordatorio no justifica perder la
  // reunión.
  try {
    await syncRelativeJobs(service, {
      id: result.booking_id,
      workspace_id: event.workspace_id,
      event_type_id: event.id,
      host_user_id: profile.user_id,
      origin: input.origin,
      status: "scheduled",
      category_snapshot: categorySnapshot(event.category_id, categories),
      start_at: input.startUtc,
      end_at: endUtc,
      created_at: now.toISOString(),
      reschedule_count: 0,
    }, now);
  } catch (err) {
    console.error("[agenda] no pude agendar los avisos:", err instanceof Error ? err.message : err);
  }

  return {
    ok: true,
    uid,
    bookingId: result.booking_id,
    contactId: result.contact_id,
    startUtc: input.startUtc,
    endUtc,
    // Se vuelve a validar al leer: la columna se puede escribir por la API (00310 lo exige en la base).
    redirectUrl: isSafeRedirectUrl(event.success_redirect_url) ? event.success_redirect_url : null,
  };
}

/** La rama de los eventos rotatorios (00557), después de las validaciones comunes. */
async function createRoundRobin(
  service: Db,
  event: Database["public"]["Tables"]["event_types"]["Row"],
  input: CreateBookingInput,
  ctx: { now: Date; endUtc: string; responses: Record<string, unknown>; contactData: ReturnType<typeof contactDataFromResponses> },
): Promise<CreateBookingResult> {
  const target = await loadRoundRobinTarget(service, event);
  if (!target) return { ok: false, status: 404, reason: "not_found" };

  // El mismo tope de emails al invitado por dirección que un evento individual.
  let metadata = input.metadata ?? {};
  if (ctx.contactData.email && (input.origin === "public_page" || input.origin === "embed")) {
    const perAddress = await checkLimit(
      service,
      { key: guestEmailLimitKey(event.id, ctx.contactData.email), max: GUEST_EMAIL_LIMITS.perAddressPerDay, windowMs: GUEST_EMAIL_WINDOW_MS },
      ctx.now,
    );
    if (!perAddress.allowed) metadata = { ...metadata, [GUEST_EMAILS_SUPPRESSED]: true };
  }

  const categories = (await listCategories(service, event.workspace_id)).map(toCategoryRow);
  const uid = newBookingUid();
  let booked: Awaited<ReturnType<typeof bookRoundRobin>>;
  try {
    booked = await bookRoundRobin(service, {
      target,
      startUtc: input.startUtc,
      endUtc: ctx.endUtc,
      inviteeTz: input.inviteeTz,
      now: ctx.now,
      ignoreMinimumNotice: input.ignoreMinimumNotice,
      hostOverride: input.hostOverride ?? null,
      contactId: input.contactId ?? null,
      contactEmail: ctx.contactData.email,
      contactPhone: ctx.contactData.phone,
      booking: {
        workspace_id: event.workspace_id,
        start_at: input.startUtc,
        end_at: ctx.endUtc,
        title: event.title,
        name: ctx.contactData.name || null,
        email: ctx.contactData.email,
        phone: ctx.contactData.phone,
        timezone: input.inviteeTz,
        location_type: event.location_type,
        location_text: event.location_text,
        responses: ctx.responses,
        origin: input.origin,
        utm: input.utm ?? {},
        referrer_url: input.referrerUrl ?? null,
        landing_page: input.landingPage ?? null,
        uid,
        category_id: event.category_id,
        category_snapshot: categorySnapshot(event.category_id, categories),
        contact_assignment: event.contact_assignment,
        created_by: input.createdBy ?? null,
        contact_id: input.contactId ?? null,
        metadata,
      },
    });
  } catch (err) {
    if ((err as { code?: string }).code === "CB001") return { ok: false, status: 422, reason: "invalid", message: IDENTITY_REQUIRED_MESSAGE };
    console.error("[agenda] reserva de rotatorio falló:", err instanceof Error ? err.message : err);
    return { ok: false, status: 500, reason: "temporarily_unavailable" };
  }
  if (!booked.ok) return booked;

  // Los avisos relativos (F44), igual que un evento individual: un fallo no pierde la reunión.
  try {
    await syncRelativeJobs(service, {
      id: booked.bookingId,
      workspace_id: event.workspace_id,
      event_type_id: event.id,
      host_user_id: booked.hostUserId,
      origin: input.origin,
      status: "scheduled",
      category_snapshot: categorySnapshot(event.category_id, categories),
      start_at: input.startUtc,
      end_at: ctx.endUtc,
      created_at: ctx.now.toISOString(),
      reschedule_count: 0,
    }, ctx.now);
  } catch (err) {
    console.error("[agenda] no pude agendar los avisos:", err instanceof Error ? err.message : err);
  }

  return {
    ok: true,
    uid,
    bookingId: booked.bookingId,
    contactId: booked.contactId,
    startUtc: input.startUtc,
    endUtc: ctx.endUtc,
    redirectUrl: isSafeRedirectUrl(event.success_redirect_url) ? event.success_redirect_url : null,
    hostUserId: booked.hostUserId,
  };
}

/** La hora de pared del inicio, en la zona que se pida. Para los mensajes. */
export function wallTimeOf(startUtc: string, tz: string): string {
  const minutes = new Date(startUtc).getTime();
  void minutes;
  return minutesToWallTime(
    Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz }).format(new Date(startUtc)).split(":")[0]) * 60 +
      Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz }).format(new Date(startUtc)).split(":")[1]),
  );
}
