/**
 * Lo que hace falta para los botones de cada aviso de la página visible (`row-actions.ts`): el contacto del registro
 * al que apunta, si la tarea es un pedido de asistencia abierto y el formulario de una respuesta.
 *
 * Solo para los avisos de ESA página (hasta 50), con el cliente DE LA PERSONA: lo que la RLS no le deja ver no
 * genera botón. Cada consulta va aparte y en su try: si una falla, esa fila queda sin botones extra, nunca se cae la
 * pantalla. Una tabla que este negocio no tiene (la plantilla sin un módulo) es lo mismo que un error: sin botón.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseAttendanceRef, type NotificationRelated } from "@/lib/notifications/row-actions";

type Item = { id: string; type: string; entityType: string | null; entityId: string | null; metadata: Record<string, unknown> };

/** Las tablas cuyo registro tiene un contacto, por el tipo de entidad del aviso. */
const CONTACT_TABLES: Record<string, string> = {
  booking: "bookings",
  conversation: "conversations",
  form_submission: "form_submissions", // @plantilla-quitar(formularios)
  sale: "sales", // @plantilla-quitar(ventas)
  call: "calls", // @plantilla-quitar(llamadas)
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function safe<T>(label: string, run: () => PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T | null> {
  try {
    const { data, error } = await run();
    if (error) {
      console.error(`[notificaciones] botones (${label}):`, error.message);
      return null;
    }
    return data;
  } catch (err) {
    console.error(`[notificaciones] botones (${label}):`, err instanceof Error ? err.message : "error");
    return null;
  }
}

/** El contacto que un aviso trae en su metadata (solo si es un uuid). */
function metadataContact(it: Item): string | null {
  const c = it.metadata.contact_id;
  return typeof c === "string" && UUID.test(c) ? c : null;
}

export async function loadNotificationRelated(
  supabase: SupabaseClient<any>,
  workspaceId: string,
  items: readonly Item[],
  viewer: { canMarkAttendance: boolean; canManageForms: boolean },
): Promise<Record<string, NotificationRelated>> {
  const idsByEntity = new Map<string, Set<string>>();
  for (const it of items) {
    if (!it.entityType || !it.entityId || !UUID.test(it.entityId)) continue;
    if (it.entityType !== "task" && !CONTACT_TABLES[it.entityType]) continue;
    const set = idsByEntity.get(it.entityType) ?? new Set<string>();
    set.add(it.entityId);
    idsByEntity.set(it.entityType, set);
  }

  // entidad → id → { contacto, pedido }
  const found = new Map<string, Map<string, { contactId: string | null; attendanceRef?: string | null; open?: boolean }>>();
  await Promise.all(
    [...idsByEntity].map(async ([entity, ids]) => {
      const list = [...ids];
      const rows =
        entity === "task"
          ? await safe<Array<{ id: string; contact_id: string | null; source_ref: string | null; status: string; deleted_at: string | null }>>("tareas", () =>
              supabase.from("tasks").select("id, contact_id, source_ref, status, deleted_at").eq("workspace_id", workspaceId).in("id", list),
            )
          : await safe<Array<{ id: string; contact_id: string | null }>>(entity, () =>
              supabase.from(CONTACT_TABLES[entity]).select("id, contact_id").eq("workspace_id", workspaceId).in("id", list),
            );
      const byId = new Map<string, { contactId: string | null; attendanceRef?: string | null; open?: boolean }>();
      for (const r of rows ?? []) {
        const row = r as { id: string; contact_id: string | null; source_ref?: string | null; status?: string; deleted_at?: string | null };
        byId.set(row.id, { contactId: row.contact_id, attendanceRef: row.source_ref ?? null, open: row.status !== "completed" && !row.deleted_at });
      }
      found.set(entity, byId);
    }),
  );

  // Solo los contactos que la persona ve: un link a una ficha que no puede abrir sería un 404.
  const contactIds = new Set<string>();
  for (const byId of found.values()) for (const v of byId.values()) if (v.contactId) contactIds.add(v.contactId);
  // @plantilla-desde(servicios)
  // La comunidad del portal: el alumno viaja en la metadata del aviso (00555).
  for (const it of items) if (it.entityType === "community_post") { const c = metadataContact(it); if (c) contactIds.add(c); }
  // @plantilla-hasta(servicios)
  const visible = new Set<string>();
  if (contactIds.size > 0) {
    const rows = await safe<Array<{ id: string }>>("contactos", () =>
      supabase.from("contacts").select("id").eq("workspace_id", workspaceId).is("deleted_at", null).in("id", [...contactIds]),
    );
    for (const r of rows ?? []) visible.add(r.id);
  }

  const out: Record<string, NotificationRelated> = {};
  for (const it of items) {
    const rel: NotificationRelated = {};
    const hit = it.entityType && it.entityId ? found.get(it.entityType)?.get(it.entityId) : undefined;
    if (hit?.contactId && visible.has(hit.contactId)) rel.contactId = hit.contactId;
    // @plantilla-desde(servicios)
    if (it.entityType === "community_post") {
      const c = metadataContact(it);
      if (c && visible.has(c)) rel.contactId = c;
    }
    // @plantilla-hasta(servicios)
    // @plantilla-desde(servicios)
    if (it.entityType === "task" && hit?.open && hit.contactId && viewer.canMarkAttendance) {
      const ref = parseAttendanceRef(hit.attendanceRef);
      if (ref && it.entityId) rel.attendance = { taskId: it.entityId, contactId: hit.contactId, ...ref };
    }
    // @plantilla-hasta(servicios)
    // @plantilla-desde(formularios)
    if (it.type === "form_submitted" && viewer.canManageForms && typeof it.metadata.form_id === "string" && UUID.test(it.metadata.form_id)) {
      rel.muteFormId = it.metadata.form_id;
    }
    // @plantilla-hasta(formularios)
    if (Object.keys(rel).length > 0) out[it.id] = rel;
  }
  return out;
}
