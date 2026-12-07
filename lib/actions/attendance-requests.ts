"use server";
// @plantilla-quitar(servicios)

import { revalidatePath } from "next/cache";
import { getPermissionAction } from "@/lib/auth/guards";
import { svcRpc } from "@/lib/services/db";
import { completeTask } from "@/lib/actions/tasks";
import { bellRecipientFilter } from "@/lib/notifications/bell-filter";
import { parseAttendanceRef } from "@/lib/notifications/row-actions";

/**
 * Confirmar o rechazar un pedido de asistencia del portal desde Notificaciones. El pedido ES la tarea que crea el
 * portal (`source_ref = portal_att:<clase>:<día>`): no hay otra tabla.
 *
 * - Confirmar: marca la asistencia del alumno en esa clase (`attendance_mark`, la misma que el panel de la clase,
 *   idempotente) y recién después completa la tarea. Si marcar falla, la tarea queda abierta.
 * - Rechazar: completa la tarea sin marcar nada (el alumno lo ve como «revisado»).
 *
 * Pide `attendance.manage`; la tarea se lee con la sesión (si no la ve, no hay nada que hacer) y la completa la acción
 * de Tareas, con su propio permiso. Al final quedan leídos los avisos de esa tarea de quien resolvió.
 */

export type AttendanceDecision = "confirm" | "reject";
export type AttendanceResult = { ok: true; message: string } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveAttendanceRequest(taskId: string, decision: AttendanceDecision): Promise<AttendanceResult> {
  if (!UUID.test(taskId) || (decision !== "confirm" && decision !== "reject")) return { ok: false, error: "Los datos no son válidos." };
  const ctx = await getPermissionAction("attendance.manage");
  if (!ctx) return { ok: false, error: "No tenés permiso para marcar asistencias." };

  try {
    const { data: task, error } = await ctx.supabase
      .from("tasks")
      .select("id, contact_id, source_ref, status, deleted_at")
      .eq("id", taskId)
      .eq("workspace_id", ctx.workspace.id)
      .maybeSingle();
    if (error) {
      console.error("[asistencia] no pude leer el pedido:", error.message);
      return { ok: false, error: "No pude leer el pedido. Probá de nuevo." };
    }
    const ref = parseAttendanceRef(task?.source_ref);
    if (!task || task.deleted_at || !ref || !task.contact_id) return { ok: false, error: "Ese pedido ya no existe o no lo podés ver." };
    if (task.status === "completed") {
      await markTaskNoticesRead(ctx, taskId);
      return { ok: true, message: "Ya estaba resuelto." };
    }

    if (decision === "confirm") {
      const marked = await svcRpc<string>(ctx.supabase, "attendance_mark", {
        p_live_session_id: ref.sessionId,
        p_occurs_on: ref.occursOn,
        p_contact_id: task.contact_id,
        p_source: "team",
      });
      if (!marked.ok) return { ok: false, error: `No pude marcar la asistencia: ${marked.error.message}` };
    }

    const done = await completeTask(taskId, true);
    if (!done.ok) {
      return {
        ok: false,
        error: decision === "confirm" ? `La asistencia quedó marcada, pero no pude completar la tarea: ${done.error}` : done.error,
      };
    }

    await markTaskNoticesRead(ctx, taskId);
    revalidatePath("/dashboard");
    return { ok: true, message: decision === "confirm" ? "Asistencia confirmada." : "Pedido rechazado." };
  } catch (err) {
    console.error("[asistencia] error inesperado:", err instanceof Error ? err.message : "error");
    return { ok: false, error: "Algo salió mal. Probá de nuevo." };
  }
}

/** Los avisos de esa tarea (el pedido nuevo y el «está vencida») de quien la resolvió quedan leídos. Nunca lanza. */
async function markTaskNoticesRead(ctx: NonNullable<Awaited<ReturnType<typeof getPermissionAction>>>, taskId: string): Promise<void> {
  try {
    const { error } = await ctx.supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("workspace_id", ctx.workspace.id)
      .eq("entity_type", "task")
      .eq("entity_id", taskId)
      .is("read_at", null)
      .or(bellRecipientFilter(ctx.user.id));
    if (error) console.error("[asistencia] no pude marcar los avisos:", error.message);
  } catch {
    // Marcar leído es lo de menos: el pedido ya quedó resuelto.
  }
}
