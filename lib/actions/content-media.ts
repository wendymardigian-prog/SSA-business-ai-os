"use server";

import { randomUUID } from "node:crypto";
import { applyContentResync, planContentResync } from "@/lib/publishing/content-resync";
import { revalidatePath } from "next/cache";
import { getWorkspace } from "@/lib/workspace";
import { createServiceClient } from "@/lib/supabase/server";
import {
  mediaPath,
  pathBelongsToWorkspace,
  removalPlan,
  sniffMime,
  validateMedia,
  type MediaEntry,
} from "@/lib/content/media";
import { readStoredHead } from "@/lib/content/stored-head";
import { ensureMediaIds, removeFileFromNetworks } from "@/lib/content/media-library";
import { parseNewMediaEntry } from "@/lib/content/networks-schema";
import type { NetworkEntry } from "@/lib/content/redistribution";

/**
 * Subir y sacar media de una pieza (F18).
 *
 * La subida NO pasa por el servidor: un video de 1 GB no entra en una Server
 * Action, y con TUS va en partes. Lo que hace el servidor es decidir si ese
 * archivo se puede subir y devolver a donde.
 *
 * Por eso la validacion mira los PRIMEROS BYTES y no la extension: el cliente
 * manda la cabecera del archivo, el servidor la reconoce, y solo entonces
 * autoriza una ruta. Aunque alguien se saltee esto, la policy del bucket
 * limita a que la ruta empiece con su workspace y el bucket rechaza los MIME
 * que no estan permitidos.
 */

const CONTENT_PATH = "/dashboard/content";

export type MediaActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string };

export interface UploadTicket {
  /** Donde va el archivo dentro del bucket. */
  path: string;
  /** Tipo real, el que hay que declarar al subir. */
  mime: string;
  /** Si conviene subir por partes. */
  resumable: boolean;
  /** Firma para la subida simple. Null cuando va por TUS. */
  token: string | null;
}

/**
 * Autoriza una subida y dice a donde.
 *
 * `head` son los primeros bytes en base64: alcanza con 16.
 */
export async function requestMediaUpload(input: {
  postId: string;
  fileName: string;
  sizeBytes: number;
  headBase64: string;
  declaredMime?: string;
}): Promise<MediaActionResult<UploadTicket>> {
  const { workspace, supabase } = await getWorkspace();

  // Que la pieza exista y sea de este workspace. La RLS ya lo garantiza, pero
  // si no existe conviene decirlo antes de firmar una ruta hacia la nada.
  const { data: post } = await supabase
    .from("content_posts")
    .select("id")
    .eq("id", input.postId)
    .eq("workspace_id", workspace.id)
    .maybeSingle();

  if (!post) return { ok: false, error: "No encontré esa pieza" };

  const checked = validateMedia({
    fileName: input.fileName,
    sizeBytes: input.sizeBytes,
    head: new Uint8Array(Buffer.from(input.headBase64, "base64")),
    declaredMime: input.declaredMime,
  });

  if (!checked.ok) return checked;

  const path = mediaPath({
    workspaceId: workspace.id,
    postId: input.postId,
    ext: checked.ext,
    uniqueId: randomUUID(),
  });

  if (checked.resumable) {
    // TUS sube con el token de la sesion de quien esta en la pantalla: no
    // hace falta firmar nada, y la policy del bucket decide.
    return { ok: true, data: { path, mime: checked.mime, resumable: true, token: null } };
  }

  const { data, error } = await supabase.storage
    .from("content-media")
    .createSignedUploadUrl(path);

  if (error || !data) {
    console.error("[content] no pude firmar la subida:", error?.message);
    return { ok: false, error: "No pude preparar la subida" };
  }

  return { ok: true, data: { path, mime: checked.mime, resumable: false, token: data.token } };
}

/**
 * Anota en la biblioteca de la pieza un archivo que ya se subio (F92).
 *
 * El servidor arma la entrada (`parseNewMediaEntry`): le da su id, limpia el
 * nombre y solo acepta dimensiones y duracion razonables. Lo que manda el
 * navegador es una pista para mostrar la proporcion y avisar de un Reel muy
 * largo, no un dato en el que confiar.
 */
