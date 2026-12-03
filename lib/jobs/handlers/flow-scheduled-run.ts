/**
 * `flow_scheduled_run`: corre una vez de una automatización «En una fecha y hora» y agenda la siguiente.
 *
 *   1. Descarta lo viejo: la automatización ya no está publicada, se volvió a publicar (otra versión) o esa vez ya no es
 *      de la config. Ahí no corre ni agenda nada: lo nuevo ya tiene su trabajo (o no tiene que tener ninguno).
 *   2. Reclama el disparo en `trigger_fires` (`schedule:<vez>`): una misma vez corre UNA sola vez aunque el trabajo se
 *      repita.
 *   3. Agenda la siguiente ANTES de correr el flujo: si el flujo se cuelga o revienta, la repetición no se corta.
 *   4. Corre el flujo SIN contacto ni persona (`source: system`), con `{{schedule.*}}` en las variables. Si llegó más de
 *      dos horas tarde (la app estuvo caída), esa vez se saltea.
 *
 * No lanza por lo que hace el flujo (sus pasos anotan sus propios errores). Lanza solo si no pudo agendar la siguiente:
 * la cola reintenta, el reclamo ya tomado impide repetir el flujo, y el reintento vuelve a agendar.
 *
 * «Agenda del día de cada persona» (`daily_agenda`) usa el mismo trabajo, con dos diferencias:
 *   - corre el flujo UNA VEZ POR PERSONA con reuniones ese día (`source: member`, `memberUserId`), con `{{member.*}}` y
 *     `{{agenda.*}}`; cada persona tiene su reclamo (`agenda:<vez>:<persona>`) y una que falla no frena a las otras;
 *   - el reclamo de la vez no corta un reintento: si leer las reuniones falló, el reintento de la cola termina lo que
 *     faltó y los reclamos por persona impiden repetir a quien ya le corrió.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { registerJobHandler, type JobContext } from "@/lib/jobs/registry";
import { executeFlow } from "@/lib/flow-engine/engine";
import "@/lib/flow-engine/registry";
import type { FlowExecutionContext } from "@/lib/flow-engine/types";
import {
  isOccurrenceOf,
  isTooLate,
  parseScheduledRunPayload,
  scheduledFireKey,
  scheduleVariables,
  SCHEDULED_RUN_JOB,
  SCHEDULED_TRIGGER_TYPES,
} from "@/lib/scheduled-flows/schedule";
import { businessTimeZone, scheduleNextRun } from "@/lib/scheduled-flows/jobs";
import {
  agendaDayRange,
  dailyAgendaFireKey,
  dailyAgendaSchedule,
  parseDailyAgendaConfig,
  DAILY_AGENDA_TRIGGER_TYPE,
} from "@/lib/scheduled-flows/daily-agenda";
import { loadDailyAgendas } from "@/lib/scheduled-flows/daily-agenda-load";

type Db = SupabaseClient<Database>;

export type ScheduledRunOutcome =
  | "invalid_payload"
  | "flow_gone"
  | "not_published"
  | "stale_version"
  | "no_trigger"
  | "stale_schedule"
  | "already_ran"
  | "too_late"
  | "nobody"
  | "ran"
  | "failed";

export async function handleFlowScheduledRun(
  { supabase, job }: JobContext,
  deps: { execute?: typeof executeFlow; now?: () => Date; loadAgendas?: typeof loadDailyAgendas } = {},
): Promise<ScheduledRunOutcome> {
  const db = supabase as Db;
  const execute = deps.execute ?? executeFlow;
  const loadAgendas = deps.loadAgendas ?? loadDailyAgendas;
  const now = deps.now ?? (() => new Date());

  const payload = parseScheduledRunPayload(job.payload);
  if (!payload) {
    console.error(`[programadas] el trabajo ${job.id} no trae lo mínimo; no hago nada`);
    return "invalid_payload";
  }
  const occurrence = new Date(payload.occurrence);

  const { data: flowRow, error: flowError } = await db
    .from("flows")
    .select("id, workspace_id, status, version")
    .eq("id", payload.flowId)
    .eq("workspace_id", payload.workspaceId)
    .maybeSingle();
  if (flowError) throw new Error(`no pude leer la automatización: ${flowError.message}`);
  const flow = flowRow as { id: string; workspace_id: string; status: string; version: number } | null;
  if (!flow) return "flow_gone";
  if (flow.status !== "published") return "not_published";
  if (flow.version !== payload.version) return "stale_version";

  const { data: triggerRow, error: triggerError } = await db
    .from("triggers")
    .select("id, type, config")
    .eq("flow_id", flow.id)
    .in("type", [...SCHEDULED_TRIGGER_TYPES] as never)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();
  if (triggerError) throw new Error(`no pude leer el disparador: ${triggerError.message}`);
  const trigger = triggerRow as { id: string; type: string; config: unknown } | null;
  if (!trigger) {
    console.error(`[programadas] la automatización ${flow.id} está publicada sin su disparador programado; no corre`);
    return "no_trigger";
  }

  const isAgenda = trigger.type === DAILY_AGENDA_TRIGGER_TYPE;
  // El horario de la agenda es siempre diario o semanal (nunca «una vez» ni «cada mes»).
  const scheduleConfig = isAgenda ? dailyAgendaSchedule(trigger.config) : trigger.config;
  const timeZone = await businessTimeZone(db, flow.workspace_id);
  if (!isOccurrenceOf(scheduleConfig, occurrence, timeZone)) return "stale_schedule";

  // El reclamo: el índice único de trigger_fires decide. 23505 = esa vez ya corrió (un reintento del trabajo).
  const { error: claimError } = await db.from("trigger_fires").insert({
    trigger_id: trigger.id,
    workspace_id: flow.workspace_id,
    dedupe_key: scheduledFireKey(occurrence),
    contact_id: null,
  } as never);
  const alreadyRan = claimError?.code === "23505";
  if (claimError && !alreadyRan) throw new Error(`no pude reclamar el disparo: ${claimError.message}`);

  // La siguiente, antes de correr: desde ahora (si la app estuvo caída no se recuperan las veces perdidas).
  let scheduleError: string | null = null;
  try {
    const after = new Date(Math.max(occurrence.getTime(), now().getTime()));
    await scheduleNextRun(db, { workspaceId: flow.workspace_id, flowId: flow.id, version: flow.version, config: scheduleConfig, timeZone, after });
  } catch (err) {
    scheduleError = err instanceof Error ? err.message : String(err);
  }

  let outcome: ScheduledRunOutcome;
  if (isAgenda) {
    if (isTooLate(occurrence, now())) {
      console.warn(`[programadas] la agenda del día ${occurrence.toISOString()} de la automatización ${flow.id} llegó más de dos horas tarde; se saltea`);
      outcome = "too_late";
    } else {
      // Un fallo leyendo las reuniones lanza (después de dejar agendada la siguiente): la cola reintenta.
      outcome = await runDailyAgenda(db, execute, loadAgendas, {
        flowId: flow.id,
        workspaceId: flow.workspace_id,
        triggerId: trigger.id,
        config: trigger.config,
        occurrence,
        timeZone,
        scheduleError,
      });
    }
  } else if (alreadyRan) {
    outcome = "already_ran";
  } else if (isTooLate(occurrence, now())) {
    console.warn(`[programadas] la vez ${occurrence.toISOString()} de la automatización ${flow.id} llegó más de dos horas tarde; se saltea`);
    outcome = "too_late";
  } else {
    outcome = await runFlow(db, execute, { flowId: flow.id, workspaceId: flow.workspace_id, triggerId: trigger.id, occurrence, timeZone });
  }

  if (scheduleError) throw new Error(`corrí la vez pero no pude agendar la siguiente: ${scheduleError}`);
  return outcome;
}

async function runFlow(
  db: Db,
  execute: typeof executeFlow,
  args: { flowId: string; workspaceId: string; triggerId: string; occurrence: Date; timeZone: string },
): Promise<ScheduledRunOutcome> {
  const sourceId = scheduledFireKey(args.occurrence);
  const context: FlowExecutionContext = {
    triggerId: args.triggerId,
    flowId: args.flowId,
    channelId: "",
    contactId: null,
    source: { type: "system", id: sourceId },
    conversationId: "",
    workspaceId: args.workspaceId,
    incomingMessage: {},
    variables: scheduleVariables(args.occurrence, args.timeZone),
  };
  try {
    await execute(db, context);
    return "ran";
  } catch (err) {
    console.error(`[programadas] la automatización ${args.flowId} falló:`, err instanceof Error ? err.message : String(err));
    // Un paso reventó (un fallo de base): la sesión no puede quedar «activa» para siempre.
    try {
      await db
        .from("flow_sessions")
        .update({ status: "cancelled" })
        .eq("flow_id", args.flowId)
        .eq("source_type" as never, "system")
        .eq("source_id" as never, sourceId)
        .eq("status", "active");
    } catch (cancelErr) {
      console.error("[programadas] no pude cerrar la sesión fallada:", cancelErr instanceof Error ? cancelErr.message : String(cancelErr));
    }
    return "failed";
  }
}

/**
 * La agenda del día: una corrida del flujo por cada persona con reuniones. Cada persona se reclama aparte; si a una ya le
 * corrió (un reintento), se saltea. Devuelve `nobody` si nadie tiene reuniones, `ran` si a alguien le corrió (o ya le
 * había corrido) y `failed` si todas las que tocaban fallaron.
 */
