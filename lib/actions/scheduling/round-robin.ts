"use server";

/**
 * Eventos rotatorios (00557): crear uno, cambiar sus reglas y sus participantes, y el usuario de
 * agenda del negocio. Todo pide `scheduling.team_events` y escribe con el cliente de servicio
 * DESPUÉS de chequearlo, filtrando por el negocio de la sesión. La columna `round_robin` solo
 * cambia por sus funciones (`set_round_robin_*`, RR001).
 */

import { revalidatePath } from "next/cache";
import { getPermissionAction } from "@/lib/auth/guards";
import { createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";
import type { Json } from "@/lib/types/database";
import { DEFAULT_MINIMUM_NOTICE_MINUTES, DEFAULT_PERIOD_DAYS } from "@/lib/scheduling/limits/buffers";
import { EVENT_COLORS, suggestSlug } from "@/lib/scheduling/event-validation";
import { defaultBookingFields } from "@/lib/scheduling/booking-fields";
import { isValidSlug, slugify } from "@/lib/scheduling/slug";
import { defaultAssignmentForArea } from "@/lib/scheduling/assignment";
import { resolveCategory } from "@/lib/scheduling/categories";
import { getEventType, listCategories, toCategoryRow } from "@/lib/scheduling/data/event-types";
import { createEventFlows } from "@/lib/scheduling/automation/templates";
import { validateUsername } from "@/lib/scheduling/profile";
import { takenUsernamesForBusiness } from "@/lib/scheduling/data/profiles";
import { getWorkspaceMembers } from "@/lib/workspace-members";
import {
  defaultRoundRobinSettings,
  newParticipant,
  roundRobinSettingsProblems,
  ROUND_ROBIN_EXISTING_OWNER,
  ROUND_ROBIN_MODES,
  ROUND_ROBIN_ON_RESCHEDULE,
  ROUND_ROBIN_OWNER_ROLES,
  ROUND_ROBIN_PERIODS,
  MAX_LEAD_MAX,
  MAX_LEAD_MIN,
  PRIORITY_MAX,
  PRIORITY_MIN,
  type RoundRobinMode,
  type RoundRobinSettings,
} from "@/lib/scheduling/round-robin/settings";

const LIST_PATH = "/dashboard/agenda/configuracion/eventos";

export type RoundRobinActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string; needsConfirmation?: boolean; field?: string };

const NO_PERMISSION = "No tenés permiso para crear ni editar los eventos rotatorios del negocio";

async function teamCtx() {
  return getPermissionAction("scheduling.team_events");
}

/** Un evento rotatorio del negocio de la sesión, o el error. */
async function roundRobinOf(eventId: string) {
  const ctx = await teamCtx();
  if (!ctx) return { error: NO_PERMISSION } as const;
  const row = await getEventType(ctx.supabase, eventId);
  if (!row || row.workspace_id !== ctx.workspace.id || row.scheduling_type !== "round_robin") return { error: "No encontré ese evento rotatorio" } as const;
  return { ctx, row } as const;
}

function dbError(code: string | undefined, message: string | undefined): string {
  switch (code) {
    case "RR003":
      return "Esa persona ya participa.";
    case "RR004":
      return "Esa persona ya no participa.";
    case "RR006":
      return "Esa persona no es del equipo.";
    case "RR005":
      return "Esos valores no son válidos.";
    case "RR002":
      return "No encontré ese evento rotatorio.";
    default:
      return `No pude guardar: ${message ?? ""}`;
  }
}

export interface NewRoundRobinInput {
  title: string;
  slug: string;
  categoryId: string;
  durationMinutes: number;
  locationType: "google_meet" | "manual";
  locationText?: string | null;
  mode: RoundRobinMode;
  participantIds: string[];
  /** Si el negocio todavía no tiene usuario de agenda, se guarda junto con el evento. */
  businessUsername?: string | null;
}

