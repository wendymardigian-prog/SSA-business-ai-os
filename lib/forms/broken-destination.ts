/**
 * «Destino roto»: un camino de «Después de enviar» lleva a un evento de la agenda que se apagó, se borró o
 * cuyo dueño quedó inactivo. Mientras tanto la persona ve el final por defecto (`resolveEnd`) y se avisa por campana y
 * correo a Owner y Admin (`notifySystemFailure`, evento `system_failures`) y a quien editó el formulario por última vez
 * (`form_destination_broken_editor`, si no es Owner ni Admin).
 *
 * UNA sola vez hasta que se arregle: `forms.success_alerts` guarda `{ <camino>: <evento> }` de lo ya avisado. Un camino
 * que vuelve a funcionar se borra de ahí (al pasar alguien por él), y publicar lo vacía entero (configuración nueva).
 *
 * Se detecta en dos momentos: al enviar (lo que se encuentra roto) y al apagar o borrar un evento (`alertFormsUsingEvent`).
 * Nada de esto lanza: un aviso que falla no tumba un envío ni el cambio de un evento.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/types/database";
import { notifySystemFailure } from "@/lib/notifications/system-alerts";
import { createNotification } from "@/lib/notifications/create";
import { loadPublicBaseUrl } from "@/lib/public-url";
import { eventPublicUrl } from "@/lib/scheduling/public-url";
import { FALLBACK_ID, validateSuccess, type SuccessConfig } from "./success";
import type { EndOutcome, EventInfo } from "./success-paths";

type Db = SupabaseClient<Database>;

export type SuccessAlerts = Record<string, string>;

/** Lo guardado en `forms.success_alerts`, leído con cuidado. */
export function parseSuccessAlerts(raw: unknown): SuccessAlerts {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: SuccessAlerts = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === "string" && k.length <= 40) out[k] = v;
  return out;
}

/** La clave guardada de un destino roto (un link que no arma una dirección válida no tiene evento). */
const markOf = (eventTypeId: string | null) => eventTypeId ?? "link";

/**
 * Qué avisar y qué limpiar después de un envío. PURO.
 *  - `toAlert`: los rotos que todavía no avisaron (o que avisaron con otro evento).
 *  - `next`: el estado nuevo; `null` si no cambia nada (así no se escribe en cada envío).
 * `mode: null` = no viene de un envío (un evento que se apagó): no se limpia nada.
 */
export function planBrokenAlerts(current: SuccessAlerts, outcome: Pick<EndOutcome, "path" | "kind" | "broken">, mode: SuccessConfig["mode"] | null): {
  toAlert: Array<{ id: string; eventTypeId: string | null }>;
  next: SuccessAlerts | null;
} {
  const next: SuccessAlerts = { ...current };
  const toAlert: Array<{ id: string; eventTypeId: string | null }> = [];
  for (const item of outcome.broken ?? []) {
    if (next[item.id] === markOf(item.eventTypeId)) continue;
    next[item.id] = markOf(item.eventTypeId);
    toAlert.push(item);
  }
  // Lo que funcionó en este envío deja de estar roto.
  const brokenIds = new Set((outcome.broken ?? []).map((b) => b.id));
  const worked = outcome.path ? outcome.path.id : mode === "page" ? "page" : mode === "branches" ? FALLBACK_ID : null;
  if (worked && !brokenIds.has(worked) && worked in next) delete next[worked];
  const changed = Object.keys(next).length !== Object.keys(current).length || Object.entries(next).some(([k, v]) => current[k] !== v);
  return { toAlert, next: changed ? next : null };
}

/** El nombre de un camino para el aviso. */
export function brokenPathLabel(success: SuccessConfig, id: string): string {
  if (id === "page") return "«Llevar a otra página»";
  if (id === FALLBACK_ID) return "«Si no se cumple ninguno»";
  if (success.mode !== "branches") return "un camino";
  const index = success.branches.findIndex((b) => b.id === id);
  if (index < 0) return "un camino";
  const name = success.branches[index].name.trim();
  return `el camino ${index + 1}${name ? ` («${name}»)` : ""}`;
}

