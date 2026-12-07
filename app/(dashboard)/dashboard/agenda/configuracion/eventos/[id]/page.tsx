import { notFound, redirect } from "next/navigation";
import { getPermissionContext } from "@/lib/auth/guards";
import { createServiceClient } from "@/lib/supabase/server";
import { futureBookingsCount, getEventType, listCategories, toCategoryRow, toEventType } from "@/lib/scheduling/data/event-types";
import { loadHostCandidates } from "@/lib/scheduling/data/host-candidates";
import type { HostCandidate } from "@/lib/scheduling/host-change";
import { getProfileForUser } from "@/lib/scheduling/data/profiles";
import { listSchedules, toSchedule } from "@/lib/scheduling/data/schedules";
import { calendarsForResolve } from "@/lib/scheduling/data/event-context";
import { listCalendarConnections } from "@/lib/scheduling/data/calendars";
import { resolveEventCalendars } from "@/lib/scheduling/resolve-calendars";
import { activationChecklist, canActivate, type EditorSection } from "@/lib/scheduling/event-validation";
import { validateBookingFields } from "@/lib/scheduling/booking-fields";
import { eventPublicUrl, publicBaseUrl } from "@/lib/scheduling/public-url";
import { fallbackPayload } from "@/lib/scheduling/booker/unavailable";
import { flowsForEventType } from "@/lib/scheduling/data/event-flows";
import { EventEditorView } from "@/components/scheduling/event-editor/event-editor-view";
import { isEditorSection } from "@/lib/scheduling/editor-sections";
import { canEditEvent } from "@/lib/scheduling/event-access";
import { roundRobinActivationChecklist } from "@/lib/scheduling/event-validation";
import { loadRoundRobinPanel } from "@/lib/scheduling/round-robin/panel";
import { resolveBrand } from "@/lib/brand";

export const dynamic = "force-dynamic";

/** Editor de un evento (F18 a F22). */
export default async function AgendaEventoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ seccion?: string; creado?: string }>;
}) {
  const ctx = await getPermissionContext();
  const { id } = await params;
  const query = await searchParams;

  const row = await getEventType(ctx.supabase, id);
  if (!row || row.workspace_id !== ctx.workspace.id) notFound();

  // Un evento rotatorio (00557): del negocio, con su reparto.
  if (!row.owner_user_id) return roundRobinEditor(ctx, row, query);

  if (!canEditEvent((k) => ctx.can(k as never), ctx.user.id, row)) redirect("/dashboard/agenda/configuracion/eventos");
  const ownerId = row.owner_user_id;
  // El estado de las cuentas de Google de OTRA persona lo lee el servidor: la
  // RLS solo se lo muestra a Owner y Admin, y un rol con manage_others (ya
  // chequeado arriba) veia "sin calendario" o no detectaba una cuenta rota.
  const connectionsDb = ownerId === ctx.user.id ? ctx.supabase : await createServiceClient();

  const [categories, profile, schedules, calendars, connections, flows] = await Promise.all([
    listCategories(ctx.supabase, ctx.workspace.id),
    getProfileForUser(ctx.supabase, ctx.workspace.id, ownerId),
    listSchedules(ctx.supabase, ctx.workspace.id, ownerId),
    calendarsForResolve(ctx.supabase, ctx.workspace.id, ownerId, connectionsDb),
    listCalendarConnections(connectionsDb, ctx.workspace.id, ownerId),
    ctx.supabase.from("flows").select("id").eq("event_type_id", row.id).eq("status", "published"),
  ]);

  const eventFlows = await flowsForEventType(ctx.supabase, row.id);

  const profileResolved = resolveEventCalendars({}, profile ? { default_destination_calendar_id: profile.default_destination_calendar_id } : null, calendars);
  const eventResolved = resolveEventCalendars(
    { destination_calendar_id: row.destination_calendar_id, conflict_calendar_ids: row.conflict_calendar_ids },
    profile ? { default_destination_calendar_id: profile.default_destination_calendar_id } : null,
    calendars,
  );

  const schedule = row.schedule_id ? schedules.find((s) => s.id === row.schedule_id) : schedules.find((s) => s.is_default);
  const event = toEventType(row);
  const checklist = activationChecklist(event, {
    scheduleName: schedule?.name ?? null,
    destinationCalendar: eventResolved.destination
      ? { name: eventResolved.destination.name, provider: "google", writable: eventResolved.destination.access_role === "owner" || eventResolved.destination.access_role === "writer" }
      : null,
    formValid: validateBookingFields(row.booking_fields).ok,
    enabledFlows: (flows.data ?? []).length,
  });

  const base = publicBaseUrl(ctx.workspace as { scheduling_public_base_url?: string | null });
  const username = profile?.username ?? "";
  const accountOf = new Map(connections.map((c) => [c.id, c.account_label ?? "Cuenta de Google"]));
  const calendarRows = await ctx.supabase
    .from("calendars")
    .select("id, connection_id")
    .eq("workspace_id", ctx.workspace.id)
    .eq("user_id", ownerId);
  const connectionOf = new Map((calendarRows.data ?? []).map((c) => [c.id, c.connection_id]));

  const section: EditorSection = isEditorSection(query.seccion) ? query.seccion : "details";

  // Cambiar el anfitrion pide manage_others: sin el permiso, solo se ve quien es.
  let hostChange: { candidates: HostCandidate[]; futureBookings: number } | null = null;
  if (ctx.can("scheduling.manage_others")) {
    const service = await createServiceClient();
    const [candidates, futureBookings] = await Promise.all([loadHostCandidates(service, ctx.workspace.id), futureBookingsCount(service, row.id)]);
    hostChange = { candidates, futureBookings };
  }

  return (
    <EventEditorView
      // Con otro anfitrion, lo elegido en Disponibilidad ya no aplica: se arma de nuevo.
      key={ownerId}
      hostChange={hostChange}
      event={{ ...event, workspace_id: row.workspace_id }}
      section={section}
      categories={categories.map(toCategoryRow)}
      schedules={schedules.map(toSchedule).map((s) => ({ id: s.id, name: s.name, isDefault: s.is_default, weeklyHours: s.weekly_hours, timezone: s.timezone }))}
      calendars={calendars
        .filter((c) => c.is_active)
        .map((c) => ({
          id: c.id,
          name: c.name,
          account: accountOf.get(connectionOf.get(c.id) ?? "") ?? "Google",
          writable: c.access_role === "owner" || c.access_role === "writer",
          checkConflicts: c.check_conflicts,
        }))}
      profileDefaults={{
        scheduleName: schedules.find((s) => s.is_default)?.name ?? null,
        destinationName: profileResolved.destination?.name ?? null,
        conflictCount: profileResolved.conflicts.length,
        warnings: eventResolved.warnings,
      }}
      checklist={checklist}
      canActivate={canActivate(checklist).ok}
      previewUrl={eventPublicUrl(base, username, row.slug)}
      publicPrefix={`${base}/calendario/${username}/`}
      flowsCreated={query.creado !== undefined ? Number(query.creado) || 0 : null}
      hostName={profile?.display_name ?? "El equipo"}
      calLink={username ? `${username}/${row.slug}` : null}
      publicBase={base}
      embedFallback={fallbackPayload(event, { event_title: event.title, host_name: profile?.display_name ?? "El equipo" })}
      flows={eventFlows}
    />
  );
}