/** «Nuevo evento» → Rotatorio (P1): nace inactivo, con su reparto y los flujos sugeridos apagados. */
export async function createRoundRobinEvent(input: NewRoundRobinInput): Promise<RoundRobinActionResult<{ id: string; flows: number }>> {
  const ctx = await teamCtx();
  if (!ctx) return { ok: false, error: NO_PERMISSION };
  const service = await createServiceClient();

  const title = (input.title ?? "").trim();
  if (title.length < 1 || title.length > 120) return { ok: false, error: "El título es obligatorio", field: "title" };
  const slug = slugify(input.slug || suggestSlug(title)).slice(0, 60);
  if (!isValidSlug(slug, 1, 60)) return { ok: false, error: "El link solo admite minúsculas, números y guiones", field: "slug" };
  if (input.durationMinutes < 5 || input.durationMinutes > 480) return { ok: false, error: "La duración va de 5 a 480 minutos", field: "duration" };
  if (input.locationType === "manual" && !(input.locationText ?? "").trim()) return { ok: false, error: "Escribí la ubicación", field: "locationText" };
  if (!ROUND_ROBIN_MODES.includes(input.mode)) return { ok: false, error: "Elegí cómo se reparte", field: "mode" };

  const categories = (await listCategories(ctx.supabase, ctx.workspace.id)).map(toCategoryRow);
  const { area, type } = resolveCategory(input.categoryId, categories);
  if (!area) return { ok: false, error: "Elegí un área", field: "categoryId" };
  if ((type ?? area).archived_at) return { ok: false, error: "Esa categoría está archivada", field: "categoryId" };

  // Los participantes: solo gente del equipo.
  const members = await getWorkspaceMembers(ctx.workspace.id);
  const memberIds = new Set(members.map((m) => m.userId.toLowerCase()));
  const ids = [...new Set((input.participantIds ?? []).map((id) => id.toLowerCase()))];
  if (ids.some((id) => !memberIds.has(id))) return { ok: false, error: "Alguna de esas personas no es del equipo", field: "participants" };

  // El usuario de agenda del negocio, si todavía no hay.
  const current = (ctx.workspace as { scheduling_username?: string | null }).scheduling_username ?? null;
  if (!current) {
    const saved = await writeBusinessUsername(service, ctx.workspace.id, input.businessUsername ?? "");
    if (!saved.ok) return { ok: false, error: saved.error, field: "businessUsername" };
  }

  const settings: RoundRobinSettings = { ...defaultRoundRobinSettings(input.mode), participants: ids.map((id) => newParticipant(id)) };
  const { data, error } = await service
    .from("event_types")
    .insert({
      workspace_id: ctx.workspace.id,
      owner_user_id: null,
      scheduling_type: "round_robin",
      round_robin: settings as unknown as Json,
      category_id: input.categoryId,
      title,
      slug,
      duration_minutes: input.durationMinutes,
      color: EVENT_COLORS[0],
      location_type: input.locationType,
      location_text: input.locationType === "manual" ? (input.locationText ?? "").trim().slice(0, 500) : null,
      status: "inactive",
      schedule_id: null,
      destination_calendar_id: null,
      conflict_calendar_ids: [],
      minimum_notice_minutes: DEFAULT_MINIMUM_NOTICE_MINUTES,
      period_type: "rolling_calendar",
      period_days: DEFAULT_PERIOD_DAYS,
      contact_assignment: defaultAssignmentForArea(area),
      booking_fields: defaultBookingFields() as unknown as Json,
    })
    .select("id")
    .maybeSingle();
  if (error || !data) {
    return { ok: false, error: error?.code === "23505" ? "Ya hay un evento rotatorio con ese link" : `No pude crear el evento: ${error?.message ?? ""}`, field: "slug" };
  }

  const autoFlows = (ctx.workspace as { scheduling_auto_create_flows?: boolean }).scheduling_auto_create_flows !== false;
  const flows = autoFlows ? await createEventFlows(service, { workspaceId: ctx.workspace.id, eventTypeId: data.id, eventTitle: title }) : 0;

  await logAudit({
    supabase: service,
    workspaceId: ctx.workspace.id,
    entityType: "event_type",
    entityId: data.id,
    action: "event_type.created",
    metadata: { title, slug, flows, round_robin: true, mode: input.mode, participants: ids.length },
    performedBy: ctx.user.id,
  });
  revalidatePath(LIST_PATH);
  return { ok: true, data: { id: data.id, flows } };
}

export interface RoundRobinRulesInput {
  eventId: string;
  mode?: string;
  maxLead?: number;
  period?: string;
  onReschedule?: string;
  existingOwner?: string;
  ownerRole?: string;
}

