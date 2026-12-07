/**
 * Arma la entrada del motor de horarios (F24) desde la base y Google.
 *
 * El motor es puro: no sabe de Supabase ni de red. Este modulo junta lo que
 * necesita —el horario efectivo, el tiempo fuera, las agendas del anfitrion
 * con los buffers de SU evento, los conteos y el ocupado de Google— y se lo
 * pasa.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import type { AvailabilitySchedule, EventType } from "@/lib/scheduling/types";
import type { SlotsInput } from "@/lib/scheduling/slots";
import { toSchedule } from "./schedules";
import { toEventType } from "./event-types";
import { countBookings } from "@/lib/scheduling/limits/counts";
import { resolveEventCalendars } from "@/lib/scheduling/resolve-calendars";
import { calendarsForResolve } from "./event-context";
import { getBusy, type BusyInterval } from "@/lib/google-calendar/client";
import { GoogleCalendarError } from "@/lib/google-calendar/errors";
import { isUserBookable, type NotBookableReason } from "@/lib/scheduling/bookable";
import { settingsForHost } from "@/lib/scheduling/host-settings";

type Db = SupabaseClient<Database>;

/** Cache del ocupado de Google: 60 s por (calendarios, rango). F24. */
const busyCache = new Map<string, { at: number; busy: BusyInterval[] }>();
export const BUSY_CACHE_MS = 60_000;

export function resetBusyCache(): void {
  busyCache.clear();
}

export interface SlotsContext {
  eventType: EventType;
  schedule: AvailabilitySchedule | null;
  hostUserId: string;
  hostTimezone: string;
  workspaceId: string;
  /** Titulo y ubicacion para crear la agenda sin volver a leer. */
  row: Database["public"]["Tables"]["event_types"]["Row"];
}

export type SlotsInputResult =
  | { ok: true; input: SlotsInput; context: SlotsContext }
  | { ok: false; reason: "not_found" | "temporarily_unavailable"; detail?: NotBookableReason | string };

type EventRow = Database["public"]["Tables"]["event_types"]["Row"];
type ProfileRow = Database["public"]["Tables"]["scheduling_profiles"]["Row"];

/** Lo que hace falta del negocio para mostrar un evento rotatorio (00557). */
export interface BusinessHost {
  id: string;
  name: string;
  timezone: string;
  scheduling_username: string | null;
  brand_name: string | null;
  brand_logo_path: string | null;
  brand_color: string | null;
}

/**
 * El evento de un link público. Un evento personal trae el perfil de su dueño; uno rotatorio
 * (del negocio, sin dueño) trae el negocio: quién atiende se decide recién al reservar.
 */
export type PublicEventTarget =
  | { kind: "individual"; event: EventRow; profile: ProfileRow }
  | { kind: "round_robin"; event: EventRow; business: BusinessHost };

const BUSINESS_COLUMNS = "id, name, timezone, scheduling_username, brand_name, brand_logo_path, brand_color";

export async function loadBusinessHost(service: Db, workspaceId: string): Promise<BusinessHost | null> {
  const { data } = await service.from("workspaces").select(BUSINESS_COLUMNS).eq("id", workspaceId).maybeSingle();
  if (!data) return null;
  const w = data as unknown as BusinessHost;
  return { ...w, timezone: w.timezone || "UTC" };
}

/** El usuario y el nombre que van en el link y en la tarjeta. */
export function targetLinkOwner(target: PublicEventTarget): { username: string; displayName: string } {
  if (target.kind === "individual") return { username: target.profile.username, displayName: target.profile.display_name };
  return { username: target.business.scheduling_username ?? "", displayName: target.business.brand_name?.trim() || target.business.name };
}

/** El evento publico por usuario y slug, con service role (no hay policy anon). */
export async function findPublicEvent(service: Db, username: string, slug: string): Promise<PublicEventTarget | null> {
  const { data: profile } = await service
    .from("scheduling_profiles")
    .select("*")
    .ilike("username", username)
    .maybeSingle();

  if (profile) {
    const { data: event } = await service
      .from("event_types")
      .select("*")
      .eq("workspace_id", profile.workspace_id)
      .eq("owner_user_id", profile.user_id)
      .eq("slug", slug.toLowerCase())
      .is("deleted_at", null)
      .maybeSingle();
    // Un evento real en este link le gana a un link anterior (aunque este inactivo).
    if (event) {
      // Activo u oculto: el oculto se llega con el link directo. Inactivo = 404.
      return profile.is_active && event.status !== "inactive" ? { kind: "individual", event, profile } : null;
    }
  } else {
    // El usuario del negocio (00557): sus eventos rotatorios.
    const { data: ws } = await service.from("workspaces").select("id").eq("scheduling_username", username.toLowerCase()).maybeSingle();
    if (ws) {
      const { data: event } = await service
        .from("event_types")
        .select("*")
        .eq("workspace_id", ws.id)
        .is("owner_user_id", null)
        .eq("slug", slug.toLowerCase())
        .is("deleted_at", null)
        .maybeSingle();
      if (event) return event.status !== "inactive" ? roundRobinTarget(service, event) : null;
    }
  }
  return findMovedEvent(service, username, slug);
}

