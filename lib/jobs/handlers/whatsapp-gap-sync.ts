/**
 * El trabajo que trae lo que falto mientras un numero de WhatsApp estaba desconectado.
 * Toda la logica esta en `lib/whatsapp-history/gap-sync.ts`: este handler solo valida el payload.
 */

import { registerJobHandler, type JobContext } from "@/lib/jobs/registry";
import {
  runWhatsappGapSync,
  WHATSAPP_GAP_SYNC_JOB,
  type WhatsappGapSyncPayload,
} from "@/lib/whatsapp-history/gap-sync";

async function handleWhatsappGapSync({ supabase, job }: JobContext): Promise<void> {
  const payload = (job.payload ?? {}) as Partial<WhatsappGapSyncPayload>;
  if (!payload.workspaceId || !payload.channelId || !payload.since || typeof payload.pass !== "number") {
    throw new Error(`job ${job.id} de recuperacion de WhatsApp con el payload incompleto`);
  }
  const outcome = await runWhatsappGapSync(supabase, payload as WhatsappGapSyncPayload);
  if (outcome.kind !== "done") {
    console.log(`[whatsapp-gap] canal ${payload.channelId}, pasada ${payload.pass}: ${outcome.kind}`);
  }
}

export function registerWhatsappGapSyncHandler(): void {
  registerJobHandler(WHATSAPP_GAP_SYNC_JOB, handleWhatsappGapSync);
}