/**
 * El editor de un evento rotatorio (00557). Lo edita quien tiene `scheduling.team_events`; un
 * participante sin esa clave lo ve en solo lectura (decisión de producto, 6/12/2026).
 */
async function roundRobinEditor(
  ctx: Awaited<ReturnType<typeof getPermissionContext>>,
  row: NonNullable<Awaited<ReturnType<typeof getEventType>>>,
  query: { seccion?: string; creado?: string },
) {
  const canEdit = canEditEvent((k) => ctx.can(k as never), ctx.user.id, row);
  const service = await createServiceClient();
  const panel = await loadRoundRobinPanel(service, row);
  if (!panel) notFound();
  const isParticipant = panel.participants.some((p) => p.userId === ctx.user.id.toLowerCase());
  if (!canEdit && !isParticipant) redirect("/dashboard/agenda/configuracion/eventos");

  const [categories, flows, eventFlows] = await Promise.all([
    listCategories(ctx.supabase, ctx.workspace.id),
    ctx.supabase.from("flows").select("id").eq("event_type_id", row.id).eq("status", "published"),
    flowsForEventType(ctx.supabase, row.id),
  ]);
  const event = toEventType(row);
  const businessUsername = (ctx.workspace as { scheduling_username?: string | null }).scheduling_username ?? null;
  const checklist = roundRobinActivationChecklist(event, {
    businessUsername,
    receiving: panel.receiving,
    formValid: validateBookingFields(row.booking_fields).ok,
    enabledFlows: (flows.data ?? []).length,
  });
  const base = publicBaseUrl(ctx.workspace as { scheduling_public_base_url?: string | null });
  const username = businessUsername ?? "";
  const brand = resolveBrand(ctx.workspace as { brand_name?: string | null; brand_logo_path?: string | null; brand_color?: string | null });
  // Un participante sin permiso ve el reparto; lo demás no es suyo.
  const section: EditorSection = isEditorSection(query.seccion) ? query.seccion : canEdit ? "details" : "distribution";

  return (
    <EventEditorView
      hostChange={null}
      roundRobin={{ panel, readOnly: !canEdit }}
      event={{ ...event, workspace_id: row.workspace_id }}
      section={section}
      categories={categories.map(toCategoryRow)}
      schedules={[]}
      calendars={[]}
      profileDefaults={{ scheduleName: null, destinationName: null, conflictCount: 0, warnings: [] }}
      checklist={checklist}
      canActivate={canActivate(checklist).ok}
      previewUrl={eventPublicUrl(base, username, row.slug)}
      publicPrefix={`${base}/calendario/${username}/`}
      flowsCreated={query.creado !== undefined ? Number(query.creado) || 0 : null}
      hostName={brand.name}
      calLink={username ? `${username}/${row.slug}` : null}
      publicBase={base}
      embedFallback={fallbackPayload(event, { event_title: event.title, host_name: brand.name })}
      flows={eventFlows}
    />
  );
}
