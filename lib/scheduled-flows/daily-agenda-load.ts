/**
 * Carga de «Agenda del día de cada persona»: las reuniones del día y, de cada persona que atiende, su nombre, su
 * WhatsApp (Mi cuenta → Perfil) y su zona. SOLO servidor, con el cliente de servicio: el trabajo de la cola no tiene
 * sesión, y `user_profiles` solo deja ver la fila propia.
 *
 * Las reglas (qué entra, cómo se arma cada línea) viven puras en `daily-agenda.ts`. Lanza si no puede leer las reuniones
 * o el equipo (el trabajo decide); lo demás (perfil, zona) cae a un valor seguro: sin WhatsApp, la zona del negocio.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { profileWhatsapp } from "@/lib/account/whatsapp";
import { memberDisplayName } from "@/lib/workspace-members";
import { isValidTimeZone } from "@/lib/timezone";
import {
  agendaVariables,
  groupAgendaByHost,
  type AgendaBooking,
  type AgendaDayRange,
  type AgendaMember,
  type DailyAgendaConfig,
} from "./daily-agenda";

type Db = SupabaseClient<Database>;

export interface MemberAgenda {
  member: AgendaMember;
  bookings: AgendaBooking[];
  variables: Record<string, unknown>;
}

export async function loadDailyAgendas(
  db: Db,
  args: { workspaceId: string; config: DailyAgendaConfig; day: AgendaDayRange; businessTimeZone: string },
): Promise<MemberAgenda[]> {
  const { data: rows, error } = await db
    .from("bookings")
    .select("id, host_user_id, start_at, host_timezone, contact_id, booker_name, booker_phone, category_snapshot")
    .eq("workspace_id", args.workspaceId)
    .eq("status_group" as never, "active")
    .is("slot_released_at", null)
    .gte("start_at", args.day.start.toISOString())
    .lt("start_at", args.day.end.toISOString())
    .order("start_at", { ascending: true })
    .limit(1000);
  if (error) throw new Error(`no pude leer las reuniones del día: ${error.message}`);
  const bookingRows = (rows ?? []) as Array<{
    id: string;
    host_user_id: string;
    start_at: string;
    host_timezone: string | null;
    contact_id: string | null;
    booker_name: string | null;
    booker_phone: string | null;
    category_snapshot: unknown;
  }>;
  if (bookingRows.length === 0) return [];

  const { data: team, error: teamError } = await db.rpc("workspace_member_profiles", { p_workspace_id: args.workspaceId });
  if (teamError) throw new Error(`no pude leer el equipo: ${teamError.message}`);
  const teamById = new Map((team ?? []).map((m) => [m.user_id, m]));

  const contactIds = [...new Set(bookingRows.map((b) => b.contact_id).filter((id): id is string => !!id))];
  const contacts = new Map<string, { display_name: string | null; phone: string | null }>();
  if (contactIds.length > 0) {
    const { data, error: contactsError } = await db.from("contacts").select("id, display_name, phone").in("id", contactIds);
    if (contactsError) throw new Error(`no pude leer los contactos de las reuniones: ${contactsError.message}`);
    for (const c of data ?? []) contacts.set(c.id, { display_name: c.display_name, phone: c.phone });
  }

  const bookings: AgendaBooking[] = bookingRows.map((b) => {
    const contact = b.contact_id ? contacts.get(b.contact_id) : undefined;
    const snapshot = (b.category_snapshot ?? {}) as { area_id?: unknown };
    return {
      id: b.id,
      hostUserId: b.host_user_id,
      startAt: b.start_at,
      hostTimezone: b.host_timezone && isValidTimeZone(b.host_timezone) ? b.host_timezone : null,
      areaId: typeof snapshot.area_id === "string" ? snapshot.area_id : null,
      contactName: contact?.display_name ?? null,
      bookerName: b.booker_name,
      contactPhone: contact?.phone ?? null,
      bookerPhone: b.booker_phone,
    };
  });

  const grouped = groupAgendaByHost(bookings, {
    areaIds: args.config.areaIds,
    memberIds: args.config.memberIds,
    teamIds: new Set(teamById.keys()),
  });
  const hostIds = [...grouped.keys()];
  if (hostIds.length === 0) return [];

  const [profiles, schedulingProfiles] = await Promise.all([
    db.from("user_profiles").select("user_id, phone, whatsapp_phone, whatsapp_same_as_phone").in("user_id", hostIds),
    db.from("scheduling_profiles").select("user_id, timezone").eq("workspace_id", args.workspaceId).in("user_id", hostIds),
  ]);
  if (profiles.error) console.error("[agenda del día] no pude leer los WhatsApp del equipo:", profiles.error.message);
  if (schedulingProfiles.error) console.error("[agenda del día] no pude leer las zonas del equipo:", schedulingProfiles.error.message);
  const whatsappOf = new Map((profiles.data ?? []).map((p) => [p.user_id, profileWhatsapp(p)]));
  const tzOf = new Map((schedulingProfiles.data ?? []).map((p) => [p.user_id, p.timezone as string | null]));

  return hostIds.map((userId) => {
    const t = teamById.get(userId)!;
    const tz = tzOf.get(userId);
    const member: AgendaMember = {
      userId,
      name: memberDisplayName(t.full_name, t.meta_name, t.email),
      email: t.email,
      whatsapp: whatsappOf.get(userId) ?? null,
      timezone: tz && isValidTimeZone(tz) ? tz : args.businessTimeZone,
    };
    const list = grouped.get(userId)!;
    return { member, bookings: list, variables: agendaVariables(member, list, args.day) };
  });
}