export async function attachMedia(input: {
  postId: string;
  path: string;
  mime: string;
  kind: MediaEntry["kind"];
  sizeBytes: number;
  name?: string | null;
  width?: number | null;
  height?: number | null;
  durationMs?: number | null;
  isCover?: boolean;
  altText?: string | null;
}): Promise<MediaActionResult<{ id: string }>> {
  const { workspace, supabase } = await getWorkspace();

  if (!pathBelongsToWorkspace(input.path, workspace.id)) {
    return { ok: false, error: "Esa ruta no es de este workspace" };
  }

  const parsed = parseNewMediaEntry(input);
  if (!parsed.ok) return parsed;

  // La subida fue directo al bucket: el servidor solo vio la cabecera que mandó el navegador al pedir el permiso. Acá
  // se mira lo que de verdad quedó guardado; si no es el tipo que se declara, se borra y no entra en la pieza.
  const storage = await createServiceClient();
  const head = await readStoredHead(storage, "content-media", input.path);
  if (!head) return { ok: false, error: "No pude revisar el archivo subido. Probá de nuevo." };
  if (sniffMime(head) !== input.mime) {
    await storage.storage.from("content-media").remove([input.path]).catch(() => null);
    return { ok: false, error: "El archivo subido no es del tipo que dice ser. Volvé a subirlo." };
  }

  const { data: post } = await supabase
    .from("content_posts")
    .select("id, media, caption, networks")
    .eq("id", input.postId)
    .eq("workspace_id", workspace.id)
    .maybeSingle();

  if (!post) return { ok: false, error: "No encontré esa pieza" };

  // Al escribir, tambien les queda el id a los archivos de antes.
  const library = ensureMediaIds((Array.isArray(post.media) ? post.media : []) as unknown as MediaEntry[]);
  const media = [...library, parsed.entry];

  // Una red agendada en Zernio que usa la biblioteca base cambia con este
  // archivo: se valida y despues se le reenvia (M10, lib/publishing/content-resync.ts).
  const service = await createServiceClient();
  const resync = await planContentResync(service, {
    postId: input.postId,
    before: post,
    after: { caption: post.caption, media, networks: post.networks },
  });
  if (!resync.ok) return { ok: false, error: resync.error };

  // Con `.select` se sabe si la RLS dejo escribir: sin filas, el reenvio (con el
  // cliente de servicio) no corre por un cambio que nunca quedo guardado.
  const { data: updated, error } = await supabase
    .from("content_posts")
    .update({ media: media as never })
    .eq("id", input.postId)
    .select("id");

  if (error) return { ok: false, error: "No pude guardar el archivo en la pieza" };
  if (!updated || updated.length === 0) return { ok: false, error: "No tenés permiso para editar esta pieza" };

  await applyContentResync(service, { workspaceId: workspace.id, targets: resync.targets });

  revalidatePath(CONTENT_PATH);
  return { ok: true, data: { id: parsed.entry.id! } };
}

/**
 * Saca un archivo de la biblioteca de la pieza (F92).
 *
 * Tres cosas pasan, en este orden de importancia:
 *  1. Si alguna red lo usaba, se le quita tambien (`removeFileFromNetworks`):
 *     ninguna red puede quedar apuntando a un archivo que ya no esta. Se
 *     devuelve cuales eran para poder avisarlo.
 *  2. Si la pieza no se publico, el archivo se borra del bucket; si ya salio,
 *     se marca y se conserva (`removalPlan`, F18).
 *  3. El borrado usa el service client porque la policy solo deja borrar a
 *     Owner/Admin y esta accion ya decidio que corresponde.
 */