async function runDailyAgenda(
  db: Db,
  execute: typeof executeFlow,
  loadAgendas: typeof loadDailyAgendas,
  args: { flowId: string; workspaceId: string; triggerId: string; config: unknown; occurrence: Date; timeZone: string; scheduleError: string | null },
): Promise<ScheduledRunOutcome> {
  const config = parseDailyAgendaConfig(args.config);
  const day = agendaDayRange(args.occurrence, config.day, args.timeZone);
  let agendas: Awaited<ReturnType<typeof loadDailyAgendas>>;
  try {
    agendas = await loadAgendas(db, { workspaceId: args.workspaceId, config, day, businessTimeZone: args.timeZone });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(args.scheduleError ? `${message} (y no pude agendar la siguiente: ${args.scheduleError})` : message);
  }
  if (agendas.length === 0) return "nobody";

  let ran = 0;
  let failed = 0;
  for (const agenda of agendas) {
    const sourceId = dailyAgendaFireKey(args.occurrence, agenda.member.userId);
    const { error: claimError } = await db.from("trigger_fires").insert({
      trigger_id: args.triggerId,
      workspace_id: args.workspaceId,
      dedupe_key: sourceId,
      contact_id: null,
    } as never);
    if (claimError?.code === "23505") {
      ran++; // ya le corrió en un intento anterior
      continue;
    }
    if (claimError) {
      console.error(`[programadas] no pude reclamar la agenda de una persona en la automatización ${args.flowId}:`, claimError.message);
      failed++;
      continue;
    }
    const context: FlowExecutionContext = {
      triggerId: args.triggerId,
      flowId: args.flowId,
      channelId: "",
      contactId: null,
      memberUserId: agenda.member.userId,
      source: { type: "member", id: sourceId },
      conversationId: "",
      workspaceId: args.workspaceId,
      incomingMessage: {},
      variables: { ...scheduleVariables(args.occurrence, args.timeZone), ...agenda.variables },
    };
    try {
      await execute(db, context);
      ran++;
    } catch (err) {
      failed++;
      console.error(`[programadas] la agenda del día de la automatización ${args.flowId} falló para una persona:`, err instanceof Error ? err.message : String(err));
      try {
        await db
          .from("flow_sessions")
          .update({ status: "cancelled" })
          .eq("flow_id", args.flowId)
          .eq("source_type" as never, "member")
          .eq("source_id" as never, sourceId)
          .eq("status", "active");
      } catch (cancelErr) {
        console.error("[programadas] no pude cerrar la sesión fallada:", cancelErr instanceof Error ? cancelErr.message : String(cancelErr));
      }
    }
  }
  return ran > 0 ? "ran" : failed > 0 ? "failed" : "nobody";
}

export function registerFlowScheduledRunHandler(): void {
  registerJobHandler(SCHEDULED_RUN_JOB, async (ctx) => {
    await handleFlowScheduledRun(ctx);
  });
}
