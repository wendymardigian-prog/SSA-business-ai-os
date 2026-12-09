import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Calendar, CalendarClock } from "lucide-react";

import { getWorkspace } from "@/lib/workspace";
import { requirePermission } from "@/lib/auth/guards";
import { MarkBadge } from "@/components/contacts/mark-badge";
import { MarkSection } from "@/components/contacts/mark-section";
import { contactMarks, markLabel } from "@/lib/inbox/marks";
import { isAdminRole } from "@/lib/auth/roles";
import { getWorkspaceMembers, memberLabels } from "@/lib/workspace-members";
import { attributionTouchLinks, buildAttributionView } from "@/lib/contacts/attribution-view";
import { loadContactTouches } from "@/lib/contacts/load-touches";
import { loadMetaNames } from "@/lib/contacts/meta-names";
import type { AuditAction, Json, LeadTemperature } from "@/lib/types/database";
import { PlatformIcon } from "@/components/platform-icon";
import { ContactAvatar } from "@/components/contacts/contact-avatar";
import { channelIdentity, platformHandles, whatsappLidOf } from "@/lib/contacts/links";

import {
  DoNotContactBadge,
  EmptyHint,
  Section,
  TemperatureBadge,
  formatDateTime,
  formatRelative,
} from "@/components/contacts/ui";
import { ContactActions } from "@/components/contacts/contact-actions";
import { EmailStatusControl } from "@/components/contacts/email-status-control";
import { addressEmailStatus, emailStatusActorLabel } from "@/lib/email/subscription";
import { createServiceClient } from "@/lib/supabase/server";
import { ContactDataSection } from "@/components/contacts/contact-data-section";
import { InlineField } from "@/components/contacts/inline-field";
import { TemperatureField } from "@/components/contacts/temperature-field";
import { AssignmentFields } from "@/components/contacts/assignment-fields";
import { NotesSection } from "@/components/contacts/notes-section";
import { FollowupField } from "@/components/contacts/followup-field";
import { TagsEditor } from "@/components/contacts/tags-editor";
import { QuickTagActions } from "@/components/contacts/quick-tag-actions";
import { CustomFieldsEditor } from "@/components/contacts/custom-fields-editor";
import { LastStatusBadge, StatusFields } from "@/components/contacts/status-fields";
import { InterestFields } from "@/components/contacts/interest-fields";
import { loadInterestCatalog } from "@/lib/contacts/interest-load";
import { loadContactStatusSettings } from "@/lib/contacts/status-settings-load";
import { loadQualificationSettings } from "@/lib/contacts/qualification-settings-load";
import { QualificationField } from "@/components/contacts/qualification-field";
import { QualificationBadge } from "@/components/contacts/qualification-badge";
import type { QualificationSource } from "@/lib/contacts/qualification";
import { isStatusRole } from "@/lib/contacts/statuses";
import { AttributionSection } from "@/components/contacts/attribution-section";
import { HistorySection } from "@/components/contacts/history-section";
import { buildContactHistory } from "@/lib/contacts/history";
import { automaticRulesFromAudit } from "@/lib/assignment/contact-summary";
import { ContactSummary } from "@/components/assignment/contact-summary";
import {
  ContactSequencesSection,
  type ContactEnrollment,
} from "@/components/contacts/sequences-section";
import {
  LinkSuggestionBanner,
  type LinkSuggestion,
} from "@/components/contacts/link-suggestion-banner";
import { ContactBookingsSection } from "@/components/contacts/bookings-section";
import { MergeNotice } from "@/components/contacts/merge-notice";
import { decodeMergeParam } from "@/lib/contacts/merge";
import { ContactCallsSection } from "@/components/contacts/calls-section"; // @plantilla-quitar(llamadas)
import { ContactSalesSection } from "@/components/contacts/sales-section"; // @plantilla-quitar(ventas)
import { ContactFormsSection } from "@/components/contacts/forms-section"; // @plantilla-quitar(formularios)
import { loadContactForms } from "@/lib/forms/data/contact-forms"; // @plantilla-quitar(formularios)
import { ContactTasks, ContactTasksProvider } from "@/components/tasks/contact-tasks"; // @plantilla-quitar(tareas)
import { loadContactTasksChecked } from "@/lib/tasks/contact-section"; // @plantilla-quitar(tareas)
import { todayInputValue } from "@/lib/dates";
import { loadWizardConfig } from "@/lib/sales/wizard/load"; // @plantilla-quitar(ventas)
import { snapshotText } from "@/lib/sales/sale-text"; // @plantilla-quitar(ventas)
import { describePaymentHealth } from "@/lib/sales/payment-health"; // @plantilla-quitar(ventas)
import { getPermissionContext } from "@/lib/auth/guards";
import { loadContactCalls } from "@/lib/calls/contact-section"; // @plantilla-quitar(llamadas)
import { PageHeader } from "@/components/page-header";
import { ReturnLink } from "@/components/ui/return-link";
import { resolveViewerTimezone } from "@/lib/user-timezone";
import { isModuleEnabled } from "@/lib/services/module"; // @plantilla-quitar(servicios)
import { loadContactServices } from "@/lib/services/screens/load-services"; // @plantilla-quitar(servicios)
import { loadNewServiceOptions } from "@/lib/services/screens/load-new-service"; // @plantilla-quitar(servicios)
import { ServicesSection } from "@/components/services/clients/services-section"; // @plantilla-quitar(servicios)
import { loadAffiliateOf } from "@/lib/affiliates/load"; // @plantilla-quitar(ventas)
import { AffiliateField } from "@/components/affiliates/affiliate-field"; // @plantilla-quitar(ventas)

