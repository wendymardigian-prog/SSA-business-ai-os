import { getPermissionContext } from "@/lib/auth/guards";
import { createServiceClient } from "@/lib/supabase/server";
import { getWorkspaceMembers } from "@/lib/workspace-members";
import { listCategories, listEventTypes, toCategoryRow } from "@/lib/scheduling/data/event-types";
import { eventDefaults } from "@/lib/scheduling/data/event-context";
import { publicBaseUrl } from "@/lib/scheduling/public-url";
import { isSystemOnly } from "@/lib/scheduling/system-only";
import { EventsView, type EventCard } from "@/components/scheduling/events/events-view";
import { loadMemberCode } from "@/lib/affiliates/load"; // @plantilla-quitar(ventas)
import { MODE_LABEL, parseRoundRobin } from "@/lib/scheduling/round-robin/settings";

export const dynamic = "force-dynamic";

/** Configuracion de agenda > Eventos (F17). */
export default async function AgendaEventosPage({ searchParams }: { searchParams: Promise<{ persona?: string }> }) {
  const ctx = await getPermissionContext();
  const params = await searchParams;
  const canManageOthers = ctx.can("scheduling.manage_others");
  // Sin manage_others solo se ven los propios; con el permiso, "Todo el equipo".
  const targetUserId = canManageOthers ? (params.persona ?? null) : ctx.user.id;

  const [categories, events, defaults, members, profiles, googleRows, activeCalendars] = await Promise.all([
    listCategories(ctx.supabase, ctx.workspace.id),
    listEventTypes(ctx.supabase, ctx.workspace.id, { ownerUserId: targetUserId }),
    // Creando para otra persona (manage_others), el diálogo tiene que mostrar
    // SU horario, SU calendario y SU usuario por defecto, no los de quien
    // está mirando. Con "Todo el equipo" (targetUserId null) cae en uno mismo.
    eventDefaults(ctx.supabase, ctx.workspace as { id: string; scheduling_auto_create_flows?: boolean }, targetUserId ?? ctx.user.id),
    // Todos: los nombres hacen falta también para los participantes de los rotatorios.
    getWorkspaceMembers(ctx.workspace.id),
    ctx.supabase.from("scheduling_profiles").select("user_id, username, display_name, default_destination_calendar_id").eq("workspace_id", ctx.workspace.id),
    // Quien tiene Google conectado (solo el user_id): lo lee el servidor,
    // porque la RLS se lo muestra solo a Owner y Admin y un rol con
    // manage_others veia a todos "sin Google Calendar".
    canManageOthers
      ? createServiceClient().then((service) => service.from("oauth_connections").select("user_id").eq("workspace_id", ctx.workspace.id).eq("provider", "google_calendar").eq("status", "active"))
      : Promise.resolve({ data: [] }),
    // Los calendarios que funcionan (la RLS deja ver los propios, o los de
    // todos a quien gestiona agendas de otros): para marcar "Solo en el sistema".
    ctx.supabase.from("calendars").select("id").eq("workspace_id", ctx.workspace.id).eq("is_active", true),
  ]);

  const byUser = new Map((profiles.data ?? []).map((p) => [p.user_id, p]));
  const memberLabel = new Map(members.map((m) => [m.userId, m.name || m.email]));
  const hasGoogleByUser = new Set((googleRows.data ?? []).map((c) => c.user_id));
  const activeCalendarIds = new Set((activeCalendars.data ?? []).map((c) => c.id));

  // Los rotatorios (00557) son del negocio: se ven siempre, aunque el filtro sea una persona.
  const roundRobinRows = targetUserId ? (await listEventTypes(ctx.supabase, ctx.workspace.id)).filter((e) => !e.owner_user_id) : events.filter((e) => !e.owner_user_id);
  const businessUsername = (ctx.workspace as { scheduling_username?: string | null }).scheduling_username ?? null;
  const roundRobinCards: EventCard[] = roundRobinRows.map((e) => {
    const settings = parseRoundRobin(e.round_robin);
    return {
      id: e.id,
      title: e.title,
      slug: e.slug,
      categoryId: e.category_id,
      durationMinutes: e.duration_minutes,
      color: e.color,
      locationType: e.location_type,
      status: e.status,
      ownerUserId: null,
      ownerLabel: "Del negocio",
      ownerUsername: businessUsername,
      systemOnly: false,
      roundRobin: {
        modeLabel: settings ? MODE_LABEL[settings.mode] : "Rotatorio",
        participants: (settings?.participants ?? []).filter((p) => p.active).map((p) => ({ userId: p.user_id, name: memberLabel.get(p.user_id) ?? "" })),
      },
    };
  });

  const cards: EventCard[] = events.filter((e) => !!e.owner_user_id).map((e) => ({
    id: e.id,
    title: e.title,
    slug: e.slug,
    categoryId: e.category_id,
    durationMinutes: e.duration_minutes,
    color: e.color,
    locationType: e.location_type,
    status: e.status,
    ownerUserId: e.owner_user_id,
    ownerLabel: byUser.get(e.owner_user_id!)?.display_name ?? memberLabel.get(e.owner_user_id!) ?? "Anfitrión",
    ownerUsername: byUser.get(e.owner_user_id!)?.username ?? null,
    systemOnly: isSystemOnly(e, byUser.get(e.owner_user_id!)?.default_destination_calendar_id, activeCalendarIds),
    roundRobin: null,
  }));

  // F124: «Copiar con mi código» (el código de afiliado de quien mira, si tiene).
  const myRefCode = await loadMemberCode(await createServiceClient(), ctx.workspace.id, ctx.user.id); // @plantilla-quitar(ventas)
  return (
    <EventsView
      events={cards}
      roundRobinEvents={roundRobinCards}
      canCreateRoundRobin={ctx.can("scheduling.team_events")}
      businessUsername={businessUsername}
      categories={categories.map(toCategoryRow)}
      publicBase={`${publicBaseUrl(ctx.workspace as { scheduling_public_base_url?: string | null })}/calendario/`}
      canCreate={ctx.can("scheduling.use")}
      hasProfile={defaults.hasProfile}
      hasCalendar={defaults.hasCalendar}
      username={defaults.username ?? ""}
      defaults={defaults}
      members={canManageOthers ? members.map((m) => ({ userId: m.userId, label: m.name || m.email, hasGoogle: hasGoogleByUser.has(m.userId) })) : []}
      teamMembers={members.map((m) => ({ userId: m.userId, label: m.name || m.email }))}
      targetUserId={targetUserId}
      canManageOthers={canManageOthers}
      myRefCode={myRefCode} // @plantilla-quitar(ventas)
    />
  );
}