/** Avisa de los destinos rotos nuevos de un formulario. Nunca lanza. */
export async function notifyBrokenDestinations(
  service: Db,
  input: { workspaceId: string; formId: string; formName: string; updatedBy: string | null; success: SuccessConfig; items: Array<{ id: string; eventTypeId: string | null }> },
): Promise<void> {
  if (input.items.length === 0) return;
  try {
    let editorIsAdmin = true;
    if (input.updatedBy) {
      const { data } = await service.from("workspace_members").select("role").eq("workspace_id", input.workspaceId).eq("user_id", input.updatedBy).maybeSingle();
      editorIsAdmin = !data || data.role === "owner" || data.role === "admin";
    }
    for (const item of input.items) {
      const where = brokenPathLabel(input.success, item.id);
      const title = `«${input.formName}» lleva a un evento apagado`;
      const body = item.eventTypeId
        ? `${where[0].toUpperCase()}${where.slice(1)} lleva a un evento de la agenda que está apagado o se borró. Mientras tanto, quien responde ve el final de «Si no se cumple ninguno». Elige otro evento o vuelve a encenderlo.`
        : `${where[0].toUpperCase()}${where.slice(1)} no arma una dirección válida. Mientras tanto, quien responde ve el final por defecto. Revisa la dirección.`;
      await notifySystemFailure({
        supabase: service,
        workspaceId: input.workspaceId,
        type: "form_destination_broken",
        key: `form:${input.formId}:${item.id}:${item.eventTypeId ?? "link"}`,
        title,
        body,
        area: "forms",
        metadata: { form_id: input.formId, path_id: item.id, event_type_id: item.eventTypeId },
      });
      if (input.updatedBy && !editorIsAdmin) {
        await createNotification({
          supabase: service,
          workspaceId: input.workspaceId,
          type: "form_destination_broken_editor",
          title,
          body,
          entityType: "form",
          entityId: input.formId,
          recipientId: input.updatedBy,
          metadata: { path_id: item.id, event_type_id: item.eventTypeId },
        });
      }
    }
  } catch (err) {
    console.error(`[forms] no pude avisar del destino roto (form=${input.formId}):`, err instanceof Error ? err.message : "error");
  }
}

/** Después de un envío: avisa lo nuevo y guarda el estado. Nunca lanza. */
export async function handleOutcomeAlerts(
  service: Db,
  input: { workspaceId: string; formId: string; formName: string; updatedBy: string | null; success: SuccessConfig; alerts: SuccessAlerts; outcome: EndOutcome; fromSubmit: boolean },
): Promise<void> {
  try {
    const plan = planBrokenAlerts(input.alerts, input.outcome, input.fromSubmit ? input.success.mode : null);
    if (plan.next) {
      const { error } = await service.from("forms").update({ success_alerts: plan.next as unknown as Json } as never).eq("id", input.formId);
      if (error) console.error(`[forms] no pude guardar los avisos de destino roto (form=${input.formId}, code=${error.code ?? "?"})`);
    }
    await notifyBrokenDestinations(service, { ...input, items: plan.toAlert });
  } catch (err) {
    console.error(`[forms] fallo el aviso de destino roto (form=${input.formId}):`, err instanceof Error ? err.message : "error");
  }
}

// ── Cargar los eventos de un final ───────────────────────────────────────────

/**
 * Los eventos que usa un final, con su link público. Un evento apagado, borrado, interno, de otro negocio o con su dueño
 * inactivo o sin usuario queda con `url: null` («Destino roto»). Ocultos sí sirven (abren con su link directo).
 */