/**
 * Ficha de contacto (F14).
 *
 * Todo lo que sabemos del lead en una pantalla: datos, quien lo trabaja, sus
 * conversaciones separadas por canal, notas, tags, campos propios, de donde
 * vino y que le paso.
 *
 * Sobre el scope de leads: si un Member abre la ficha de un lead que no le
 * corresponde, la consulta no devuelve nada y esto da 404. No hace falta
 * chequear el rol aca — lo decide can_see_contact en la base (migracion 00024).
 */

/** Cuantas filas se leen de cada fuente del historial, y cuantas entradas se arman en total. */
const HISTORY_FETCH = 60;
const HISTORY_LIMIT = 80;

export default async function ContactDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ contactId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { contactId } = await params;
  const { fusion } = await searchParams;
  // Equipo y roles (F21): la pagina pide su permiso; el alcance de los contactos lo sigue aplicando la RLS.
  const perms = await requirePermission("contacts.view");
  const { workspace, supabase, user, role } = await getWorkspace();
  // `isAdmin` queda solo para lo que depende de "ve todo" (el aviso al reasignarse). Cada boton pide SU permiso.
  const isAdmin = isAdminRole(role);

  const [
    contactRes,
    channelsRes,
    conversationsRes,
    fieldDefsRes,
    fieldValuesRes,
    tagsRes,
    auditRes,
    enrollmentsRes,
    activeSequencesRes,
    bookingsRes,
    touchesRes,
    flowEventsRes,
    emailLogRes,
    statusChangesRes,
    statusSettings,
    interestCatalog,
    qualificationChangesRes,
    qualificationSettings,
  ] = await Promise.all([
      supabase
        .from("contacts")
        .select("*, contact_tags(tag_id)")
        .eq("id", contactId)
        .eq("workspace_id", workspace.id)
        .maybeSingle(),
      supabase
        .from("contact_channels")
        .select("id, platform_sender_id, platform_username, channels(platform, username, display_name)")
        .eq("contact_id", contactId),
      supabase
        .from("conversations")
        .select("id, channel_id, platform, status, last_message_at, last_message_preview, unread_count, assigned_to")
        .eq("contact_id", contactId)
        .eq("workspace_id", workspace.id)
        .is("deleted_at", null)
        .order("last_message_at", { ascending: false }),
      supabase
        .from("custom_field_definitions")
        .select("id, name, type")
        .eq("workspace_id", workspace.id)
        // Un campo eliminado deja de pedirse en la ficha, pero su valor sigue
        // guardado por si la eliminacion fue un error.
        .is("deleted_at", null)
        .order("name"),
      supabase.from("contact_custom_fields").select("field_id, value").eq("contact_id", contactId),
      supabase.from("tags").select("id, name, color, disables_agent, assigns_to").eq("workspace_id", workspace.id).order("name"),
      supabase
        .from("audit_log")
        .select("id, action, changes, metadata, performed_at, performed_by, actor_type, actor_label")
        .eq("workspace_id", workspace.id)
        .eq("entity_type", "contact")
        .eq("entity_id", contactId)
        .order("performed_at", { ascending: false })
        .limit(HISTORY_FETCH),
      // Todas las secuencias por las que paso, no solo las que corren: saber
      // que ya recibio una bienvenida cambia lo que se le escribe hoy.
      supabase
        .from("sequence_enrollments")
        .select(
          "id, sequence_id, status, paused_reason, current_step_index, enrolled_at, completed_at, sequences(name)"
        )
        .eq("contact_id", contactId)
        .order("enrolled_at", { ascending: false })
        .limit(50),
      supabase
        .from("sequences")
        .select("id, name")
        .eq("workspace_id", workspace.id)
        .eq("status", "active")
        .order("name"),
      // Las reuniones del contacto (F38). Lo que se ve acá lo decide
      // `can_see_booking`, la misma regla que la pantalla de Agendas.
      supabase
        .from("bookings")
        .select("id, title, start_at, status, host_user_id")
        .eq("contact_id", contactId)
        .eq("workspace_id", workspace.id)
        .order("start_at", { ascending: false })
        .limit(20),
      // El camino de toques de atribucion (F88). Lo que se ve lo decide la RLS:
      // un Member ve los toques de los contactos que ya puede ver.
      loadContactTouches(supabase, workspace.id, contactId),
      // El historial junta todo lo automatico (migracion 00135 para los emails):
      // las automatizaciones que corrieron sobre este contacto...
      supabase
        .from("analytics_events")
        .select("id, event_type, flow_id, created_at, metadata")
        .eq("contact_id", contactId)
        .eq("workspace_id", workspace.id)
        // `branch_taken`: por que camino fue una automatizacion con "Condiciones".
        .in("event_type", ["flow_started", "flow_completed", "branch_taken"])
        .order("created_at", { ascending: false })
        .limit(HISTORY_FETCH),
      // ...y los emails automaticos que salieron para el. La RLS de email_log
      // (por contacto) hace que cada persona vea solo los de los leads que puede ver.
      supabase
        .from("email_log")
        .select("id, to_email, subject, status, related_entity_type, related_entity_id, created_at, delivered_at, opened_at, clicked_at, bounced_at, complained_at, unsubscribed_at, open_count, click_count")
        .eq("contact_id", contactId)
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: false })
        .limit(HISTORY_FETCH),
      // ...y los cambios de estado del pipeline (00245). La RLS deja verlos a
      // quien ve el contacto (el setter ve tambien los del vendedor).
      supabase
        .from("contact_status_changes")
        .select("id, role, old_status, new_status, changed_by, changed_by_agent_id, reason, created_at")
        .eq("contact_id", contactId)
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: false })
        .limit(HISTORY_FETCH),
      loadContactStatusSettings(workspace.id),
      // El producto de interes (00246): el catalogo lo lee cualquier miembro.
      loadInterestCatalog(supabase, workspace.id),
      // ...y los cambios del nivel de calificacion (00329). Misma RLS que los estados.
      supabase
        .from("contact_qualification_changes")
        .select("id, old_level, new_level, source, changed_by, changed_by_agent_id, reason, created_at")
        .eq("contact_id", contactId)
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: false })
        .limit(HISTORY_FETCH),
      loadQualificationSettings(workspace.id),
    ]);

  const contact = contactRes.data;
  if (!contact) notFound();

  const viewerTimezone = await resolveViewerTimezone((workspace as { timezone?: string }).timezone);
  // Un toque de formulario ya no lleva el nombre del formulario como `utm_content`: se lee de `raw.source_id`.
  const touchRows = touchesRes.data ?? [];
  const formIds = [...new Set(touchRows.filter((t) => t.origin === "form").map((t) => (t.raw as { source_id?: unknown } | null)?.source_id).filter((id): id is string => typeof id === "string"))]; // @plantilla-quitar(formularios)
  const formNames: Record<string, string> = {};
  // @plantilla-desde(formularios)
  if (formIds.length > 0) {
    const { data: formRows } = await supabase.from("forms").select("id, name").eq("workspace_id", workspace.id).in("id", formIds);
    for (const f of (formRows ?? []) as { id: string; name: string }[]) formNames[f.id] = f.name;
  }
  // @plantilla-hasta(formularios)
  // Los nombres (y la miniatura) de la campaña, el conjunto y el anuncio a los que se vincularon los toques. Con la
  // sesion de quien mira: si no tiene permiso para ver los anuncios (`dashboards.ads.view`), la RLS no devuelve nada
  // y la ficha muestra los ids.
  const metaNames = await loadMetaNames(supabase, workspace.id, touchRows);
  const attributionView = buildAttributionView({
    attribution: contact.attribution,
    rows: touchRows,
    timeZone: viewerTimezone,
    formNames,
    names: metaNames,
  });

  const members = await getWorkspaceMembers(workspace.id);
  const tagOptions = (tagsRes.data ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    color: t.color,
    disablesAgent: t.disables_agent,
    assignsTo: t.assigns_to,
  }));
  const labels = memberLabels(members);

  // @plantilla-desde(llamadas)
  // Las llamadas del contacto (F34): solo si quien mira tiene `calls.view`, y solo las que la RLS le deja ver.
  const canViewCalls = (await getPermissionContext()).can("calls.view");
  const contactCalls = canViewCalls
    ? await loadContactCalls(supabase, { workspaceId: workspace.id, contactId, names: new Map(members.map((m) => [m.userId, m.name])) })
    : { rows: [], total: 0, churn: null };
  // @plantilla-hasta(llamadas)

  // Las ventas del contacto (Ventas, B3): solo con `sales.view`; la RLS decide cuáles ve. El asistente // @plantilla-quitar(ventas)
  // se carga solo si puede cargar ventas y hay algo para vender. // @plantilla-quitar(ventas)
  const permissionCtx = await getPermissionContext();
  // @plantilla-desde(ventas)
  const canViewSales = permissionCtx.can("sales.view");
  const contactSales = canViewSales
    ? await supabase
        .from("sales")
        .select("id, sale_date, status, final_amount, product_snapshot", { count: "exact" })
        .eq("contact_id", contactId)
        .eq("workspace_id", workspace.id)
        .order("sale_date", { ascending: false })
        .limit(10)
    : null;
  const salesWizard = canViewSales && permissionCtx.can("sales.manage") ? await loadWizardConfig(permissionCtx) : null;
  // El afiliado del contacto (Servicios A1, F104): quien lo ve es quien ve la ficha (la RLS ya decidió); se muestra si
  // tiene uno, si es afiliado o si la persona puede asignar.
  const affiliateRecord = await loadAffiliateOf(await createServiceClient(), workspace.id, "contact", contactId, (await getWorkspaceMembers(workspace.id)).map((m) => ({ userId: m.userId, name: m.name })));
  const showAffiliate = !!affiliateRecord.affiliate || !!affiliateRecord.ownCode || permissionCtx.can("affiliates.assign");
  // @plantilla-hasta(ventas)

  // @plantilla-desde(formularios)
  // Los formularios que respondió (Formularios, R8): solo con `forms.view`; la RLS decide cuáles ve.
  const canViewForms = permissionCtx.can("forms.view");
  const contactForms = canViewForms ? await loadContactForms(supabase, { workspaceId: workspace.id, contactId }) : null;
  // @plantilla-hasta(formularios)

  // @plantilla-desde(tareas)
  // Las tareas del contacto (Tareas, F20): solo con `tasks.view`; la RLS decide cuales ve (un Member, las suyas).
  const canViewTasks = permissionCtx.can("tasks.view");
  const contactTasksRes = canViewTasks ? await loadContactTasksChecked(supabase, { workspaceId: workspace.id, contactId }) : { tasks: [], failed: false };
  const contactTasks = contactTasksRes.tasks;
  // @plantilla-hasta(tareas)

  const contactBookings = (bookingsRes.data ?? []).map((b) => ({
    id: b.id,
    title: b.title,
    startAt: b.start_at,
    status: b.status,
    hostName: labels.get(b.host_user_id) ?? null,
  }));
  const { data: schedulingProfile } = await supabase
    .from("scheduling_profiles")
    .select("time_format")
    .eq("workspace_id", workspace.id)
    .eq("user_id", user.id)
    .maybeSingle();
  const bookingTimeFormat = schedulingProfile?.time_format ?? "24h";

  const assignedTagIds = (contact.contact_tags ?? []).map(
    (ct: { tag_id: string }) => ct.tag_id,
  );
  const valuesByField = new Map(
    (fieldValuesRes.data ?? []).map((v) => [v.field_id, v.value]),
  );


  const suggestions = await loadSuggestions(supabase, workspace.id, contact.metadata);

  const conversations = conversationsRes.data ?? [];
  const channels = channelsRes.data ?? [];
  // F17: platformHandles solo mira el canal cuya platform es "instagram", no
  // "el primer canal con username" (que para WhatsApp es el telefono).
  const handles = platformHandles(
    contact,
    channels.map((cc) => ({
      platform: (cc.channels as { platform?: string } | null)?.platform ?? "",
      username: cc.platform_username,
    })),
  );

  const enrollments: ContactEnrollment[] = (enrollmentsRes.data ?? []).map((e) => {
    const sequence = e.sequences as unknown as { name: string } | null;
    return {
      id: e.id,
      sequenceId: e.sequence_id,
      sequenceName: sequence?.name ?? "Secuencia eliminada",
      status: e.status,
      pausedReason: e.paused_reason,
      currentStepIndex: e.current_step_index,
      enrolledAt: e.enrolled_at,
      completedAt: e.completed_at,
    };
  });

  // Los nombres de las automatizaciones que aparecen en el historial (las del
  // audit, las del motor y las de los emails).
  const flowIds = new Set<string>();
  for (const e of flowEventsRes.data ?? []) if (e.flow_id) flowIds.add(e.flow_id);
  for (const a of auditRes.data ?? []) {
    const meta = a.metadata as Record<string, unknown> | null;
    if (a.action === "automation_triggered" && typeof meta?.flow_id === "string") flowIds.add(meta.flow_id);
  }
  for (const m of emailLogRes.data ?? []) if (m.related_entity_type === "flow" && m.related_entity_id) flowIds.add(m.related_entity_id);
  const { data: flowRows } = flowIds.size
    ? await supabase.from("flows").select("id, name").eq("workspace_id", workspace.id).in("id", [...flowIds])
    : { data: [] as Array<{ id: string; name: string }> };

  // Los nombres de los agentes que cambiaron un estado (solo id y nombre).
  const statusRows = statusChangesRes.data ?? [];
  const qualificationRows = qualificationChangesRes.data ?? [];
  const agentIds = [
    ...new Set(
      [...statusRows, ...qualificationRows].map((r) => r.changed_by_agent_id).filter((id): id is string => Boolean(id)),
    ),
  ];
  const { data: agentRows } = agentIds.length
    ? await supabase.from("agents").select("id, name").eq("workspace_id", workspace.id).in("id", agentIds)
    : { data: [] as Array<{ id: string; name: string }> };
  const agentNames = new Map((agentRows ?? []).map((a) => [a.id, a.name]));

  const history = buildContactHistory({
    audit: (auditRes.data ?? []).map((a) => ({
      id: a.id,
      action: a.action as AuditAction,
      changes: a.changes as Json | null,
      metadata: a.metadata as Json | null,
      performedAt: a.performed_at,
      actorLabel: a.performed_by
        ? (labels.get(a.performed_by) ?? "Alguien del equipo")
        : a.action === "email_status"
          ? emailStatusActorLabel(((a.metadata ?? {}) as { source?: string }).source)
          : "El sistema",
    })),
    flowEvents: (flowEventsRes.data ?? []).map((e) => ({ id: e.id, eventType: e.event_type, flowId: e.flow_id, createdAt: e.created_at, metadata: e.metadata as Json | null })),
    enrollments: enrollments.map((e) => ({ id: e.id, sequenceName: e.sequenceName, enrolledAt: e.enrolledAt, completedAt: e.completedAt })),
    emails: (emailLogRes.data ?? []).map((m) => ({
      id: m.id,
      toEmail: m.to_email,
      subject: m.subject,
      status: m.status,
      relatedEntityType: m.related_entity_type,
      relatedEntityId: m.related_entity_id,
      createdAt: m.created_at,
      delivery: m,
    })),
    flowNames: new Map((flowRows ?? []).map((f) => [f.id, f.name])),
    statusSettings,
    statusChanges: statusRows
      .filter((r) => isStatusRole(r.role))
      .map((r) => ({
        id: r.id,
        role: r.role,
        oldStatus: r.old_status,
        newStatus: r.new_status,
        createdAt: r.created_at,
        reason: r.reason,
        actorLabel: r.changed_by_agent_id
          ? `Agente IA${agentNames.get(r.changed_by_agent_id) ? ` · ${agentNames.get(r.changed_by_agent_id)}` : ""}`
          : r.changed_by
            ? (labels.get(r.changed_by) ?? "Alguien del equipo")
            : "El sistema",
      })),
    qualificationSettings,
    qualificationChanges: qualificationRows.map((r) => ({
      id: r.id,
      oldLevel: r.old_level,
      newLevel: r.new_level,
      source: r.source as QualificationSource,
      createdAt: r.created_at,
      reason: r.reason,
      actorLabel: r.changed_by_agent_id
        ? `Agente IA${agentNames.get(r.changed_by_agent_id) ? ` · ${agentNames.get(r.changed_by_agent_id)}` : ""}`
        : r.changed_by
          ? (labels.get(r.changed_by) ?? "Alguien del equipo")
          : null,
    })),
    limit: HISTORY_LIMIT,
  });

  // Solo se puede inscribir por un canal donde ya haya una conversacion: sin
  // eso no hay por donde mandar el primer paso.
  const enrollableChannels = [
    ...new Map(
      conversations
        .filter((c) => c.channel_id)
        .map((c) => [c.channel_id as string, c.platform as string])
    ),
  ].map(([id, label]) => ({ id, label }));
  const temperature = contact.lead_temperature as LeadTemperature | null;
  // Quien no puede editar contactos ve los datos sin lapiz (el servidor lo repite en `updateContact`).
  const canEditContact = perms.can("contacts.edit");
  // Suscripcion a emails (E5): el estado del email secundario, si es distinto (otro contacto con esa direccion se dio
  // de baja). Se calcula con la misma funcion que la puerta de envio, con el cliente de servicio.
  const secondaryEmailStatus = await secondaryAddressStatus(workspace.id, contact.email, contact.secondary_email, contact.email_status);

  // @plantilla-desde(servicios)
  // F33: la seccion «Servicios» del contacto, solo con el modulo prendido y services.view.
  let servicesSection: React.ReactNode = null;
  if (isModuleEnabled(workspace as { services_enabled?: boolean | null }) && permissionCtx.can("services.view")) {
    const svcList = await loadContactServices(supabase, workspace.id, contact.id);
    const svcTeam = await getWorkspaceMembers(workspace.id);
    servicesSection = (
      <ServicesSection
        title="Servicios"
        services={svcList.map((s) => ({ id: s.id, label: `${s.product_snapshot?.product_name ?? ""}${s.product_snapshot?.variant_name ? ` · ${s.product_snapshot.variant_name}` : ""}`, status: s.status, light: s.light, phaseName: s.phase_name }))}
        canCreate={permissionCtx.can("services.create")}
        options={permissionCtx.can("services.create") ? await loadNewServiceOptions(supabase, workspace.id, svcTeam, permissionCtx.can("services.create_off_rule"), (workspace as { timezone?: string | null }).timezone) : { products: [], members: [], canOffRule: false }}
        preset={{ contactId: contact.id, contactName: contact.display_name || contact.email || "Contacto" }}
      />
    );
  }
  // @plantilla-hasta(servicios)
  return (
    <div className="flex h-full flex-col">
      <PageHeader
        route="/dashboard/contacts/[contactId]"
        title={contact.display_name ?? "Sin nombre"}
        backHref={
          <ReturnLink
            fallback="/dashboard/contacts"
            aria-label="Volver"
            className="-ml-1 flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
          </ReturnLink>
        }
      />
      <header className="border-b border-border px-4 py-4 md:px-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex-shrink-0">
              <ContactAvatar avatarUrl={contact.avatar_url} displayName={contact.display_name} className="h-12 w-12 text-lg" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {/* El nombre se edita con un clic (el lapiz siempre se ve). */}
                <InlineField
                  contactId={contact.id}
                  field="display_name"
                  value={contact.display_name ?? ""}
                  label="Nombre"
                  placeholder="Sin nombre"
                  variant="title"
                  canEdit={canEditContact}
                />
                <LastStatusBadge
                  settings={statusSettings}
                  role={contact.last_status_role}
                  status={contact.last_status}
                  at={contact.last_status_at}
                />
                <QualificationBadge settings={qualificationSettings} level={contact.qualification_level} />
                <TemperatureBadge value={temperature} />
                {contact.do_not_contact && <DoNotContactBadge />}
                {/* Conocido (00256) y Cliente (00268). */}
                {contactMarks(contact).map((mark) => (
                  <MarkBadge
                    key={mark}
                    mark={mark}
                    title={markLabel(
                      mark,
                      labels.get((mark === "known" ? contact.known_marked_by : contact.customer_marked_by) ?? "") ?? null,
                      contact.customer_source,
                    )}
                  />
                ))}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  Última interacción: {formatRelative(contact.last_interaction_at, viewerTimezone)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {(contact.email || contact.secondary_email) && (
          <div className="mt-4">
            <EmailStatusControl
              contactId={contact.id}
              status={contact.email_status}
              at={contact.email_status_at}
              source={contact.email_status_source}
              secondary={secondaryEmailStatus}
              canEdit={canEditContact}
              timeZone={viewerTimezone}
            />
          </div>
        )}

        <div className="mt-4">
          <ContactActions
            contactId={contact.id}
            isAdmin={perms.can("contacts.delete")}
            canMerge={perms.can("contacts.merge")}
            doNotContact={contact.do_not_contact}
            doNotContactReason={contact.do_not_contact_reason}
          />
        </div>
      </header>

      <div className="flex-1 overflow-auto px-4 py-6 md:px-8">
        {fusion !== undefined && <MergeNotice moved={decodeMergeParam(fusion)} />}

        {suggestions.length > 0 && (
          <div className="mb-6">
            <LinkSuggestionBanner
              contactId={contact.id}
              suggestions={suggestions}
              isAdmin={perms.can("contacts.merge")}
            />
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
          {/* Columna principal */}
          <div className="space-y-8">
            <NotesSection contactId={contact.id} notes={contact.notes} />

            <ContactDataSection
              contactId={contact.id}
              canEdit={canEditContact}
              whatsappLid={whatsappLidOf(
                channels.map((cc) => ({
                  platform: (cc.channels as { platform?: string } | null)?.platform ?? "",
                  senderId: cc.platform_sender_id,
                })),
              )}
              values={{
                email: contact.email ?? "",
                secondary_email: contact.secondary_email ?? "",
                phone: contact.phone ?? "",
                whatsapp_phone: contact.whatsapp_phone ?? "",
                country: contact.country ?? "",
                instagram_username: contact.instagram_username ?? "",
                tiktok_username: contact.tiktok_username ?? "",
                twitter_username: contact.twitter_username ?? "",
                facebook_id: contact.facebook_id ?? "",
                youtube_channel_id: contact.youtube_channel_id ?? "",
                linkedin_profile_url: contact.linkedin_profile_url ?? "",
                ai_conversation_summary: contact.ai_conversation_summary ?? "",
                timezone: contact.timezone ?? "",
              }}
            />

            <Section title="Conversaciones">
              {conversations.length === 0 ? (
                <EmptyHint>
                  Todavía no hay conversaciones. Van a aparecer acá apenas este
                  contacto escriba por alguno de los canales conectados.
                </EmptyHint>
              ) : (
                <ul className="space-y-2">
                  {conversations.map((conv) => (
                    <li key={conv.id}>
                      <Link
                        href={`/dashboard/inbox?c=${conv.id}`}
                        className="flex items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-accent/50"
                      >
                        <PlatformIcon platform={conv.platform} className="mt-0.5 h-4 w-4" size={16} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium capitalize text-muted-foreground">
                              {conv.platform} · {conv.status === "open" ? "abierta" : conv.status}
                              {conv.assigned_to && ` · ${labels.get(conv.assigned_to) ?? "asignada"}`}
                            </p>
                            <p className="text-[10px] text-muted-foreground">
                              {formatRelative(conv.last_message_at, viewerTimezone)}
                            </p>
                          </div>
                          <p className="mt-0.5 truncate text-sm">
                            {conv.last_message_preview || "Sin mensajes"}
                          </p>
                        </div>
                        {conv.unread_count > 0 && (
                          <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
                            {conv.unread_count}
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <ContactSequencesSection
              enrollments={enrollments}
              canEnroll={perms.can("sequences.edit")}
              contact={{
                id: contact.id,
                name: contact.display_name || contact.email || "Contacto sin nombre",
                channels: enrollableChannels,
              }}
              sequences={activeSequencesRes.data ?? []}
              timeZone={viewerTimezone}
            />

            <ContactBookingsSection bookings={contactBookings} timezone={viewerTimezone} timeFormat={bookingTimeFormat} />

            {/* @plantilla-desde(llamadas) */}
            <ContactCallsSection calls={contactCalls.rows} total={contactCalls.total} contactId={contact.id} timeZone={viewerTimezone} churn={contactCalls.churn} />
            {/* @plantilla-hasta(llamadas) */}

            {/* @plantilla-desde(ventas) */}
            {canViewSales && (
              <ContactSalesSection
                sales={(contactSales?.data ?? []).map((s) => ({ id: s.id, saleDate: s.sale_date, status: s.status, finalAmount: Number(s.final_amount) || 0, product: snapshotText(s.product_snapshot) }))}
                total={contactSales?.count ?? 0}
                contact={{ id: contact.id, name: contact.display_name || contact.email || "Contacto" }}
                wizard={salesWizard && salesWizard.catalog.length > 0 ? salesWizard : null}
                paymentHealth={describePaymentHealth((contact as unknown as { payment_health?: Record<string, unknown> | null }).payment_health as never)}
                interest={{ productId: contact.interest_product_id, variantId: contact.interest_variant_id }}
              />
            )}
            {showAffiliate && <AffiliateField target="contact" id={contact.id} record={affiliateRecord} canAssign={permissionCtx.can("affiliates.assign")} />}
            {/* @plantilla-hasta(ventas) */}

            {/* @plantilla-desde(servicios) */}
            {servicesSection}
            {/* @plantilla-hasta(servicios) */}

            {/* @plantilla-desde(formularios) */}
            {contactForms && <ContactFormsSection rows={contactForms.rows} total={contactForms.total} contactId={contact.id} timeZone={viewerTimezone} />}
            {/* @plantilla-hasta(formularios) */}

            <AttributionSection view={attributionView} contactId={contact.id} links={attributionTouchLinks(contact.attribution, touchRows)} canLinkMeta={permissionCtx.can("settings.general")} />

            <HistorySection items={history} />
          </div>

          {/* Barra lateral */}
          <aside className="space-y-8">
            {/* Pipeline (00245): el contacto muestra arriba el ultimo de los dos. */}
            <Section title="Estado">
              <StatusFields
                contactId={contact.id}
                settings={statusSettings}
                values={contact}
                canEdit={perms.can("contacts.edit")}
                assignment={{
                  members: members.map((m) => ({ userId: m.userId, label: m.name })),
                  setterId: contact.setter_id,
                  vendedorId: contact.vendedor_id,
                  currentUserId: user.id,
                  isAdmin,
                  canAssign: perms.can("contacts.assign"),
                }}
              />
            </Section>

            {/* Calificación del lead (00329): del 1 al 5, con los nombres del negocio. */}
            <Section title="Calificación">
              <QualificationField
                contactId={contact.id}
                level={contact.qualification_level}
                settings={qualificationSettings}
                canEdit={perms.can("contacts.edit")}
              />
            </Section>

            <Section title="Producto de interés">
              <InterestFields
                contactId={contact.id}
                catalog={interestCatalog}
                productId={contact.interest_product_id}
                variantId={contact.interest_variant_id}
                canEdit={perms.can("contacts.edit")}
              />
            </Section>

            <Section title="Asignación">
              <AssignmentFields
                contactId={contact.id}
                members={members.map((m) => ({ userId: m.userId, label: m.name }))}
                setterId={contact.setter_id}
                vendedorId={contact.vendedor_id}
                currentUserId={user.id}
                isAdmin={isAdmin}
              />
              <ContactSummary
                attribution={contact.attribution}
                now={new Date()}
                timeZone={viewerTimezone}
                setterName={contact.setter_id ? (labels.get(contact.setter_id) ?? null) : null}
                vendedorName={contact.vendedor_id ? (labels.get(contact.vendedor_id) ?? null) : null}
                locked={!!contact.assignment_locked_at}
                automaticRule={automaticRulesFromAudit(auditRes.data ?? [])}
              />
            </Section>

            <Section title="Conocido o cliente">
              <div className="space-y-5 rounded-lg border border-border p-4">
                {(["customer", "known"] as const).map((mark) => {
                  const by = mark === "known" ? contact.known_marked_by : contact.customer_marked_by;
                  return (
                    <MarkSection
                      key={mark}
                      mark={mark}
                      contactId={contact.id}
                      marked={mark === "known" ? contact.is_known : contact.is_customer}
                      markedBy={by}
                      markedByName={by ? (labels.get(by) ?? null) : null}
                      markedAt={mark === "known" ? contact.known_marked_at : contact.customer_marked_at}
                      source={mark === "customer" ? contact.customer_source : null}
                      currentUserId={user.id}
                      canEdit={canEditContact}
                      canDeleteContacts={perms.can("contacts.delete")}
                    />
                  );
                })}
              </div>
            </Section>

            {/* @plantilla-desde(tareas) */}
            <ContactTasksProvider
              contactId={contact.id}
              contactName={contact.display_name || contact.email || null}
              status={!canViewTasks ? "hidden" : contactTasksRes.failed ? "error" : "ready"}
              data={{
                tasks: contactTasks,
                members: members.map((m) => ({ id: m.userId, name: m.name })),
                currentUserId: user.id,
                today: todayInputValue(new Date(), viewerTimezone),
                timeZone: workspace.timezone || "UTC",
                timeFormat: bookingTimeFormat === "12h" ? "12h" : "24h",
                canEdit: permissionCtx.can("tasks.edit"),
                canDelete: permissionCtx.can("tasks.delete"),
              }}
            >
            {/* @plantilla-hasta(tareas) */}
              <Section title="Seguimiento">
                <div className="space-y-3">
                  <TemperatureField contactId={contact.id} value={contact.lead_temperature} />
                  <FollowupField
                    contactId={contact.id}
                    value={contact.next_followup_date}
                    canCreateTask={permissionCtx.can("tasks.edit")} // @plantilla-quitar(tareas)
                    contactName={contact.display_name || contact.email || null}
                  />
                </div>
              </Section>

              {/* @plantilla-desde(tareas) */}
              {canViewTasks && (
                <Section title="Tareas">
                  <ContactTasks />
                </Section>
              )}
            </ContactTasksProvider>
              {/* @plantilla-hasta(tareas) */}

            <Section title="Tags">
              <TagsEditor
                contactId={contact.id}
                allTags={tagOptions}
                assignedIds={assignedTagIds}
              />
            </Section>

            {tagOptions.some((t) => t.disablesAgent || t.assignsTo) && (
              <Section title="Acciones rápidas">
                <QuickTagActions
                  contactId={contact.id}
                  allTags={tagOptions}
                  assignedIds={assignedTagIds}
                  memberNames={Object.fromEntries(members.map((m) => [m.userId, m.name]))}
                />
              </Section>
            )}

            <Section title="Campos personalizados">
              <CustomFieldsEditor
                contactId={contact.id}
                fields={(fieldDefsRes.data ?? []).map((f) => ({
                  id: f.id,
                  name: f.name,
                  type: f.type,
                  value: valuesByField.get(f.id) ?? "",
                }))}
                canManage={perms.can("custom_fields.manage")}
                canEdit={perms.can("contacts.edit")}
              />
            </Section>

            <Section title="Canales vinculados">
              {channels.length === 0 ? (
                <EmptyHint>Sin canales vinculados.</EmptyHint>
              ) : (
                <ul className="space-y-2">
                  {channels.map((cc) => {
                    const ch = cc.channels as {
                      platform?: string;
                      display_name?: string;
                      username?: string;
                    } | null;
                    const platform = ch?.platform ?? "";
                    // El @ con su link, el telefono de WhatsApp con su wa.me, o su
                    // @lid si WhatsApp no compartio el numero (lib/contacts/links.ts).
                    const { url, label } = channelIdentity(platform, cc.platform_username, cc.platform_sender_id);
                    return (
                      <li
                        key={cc.id}
                        className="flex items-center gap-3 rounded-lg border border-border p-3"
                      >
                        <PlatformIcon platform={platform} className="h-4 w-4" size={16} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {ch?.display_name ?? ch?.username ?? "Canal"}
                          </p>
                          {url && label ? (
                            <a
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="truncate text-xs text-primary-ink hover:underline"
                            >
                              {label}
                            </a>
                          ) : (
                            <p className="truncate text-xs text-muted-foreground">{label}</p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>
          </aside>
        </div>
      </div>
    </div>
  );
}

/**
 * Sugerencias de vinculacion guardadas en metadata.link_suggestions por
 * find_or_link_contact. Se resuelve el nombre de cada candidato para que el
 * aviso diga con quien vincular y no un uuid.
 *
 * Un candidato que ya no se puede ver (borrado, o fuera del scope de este
 * Member) se descarta en silencio: ofrecer vincular con algo invisible no
 * ayudaria a nadie.
 */
async function loadSuggestions(
  supabase: Awaited<ReturnType<typeof getWorkspace>>["supabase"],
  workspaceId: string,
  metadata: Json | null,
): Promise<LinkSuggestion[]> {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return [];

  const raw = (metadata as Record<string, unknown>).link_suggestions;
  if (!Array.isArray(raw) || raw.length === 0) return [];

  const parsed = raw
    .map((item) => item as { contact_id?: string; reason?: string; handle?: string })
    .filter((item): item is { contact_id: string; reason?: string; handle?: string } =>
      typeof item.contact_id === "string",
    );

  if (parsed.length === 0) return [];

  const { data: candidates } = await supabase
    .from("contacts")
    .select("id, display_name")
    .eq("workspace_id", workspaceId)
    .in("id", parsed.map((p) => p.contact_id));

  const byId = new Map((candidates ?? []).map((c) => [c.id, c.display_name]));

  return parsed
    .filter((p) => byId.has(p.contact_id))
    .map((p) => ({
      contactId: p.contact_id,
      reason: p.reason ?? "username",
      handle: p.handle,
      candidateName: byId.get(p.contact_id) ?? null,
    }));
}

/**
 * El estado efectivo del email secundario, solo si es distinto del del contacto (por ejemplo, otro contacto con esa
 * direccion se dio de baja). Sin secundario, o si no se puede comprobar, nada: la ficha muestra un solo estado.
 */
async function secondaryAddressStatus(
  workspaceId: string,
  email: string | null,
  secondary: string | null,
  contactStatus: string,
): Promise<{ status: string } | null> {
  if (!email?.trim() || !secondary?.trim()) return null;
  try {
    const service = await createServiceClient();
    const status = await addressEmailStatus(service, workspaceId, secondary);
    return status && status !== contactStatus ? { status } : null;
  } catch {
    return null;
  }
}
