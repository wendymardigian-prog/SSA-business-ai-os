/**
 * El job `form_partial_abandon` (00541): el chequeo de «Formulario sin terminar» de una visita. Lo agenda cada
 * guardado parcial (`scheduleAbandonCheck`); la lógica vive en `lib/forms/partial-abandon.ts`.
 *
 * Un error de la base lanza (la cola reintenta): no hay proveedores externos.
 */
import { registerJobHandler, type JobContext } from "@/lib/jobs/registry";
import { FORM_PARTIAL_ABANDON_JOB, runAbandonCheck } from "@/lib/forms/partial-abandon";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function handleFormPartialAbandon(ctx: JobContext): Promise<void> {
  const partialId = (ctx.job.payload as { partial_id?: unknown } | null)?.partial_id;
  if (typeof partialId !== "string" || !UUID.test(partialId)) return;
  await runAbandonCheck(ctx.supabase, partialId);
}

export function registerFormPartialAbandonHandler(): void {
  registerJobHandler(FORM_PARTIAL_ABANDON_JOB, handleFormPartialAbandon);
}