/** Las reglas del reparto (P2). Nunca toca la lista de participantes. */
export async function saveRoundRobinSettings(input: RoundRobinRulesInput): Promise<RoundRobinActionResult> {
  const owned = await roundRobinOf(input.eventId);
  if ("error" in owned) return { ok: false, error: owned.error ?? NO_PERMISSION };
  const { ctx, row } = owned;

  const patch: Record<string, unknown> = {};
  if (input.mode !== undefined) {
    if (!ROUND_ROBIN_MODES.includes(input.mode as never)) return { ok: false, error: "Elegí cómo se reparte" };
    patch.mode = input.mode;
  }
  if (input.maxLead !== undefined) {
    if (!Number.isInteger(input.maxLead) || input.maxLead < MAX_LEAD_MIN || input.maxLead > MAX_LEAD_MAX) {
      return { ok: false, error: `La ventaja máxima va de ${MAX_LEAD_MIN} a ${MAX_LEAD_MAX}` };
    }
    patch.max_lead = input.maxLead;
  }
  if (input.period !== undefined) {
    if (!ROUND_ROBIN_PERIODS.includes(input.period as never)) return { ok: false, error: "Elegí un período" };
    patch.period = input.period;
  }
  if (input.onReschedule !== undefined) {
    if (!ROUND_ROBIN_ON_RESCHEDULE.includes(input.onReschedule as never)) return { ok: false, error: "Elegí qué pasa al reagendar" };
    patch.on_reschedule = input.onReschedule;
  }
  if (input.existingOwner !== undefined) {
    if (!ROUND_ROBIN_EXISTING_OWNER.includes(input.existingOwner as never)) return { ok: false, error: "Elegí qué pasa con el responsable" };
    patch.existing_owner = input.existingOwner;
  }
  if (input.ownerRole !== undefined) {
    if (!ROUND_ROBIN_OWNER_ROLES.includes(input.ownerRole as never)) return { ok: false, error: "Elegí quién es el responsable" };
    patch.owner_role = input.ownerRole;
  }

  const service = await createServiceClient();
  const { error } = await service.rpc("set_round_robin_settings", { p_event_type_id: row.id, p_settings: patch as unknown as Json });
  if (error) return { ok: false, error: dbError(error.code, error.message) };

  await logAudit({ supabase: service, workspaceId: ctx.workspace.id, entityType: "event_type", entityId: row.id, action: "event_type.round_robin_rules", metadata: patch as Record<string, Json>, performedBy: ctx.user.id });
  revalidatePath(`${LIST_PATH}/${row.id}`);
  return { ok: true };
}

export interface RoundRobinParticipantInput {
  eventId: string;
  userId: string;
  action: "add" | "update" | "pause" | "resume" | "remove" | "move";
  priority?: number;
  maxPerDay?: number | null;
  maxPerWeek?: number | null;
  index?: number;
  /** Quitar a alguien con reuniones futuras pide confirmar (RR-09). */
  confirm?: boolean;
}

/** Un participante por vez (P2): agregar, editar, pausar, reactivar, mover o quitar. */
export async function saveRoundRobinParticipant(input: RoundRobinParticipantInput): Promise<RoundRobinActionResult> {
  const owned = await roundRobinOf(input.eventId);
  if ("error" in owned) return { ok: false, error: owned.error ?? NO_PERMISSION };
  const { ctx, row } = owned;
  const service = await createServiceClient();

  const patch: Record<string, unknown> = {};
  if (input.priority !== undefined) {
    if (!Number.isInteger(input.priority) || input.priority < PRIORITY_MIN || input.priority > PRIORITY_MAX) {
      return { ok: false, error: `La prioridad va de ${PRIORITY_MIN} a ${PRIORITY_MAX}` };
    }
    patch.priority = input.priority;
  }
  for (const [key, value, max] of [["max_per_day", input.maxPerDay, 100], ["max_per_week", input.maxPerWeek, 500]] as const) {
    if (value === undefined) continue;
    if (value !== null && (!Number.isInteger(value) || value < 1 || value > max)) return { ok: false, error: `El tope va de 1 a ${max} (vacío = el del evento)` };
    patch[key] = value;
  }
  if (input.action === "move") patch.index = input.index ?? 0;

  // Quitar a alguien con reuniones futuras: se confirma antes. Sus reuniones siguen con esa persona.
  if (input.action === "remove" && !input.confirm) {
    const { count } = await service
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("event_type_id", row.id)
      .eq("host_user_id", input.userId)
      .eq("status_group", "active")
      .gt("start_at", new Date().toISOString());
    if ((count ?? 0) > 0) {
      return {
        ok: false,
        needsConfirmation: true,
        error: `Tiene ${count} ${count === 1 ? "reunión futura" : "reuniones futuras"} de este evento. Quedan con esa persona: si hace falta, reasignalas desde la Agenda.`,
      };
    }
  }

  const { data, error } = await service.rpc("set_round_robin_participant", {
    p_event_type_id: row.id,
    p_user_id: input.userId,
    p_action: input.action,
    p_patch: patch as unknown as Json,
  });
  if (error) return { ok: false, error: dbError(error.code, error.message) };
  if (roundRobinSettingsProblems(data).length > 0) return { ok: false, error: "No pude guardar el reparto" };

  await logAudit({
    supabase: service,
    workspaceId: ctx.workspace.id,
    entityType: "event_type",
    entityId: row.id,
    action: `event_type.round_robin_${input.action}`,
    metadata: { user_id: input.userId, ...patch } as Record<string, Json>,
    performedBy: ctx.user.id,
  });
  revalidatePath(`${LIST_PATH}/${row.id}`);
  return { ok: true };
}