async function roundRobinTarget(service: Db, event: EventRow): Promise<PublicEventTarget | null> {
  const business = await loadBusinessHost(service, event.workspace_id);
  if (!business || !business.scheduling_username) return null;
  return { kind: "round_robin", event, business };
}

/**
 * El link que tenia un evento antes de cambiar de anfitrion (00290) o de usuario del negocio
 * (00557). Abre el evento con su link de HOY: quien tenia el link guardado no se entera, y las
 * rutas publicas funcionan sin saber del cambio.
 */
async function findMovedEvent(service: Db, username: string, slug: string): Promise<PublicEventTarget | null> {
  const { data: moved } = await service
    .from("event_type_moved_links")
    .select("event_type_id")
    .eq("username", username.toLowerCase())
    .eq("slug", slug.toLowerCase())
    .maybeSingle();
  if (!moved) return null;

  const { data: event } = await service.from("event_types").select("*").eq("id", moved.event_type_id).is("deleted_at", null).maybeSingle();
  if (!event || event.status === "inactive") return null;
  if (!event.owner_user_id) return roundRobinTarget(service, event);

  const { data: profile } = await service
    .from("scheduling_profiles")
    .select("*")
    .eq("workspace_id", event.workspace_id)
    .eq("user_id", event.owner_user_id)
    .maybeSingle();
  if (!profile || !profile.is_active) return null;
  return { kind: "individual", event, profile };
}

export interface BuildSlotsOptions {
  from: string;
  to: string;
  inviteeTz: string;
  now?: Date;
  /** Solo el equipo (F37). */
  ignoreMinimumNotice?: boolean;
  /** Al reagendar, la propia agenda no se cuenta como ocupada (F28). */
  excludeBookingId?: string;
  /** Sin cache: la verificacion final antes de crear la agenda (F26). */
  freshGoogle?: boolean;
  /**
   * Eventos rotatorios (00557): los topes por dia y semana son POR PERSONA, asi que se cuentan solo
   * las reuniones del evento de esta persona. Sin esto (eventos individuales) cuentan todas las del evento.
   */
  countHostUserId?: string;
}

/**
 * Junta todo. Si la persona no puede recibir agendas (F7) o Google falla con
 * un error temporal, devuelve `temporarily_unavailable`: nunca se ofrecen
 * horarios sin haber leido los calendarios de conflicto.
 */