export async function removeMedia(input: {
  postId: string;
  fileId: string;
}): Promise<MediaActionResult<{ removedFrom: string[] }>> {
  const { workspace, supabase } = await getWorkspace();

  const { data: post } = await supabase
    .from("content_posts")
    .select("id, media, networks, status, caption")
    .eq("id", input.postId)
    .eq("workspace_id", workspace.id)
    .maybeSingle();

  if (!post) return { ok: false, error: "No encontré esa pieza" };

  const library = ensureMediaIds((Array.isArray(post.media) ? post.media : []) as unknown as MediaEntry[]);
  const target = library.find((m) => m.id === input.fileId && !m.deleted_at);
  if (!target) return { ok: false, error: "Ese archivo ya no esta en la pieza" };

  const published = ["published", "partially_published", "publishing"].includes(post.status);
  const plan = removalPlan({
    media: library,
    storagePath: target.storage_path,
    postPublished: published,
  });

  const networks = (Array.isArray(post.networks) ? post.networks : []) as unknown as NetworkEntry[];
  const stripped = removeFileFromNetworks(networks, input.fileId);

  const service = await createServiceClient();
  const resync = await planContentResync(service, {
    postId: input.postId,
    before: post,
    after: {
      caption: post.caption,
      media: plan.media,
      networks: stripped.affected.length > 0 ? stripped.networks : post.networks,
    },
  });
  if (!resync.ok) return { ok: false, error: resync.error };

  // Con `.select` se sabe si la RLS dejo escribir: el archivo se borra con el
  // cliente de servicio, asi que un UPDATE que no toco ninguna fila (sin
  // permiso) no puede terminar borrandolo igual.
  const { data: updated, error } = await supabase
    .from("content_posts")
    .update({
      media: plan.media as never,
      ...(stripped.affected.length > 0 ? { networks: stripped.networks as never } : {}),
    })
    .eq("id", input.postId)
    .select("id");

  if (error) return { ok: false, error: "No pude actualizar la pieza" };
  if (!updated || updated.length === 0) return { ok: false, error: "No tenés permiso para editar esta pieza" };

  await applyContentResync(service, { workspaceId: workspace.id, targets: resync.targets });

  // La ruta sale de la pieza, que la escribio una persona: se borra solo si es de este workspace.
  if (plan.deleteFromBucket && !pathBelongsToWorkspace(target.storage_path, workspace.id)) {
    console.error("[content] no borro un archivo con una ruta de otro workspace");
  } else if (plan.deleteFromBucket) {
    const { error: storageError } = await service.storage
      .from("content-media")
      .remove([target.storage_path]);
    // Que quede un archivo huerfano es menos grave que dejar la pieza
    // apuntando a algo que ya no existe: el cron de limpieza lo barre.
    if (storageError) {
      console.error("[content] no pude borrar el archivo:", storageError.message);
    }
  }

  revalidatePath(CONTENT_PATH);
  return { ok: true, data: { removedFrom: stripped.affected } };
}

/** Cuanto dura el link de la vista previa: lo que dura la edicion de una portada, sin ser una credencial larga. */
const PREVIEW_SIGNED_SECONDS = 60 * 60;

/**
 * Un link para ver un archivo de la pieza en el editor (la portada del Reel: elegir un momento del video).
 *
 * La pieza se lee con la SESION: si la RLS no la deja ver, no hay link. El archivo sale de la biblioteca de la pieza,
 * nunca de una ruta que mande el navegador, y se firma con el cliente del usuario (la policy `content_media_select`
 * deja leer a los miembros del workspace dueño de la carpeta).
 */
export async function signPieceMediaPreview(input: {
  postId: string;
  fileId: string;
}): Promise<MediaActionResult<{ url: string }>> {
  const { workspace, supabase } = await getWorkspace();

  const { data: post } = await supabase
    .from("content_posts")
    .select("id, media")
    .eq("id", input.postId)
    .eq("workspace_id", workspace.id)
    .maybeSingle();

  if (!post) return { ok: false, error: "No encontré esa pieza" };

  const library = ensureMediaIds((Array.isArray(post.media) ? post.media : []) as unknown as MediaEntry[]);
  const target = library.find((m) => m.id === input.fileId && !m.deleted_at);
  if (!target) return { ok: false, error: "Ese archivo ya no esta en la pieza" };
  if (!pathBelongsToWorkspace(target.storage_path, workspace.id)) {
    return { ok: false, error: "No pude abrir ese archivo" };
  }

  const { data, error } = await supabase.storage
    .from("content-media")
    .createSignedUrl(target.storage_path, PREVIEW_SIGNED_SECONDS);
  if (error || !data?.signedUrl) return { ok: false, error: "No pude abrir el video para la vista previa" };

  return { ok: true, data: { url: data.signedUrl } };
}