/** Escribe el usuario de agenda del negocio, validado contra TODOS los usuarios de la instalación. */
async function writeBusinessUsername(
  service: Awaited<ReturnType<typeof createServiceClient>>,
  workspaceId: string,
  raw: string,
): Promise<{ ok: true; username: string } | { ok: false; error: string }> {
  const taken = (await takenUsernamesForBusiness(service, workspaceId)).filter(Boolean);
  const checked = validateUsername(raw, { taken });
  if (!checked.ok) return { ok: false, error: checked.message };
  const { error } = await service.from("workspaces").update({ scheduling_username: checked.username }).eq("id", workspaceId);
  if (error) {
    if (error.code === "SU001" || error.code === "23505") return { ok: false, error: "Ese usuario ya está en uso: probá con otro" };
    if (error.code === "23514") return { ok: false, error: "Solo minúsculas, números y guiones, de 3 a 40 caracteres" };
    return { ok: false, error: `No pude guardar el usuario: ${error.message}` };
  }
  return { ok: true, username: checked.username };
}

/**
 * El usuario de agenda del negocio (P8). Cambiarlo con rotatorios activos pide confirmar; los
 * links anteriores siguen funcionando (`event_type_moved_links`).
 */
export async function saveBusinessUsername(input: { username: string; confirmBrokenLinks?: boolean }): Promise<RoundRobinActionResult<{ username: string }>> {
  const ctx = await teamCtx();
  if (!ctx) return { ok: false, error: NO_PERMISSION };
  const service = await createServiceClient();
  const current = (ctx.workspace as { scheduling_username?: string | null }).scheduling_username ?? null;
  const next = (input.username ?? "").trim().toLowerCase();
  if (current && current === next) return { ok: true, data: { username: current } };

  const { data: events } = await service
    .from("event_types")
    .select("id, slug, status")
    .eq("workspace_id", ctx.workspace.id)
    .is("owner_user_id", null)
    .is("deleted_at", null);
  const active = (events ?? []).filter((e) => e.status !== "inactive").length;
  if (current) {
    if (active > 0 && !input.confirmBrokenLinks) {
      return {
        ok: false,
        needsConfirmation: true,
        error: `Cambia el link de ${active === 1 ? "1 evento rotatorio" : `${active} eventos rotatorios`}. Los links anteriores siguen funcionando.`,
      };
    }
  }

  const saved = await writeBusinessUsername(service, ctx.workspace.id, next);
  if (!saved.ok) return { ok: false, error: saved.error, field: "username" };

  // Los links anteriores siguen abriendo cada evento (00290).
  if (current && (events ?? []).length > 0) {
    const { error } = await service.from("event_type_moved_links").upsert(
      (events ?? []).map((e) => ({ username: current, slug: e.slug, workspace_id: ctx.workspace.id, event_type_id: e.id })),
      { onConflict: "username,slug", ignoreDuplicates: true },
    );
    if (error) console.error("[agenda] no pude guardar los links anteriores del negocio:", error.message);
  }

  await logAudit({
    supabase: service,
    workspaceId: ctx.workspace.id,
    entityType: "workspace",
    entityId: ctx.workspace.id,
    action: "workspace.scheduling_username",
    changes: { scheduling_username: { old: current, new: saved.username } },
    performedBy: ctx.user.id,
  });
  revalidatePath(LIST_PATH);
  revalidatePath("/dashboard/agenda/configuracion/ajustes");
  return { ok: true, data: { username: saved.username } };
}