export async function loadEndEvents(service: Db, workspaceId: string, ids: string[]): Promise<Map<string, EventInfo>> {
  const out = new Map<string, EventInfo>();
  const wanted = ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (wanted.length === 0) return out;
  const [{ data: events, error }, base] = await Promise.all([
    service.from("event_types").select("id, title, slug, status, owner_user_id, deleted_at, is_internal").eq("workspace_id", workspaceId).in("id", wanted),
    loadPublicBaseUrl(service, workspaceId),
  ]);
  if (error) throw new Error(`no pude leer los eventos: ${error.code ?? "?"}`);
  const owners = [...new Set((events ?? []).map((e) => e.owner_user_id).filter((id): id is string => Boolean(id)))];
  const [{ data: profiles, error: pErr }, { data: ws }] = await Promise.all([
    owners.length
      ? service.from("scheduling_profiles").select("user_id, username, is_active").eq("workspace_id", workspaceId).in("user_id", owners)
      : Promise.resolve({ data: [] as Array<{ user_id: string; username: string; is_active: boolean }>, error: null }),
    service.from("workspaces").select("scheduling_username").eq("id", workspaceId).maybeSingle(),
  ]);
  if (pErr) throw new Error(`no pude leer los perfiles de agenda: ${pErr.code ?? "?"}`);
  const byUser = new Map((profiles ?? []).map((p) => [p.user_id, p]));
  // Un rotatorio (sin dueño, 00557) se abre con el usuario del negocio.
  const businessUsername = (ws as { scheduling_username?: string | null } | null)?.scheduling_username?.trim() || null;
  for (const e of events ?? []) {
    const profile = e.owner_user_id ? byUser.get(e.owner_user_id) : null;
    const username = e.owner_user_id ? (profile?.is_active ? profile.username?.trim() || null : null) : businessUsername;
    const open = !e.deleted_at && !e.is_internal && (e.status === "active" || e.status === "hidden") && !!username;
    out.set(e.id, { id: e.id, name: e.title, url: open ? eventPublicUrl(base, username!, e.slug) : null });
  }
  return out;
}

// ── Al apagar o borrar un evento ─────────────────────────────────────────────

/**
 * Busca los formularios publicados cuyo final publicado usa este evento y avisa (una vez hasta que se arregle). Lo
 * llaman `setEventStatus` y `deleteEventType` en `after()`. Nunca lanza.
 */
export async function alertFormsUsingEvent(service: Db, workspaceId: string, eventTypeId: string): Promise<void> {
  try {
    const { data: forms, error } = await service
      .from("forms")
      .select("id, name, success, success_alerts, updated_by, current_version_id")
      .eq("workspace_id", workspaceId)
      .eq("status", "published")
      .not("current_version_id", "is", null);
    if (error || !forms?.length) return;
    const versionIds = forms.map((f) => f.current_version_id).filter((id): id is string => Boolean(id));
    const { data: versions } = await service.from("form_versions").select("id, success").in("id", versionIds);
    const byVersion = new Map((versions ?? []).map((v) => [v.id, v.success]));

    for (const form of forms) {
      const parsed = validateSuccess(byVersion.get(form.current_version_id ?? "") ?? form.success);
      if (!parsed.ok) continue;
      const success = parsed.success;
      const items = pathsUsingEvent(success, eventTypeId).map((id) => ({ id, eventTypeId }));
      if (items.length === 0) continue;
      const alerts = parseSuccessAlerts(form.success_alerts);
      await handleOutcomeAlerts(service, {
        workspaceId,
        formId: form.id,
        formName: form.name,
        updatedBy: form.updated_by,
        success,
        alerts,
        outcome: { path: null, kind: "message", broken: items },
        fromSubmit: false,
      });
    }
  } catch (err) {
    console.error("[forms] no pude revisar los formularios del evento:", err instanceof Error ? err.message : "error");
  }
}

/** Los caminos (o `page` / `fallback`) que llevan a un evento. PURO. */
export function pathsUsingEvent(success: SuccessConfig, eventTypeId: string): string[] {
  if (success.mode === "page") return success.page.dest === "event" && success.page.eventTypeId === eventTypeId ? ["page"] : [];
  if (success.mode !== "branches") return [];
  const out = success.branches.filter((b) => b.result.kind === "page" && b.result.dest === "event" && b.result.eventTypeId === eventTypeId).map((b) => b.id);
  if (success.fallback.kind === "page" && success.fallback.dest === "event" && success.fallback.eventTypeId === eventTypeId) out.push(FALLBACK_ID);
  return out;
}
