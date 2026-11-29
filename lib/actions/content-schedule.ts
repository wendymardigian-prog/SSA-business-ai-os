"use server";

import { revalidatePath } from "next/cache";
import { getPermissionContext } from "@/lib/auth/guards";
import { createServiceClient } from "@/lib/supabase/server";
import { registerPublishing } from "@/lib/publishing/bootstrap";
import { credentialsForPublisher } from "@/lib/publishing/credentials";
import {
  runScheduleNetworks,
  runUnscheduleNetwork,
  type ScheduleActionResult,
  type ScheduleOutcome,
} from "@/lib/publishing/schedule-core";
import {
  runMarkPiecePublished,
  runMarkPublished,
  runSetPublishMode,
  runUnmarkPublished,
} from "@/lib/publishing/publish-mode-core";

/**
 * Programar y desprogramar cada red, desde la pantalla (F25).
 *
 * Aca solo esta lo que depende de que haya alguien mirando: la sesion, el
 * permiso y el refresco de la pagina. El trabajo vive en
 * `lib/publishing/schedule-core.ts`, que se puede correr sin pantalla —y por
 * eso `scripts/verify-publishing.mjs` puede comprobar de punta a punta,
 * contra la base real, que un post programado se publica.
 */

const CONTENT_PATH = "/dashboard/content";

// Los tipos NO se re-exportan desde acá: en un archivo "use server" todo lo
// exportado tiene que ser una función asincrónica, y un `export type` que el
// empaquetador no borra se vuelve una referencia a algo que no existe en
// tiempo de ejecución. Quien los necesite los importa de schedule-core.

/** El contexto de quien esta llamando, con el permiso ya resuelto. */
async function scheduleContext() {
  // Programar es `content.publish`, no "ser admin" (A20): un rol
  // personalizado con ese permiso tiene que poder, y un admin al que se lo
  // sacaron, no.
  const { workspace, user, supabase, can } = await getPermissionContext();
  const service = await createServiceClient();
  // Desprogramar puede tener que avisarle al proveedor, y para eso el
  // publicador tiene que estar registrado.
  registerPublishing();

  return {
    workspaceId: workspace.id,
    userId: user.id,
    supabase,
    service,
    canPublish: can("content.publish"),
    // La del NEGOCIO a proposito, no la de quien mira: lo unico que la usa es el
    // tope diario por red, que es una regla y no puede cambiar segun quien programa.
    timeZone: workspace.timezone ?? undefined,
    credentialsFor: ({ publisherId }: { publisherId: string }) =>
      credentialsForPublisher(service, { publisherId, workspaceId: workspace.id }),
  };
}

export async function scheduleNetworks(input: {
  postId: string;
  platform?: string;
  /** Publicar ya, en vez de esperar la fecha. */
  now?: boolean;
}): Promise<ScheduleActionResult<ScheduleOutcome>> {
  const result = await runScheduleNetworks(await scheduleContext(), input);
  revalidatePath(CONTENT_PATH);
  return result;
}

/** Saca una red de la cola. La fecha tentativa se conserva. */
export async function unscheduleNetwork(input: {
  postId: string;
  platform: string;
}): Promise<ScheduleActionResult<{ postStatus: string }>> {
  const result = await runUnscheduleNetwork(await scheduleContext(), input);
  revalidatePath(CONTENT_PATH);
  return result;
}

/**
 * "La subo yo" / "El sistema la publica" para una red (Contenido v4, C2).
 *
 * El servidor rechaza "el sistema la publica" sin cuenta conectada, sin
 * aprobacion o sin fecha valida, aunque la llamada se saltee el editor.
 */
export async function setNetworkPublishMode(input: {
  postId: string;
  platform: string;
  auto: boolean;
  /** «Publicar ahora en {red}»: sale ya, aunque tuviera fecha. */
  now?: boolean;
}): Promise<ScheduleActionResult<{ postStatus: string }>> {
  const result = await runSetPublishMode(await scheduleContext(), input);
  revalidatePath(CONTENT_PATH);
  return result;
}

/** Lo que se subio a mano, como publicacion real (Contenido v4, C3). */
export async function markNetworkPublished(input: {
  postId: string;
  platform: string;
  publishedAt?: string | null;
  url?: string | null;
}): Promise<ScheduleActionResult<{ postStatus: string }>> {
  const result = await runMarkPublished(await scheduleContext(), input);
  revalidatePath(CONTENT_PATH);
  return result;
}

/**
 * "Publicado…" desde el estado de la pieza: varias redes de una vez, con una
 * fecha y un link por red. Mismo nucleo que el boton de cada red.
 */
export async function markPiecePublished(input: {
  postId: string;
  items: Array<{ platform: string; url?: string | null }>;
  publishedAt?: string | null;
}): Promise<
  ScheduleActionResult<{ postStatus: string; marked: string[]; failed: Array<{ platform: string; error: string }> }>
> {
  const result = await runMarkPiecePublished(await scheduleContext(), input);
  revalidatePath(CONTENT_PATH);
  return result;
}

/** Deshace un publicado a mano, mientras la red no haya traido metricas (C3). */
export async function unmarkNetworkPublished(input: {
  postId: string;
  platform: string;
}): Promise<ScheduleActionResult<{ postStatus: string }>> {
  const result = await runUnmarkPublished(await scheduleContext(), input);
  revalidatePath(CONTENT_PATH);
  return result;
}