export async function buildSlotsInput(
  service: Db,
  event: EventRow,
  profile: ProfileRow,
  options: BuildSlotsOptions,
): Promise<SlotsInputResult> {
  const now = options.now ?? new Date();
  const workspaceId = event.workspace_id;
  // El anfitrión es el del perfil que se pasa: el dueño del evento al ofrecer
  // horarios y al crear, o el anfitrión de HOY al reagendar una reunión que se
  // reasignó. Lo que el evento eligió (horario, calendarios) es del dueño.
  const hostId = profile.user_id;
  const own = settingsForHost(event, hostId);

  const [{ data: scheduleRows }, { data: oooRows }, calendars, { data: connections }] = await Promise.all([
    service.from("availability_schedules").select("*").eq("user_id", hostId).is("deleted_at", null),
    service.from("out_of_office").select("starts_at, ends_at").eq("user_id", hostId).is("deleted_at", null).gt("ends_at", options.from).lt("starts_at", options.to),
    calendarsForResolve(service, workspaceId, hostId),
    service.from("oauth_connections").select("id, status, granted_scopes").eq("workspace_id", workspaceId).eq("user_id", hostId).eq("provider", "google_calendar"),
  ]);

  const schedules = (scheduleRows ?? []).map((r) => toSchedule(r as never));
  const schedule = own.schedule_id ? schedules.find((s) => s.id === own.schedule_id) ?? null : schedules.find((s) => s.is_default) ?? null;

  const resolved = resolveEventCalendars(
    { destination_calendar_id: own.destination_calendar_id, conflict_calendar_ids: own.conflict_calendar_ids },
    { default_destination_calendar_id: profile.default_destination_calendar_id },
    calendars,
  );

  const bookable = isUserBookable({
    profile: { is_active: profile.is_active },
    connections: (connections ?? []).map((c) => ({ id: c.id, status: c.status, granted_scopes: c.granted_scopes })),
    calendars: calendars.map((c) => ({ id: c.id, connection_id: c.connection_id ?? "", check_conflicts: c.check_conflicts, is_active: c.is_active })),
    calendarIdsInUse: [...(own.conflict_calendar_ids ?? []), ...(own.destination_calendar_id ? [own.destination_calendar_id] : [])],
    defaultDestinationCalendarId: profile.default_destination_calendar_id,
  });
  if (!bookable.ok) return { ok: false, reason: "temporarily_unavailable", detail: bookable.reason };
  if (!schedule) return { ok: false, reason: "temporarily_unavailable", detail: "no_schedule" };

  // Las agendas activas del anfitrion en el rango, con los buffers de SU
  // evento (una agenda de otro evento bloquea con los buffers de ese otro).
  // Las liberadas (Agenda v2) no bloquean: es justo el efecto buscado, que el
  // equipo pueda ofrecer ese mismo horario de nuevo. Ademas su rango se pasa
  // como `freed`, para que el evento de Google que sigue figurando no lo tape.
  const margin = 4 * 60 * 60 * 1000;
  const { data: bookingRows } = await service
    .from("bookings")
    .select("id, start_at, end_at, slot_released_at, event_type_id, event_types!inner(before_buffer_minutes, after_buffer_minutes)")
    .eq("host_user_id", hostId)
    .eq("status_group", "active")
    .lt("start_at", new Date(new Date(options.to).getTime() + margin).toISOString())
    .gt("end_at", new Date(new Date(options.from).getTime() - margin).toISOString());

  const rows = (bookingRows ?? []) as unknown as HostBookingRow[];
  const { bookings, freed } = splitHostBookings(rows, options.excludeBookingId);

  // Los topes por dia y semana cuentan solo las agendas DE ESTE evento (en un rotatorio, de esta persona).
  let countQuery = service
    .from("bookings")
    .select("start_at")
    .eq("event_type_id", event.id)
    .eq("status_group", "active")
    .is("slot_released_at", null);
  if (options.countHostUserId) countQuery = countQuery.eq("host_user_id", options.countHostUserId);
  const { data: countRows } = await countQuery;
  const counts = countBookings((countRows ?? []) as Array<{ start_at: string }>, schedule.timezone);

  // El ocupado de Google. Un error temporal corta: no se ofrecen horarios.
  let busy: BusyInterval[] = [];
  if (resolved.conflicts.length > 0) {
    const byConnection = new Map<string, string[]>();
    const { data: calendarRows } = await service
      .from("calendars")
      .select("id, connection_id, external_calendar_id")
      .in("id", resolved.conflicts.map((c) => c.id));
    for (const row of calendarRows ?? []) {
      const list = byConnection.get(row.connection_id) ?? [];
      list.push(row.external_calendar_id);
      byConnection.set(row.connection_id, list);
    }

    try {
      const results = await Promise.all(
        [...byConnection.entries()].map(async ([connectionId, externalIds]) => {
          const key = `${connectionId}|${[...externalIds].sort().join(",")}|${options.from}|${options.to}`;
          if (!options.freshGoogle) {
            const hit = busyCache.get(key);
            if (hit && now.getTime() - hit.at < BUSY_CACHE_MS) return hit.busy;
          }
          const fetched = await getBusy({ supabase: service }, connectionId, externalIds, options.from, options.to);
          busyCache.set(key, { at: now.getTime(), busy: fetched });
          return fetched;
        }),
      );
      busy = results.flat();
    } catch (err) {
      if (err instanceof GoogleCalendarError) {
        return { ok: false, reason: "temporarily_unavailable", detail: err.kind };
      }
      return { ok: false, reason: "temporarily_unavailable", detail: "google_error" };
    }
  }

  const eventType = toEventType(event);
  return {
    ok: true,
    input: {
      eventType,
      schedule,
      outOfOffice: (oooRows ?? []).map((o) => ({ starts_at: o.starts_at, ends_at: o.ends_at })),
      busy,
      bookings,
      freed,
      bookingCounts: counts,
      now,
      range: { from: options.from, to: options.to },
      inviteeTz: options.inviteeTz,
      ignoreMinimumNotice: options.ignoreMinimumNotice,
    },
    context: {
      eventType,
      schedule,
      hostUserId: hostId,
      hostTimezone: schedule.timezone,
      workspaceId,
      row: event,
    },
  };
}

type HostBookingRow = {
  id: string;
  start_at: string;
  end_at: string;
  slot_released_at: string | null;
  event_types: { before_buffer_minutes: number; after_buffer_minutes: number } | null;
};

/**
 * Separa las agendas del anfitrion en las que bloquean y los rangos donde el
 * ocupado de Google no cuenta: las liberadas y la que se esta reagendando (su
 * propio evento sigue en Google hasta que se mueva).
 */
export function splitHostBookings(
  rows: HostBookingRow[],
  excludeBookingId?: string,
): { bookings: { start_at: string; end_at: string; before_buffer_minutes: number; after_buffer_minutes: number }[]; freed: { start_at: string; end_at: string }[] } {
  const bookings: { start_at: string; end_at: string; before_buffer_minutes: number; after_buffer_minutes: number }[] = [];
  const freed: { start_at: string; end_at: string }[] = [];
  for (const b of rows) {
    if (b.slot_released_at || b.id === excludeBookingId) {
      freed.push({ start_at: b.start_at, end_at: b.end_at });
      continue;
    }
    bookings.push({
      start_at: b.start_at,
      end_at: b.end_at,
      before_buffer_minutes: b.event_types?.before_buffer_minutes ?? 0,
      after_buffer_minutes: b.event_types?.after_buffer_minutes ?? 0,
    });
  }
  return { bookings, freed };
}
