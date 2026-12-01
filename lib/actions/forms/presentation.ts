"use server";

import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { getPermissionAction } from "@/lib/auth/guards";
import { createServiceClient } from "@/lib/supabase/server";
import { BRAND_ASSETS_BUCKET, brandLogoPublicUrl } from "@/lib/brand";
import { sniffMime } from "@/lib/content/media";
import { welcomeImagePath } from "@/lib/forms/presentation";
import { isAbandonMinutes } from "@/lib/forms/partial";
import { logAudit } from "@/lib/audit";

/**
 * La imagen de la pantalla de inicio y el tiempo de «sin terminar» de un formulario (00541). Con `forms.manage`.
 *
 * La imagen se valida por sus BYTES (PNG, JPG o WEBP; un SVG no), se achica a 1600 px de ancho y se guarda como
 * webp en el bucket público `brand-assets`, en una ruta NUEVA por imagen dentro de la carpeta del negocio. La ruta
 * se guarda con el borrador (`saveFormDraft` solo acepta una de ESTE formulario).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA_URL = /^data:image\/[a-z+.-]+;base64,([A-Za-z0-9+/=\s]+)$/i;
const MAX_INPUT_BYTES = 8 * 1024 * 1024;
const MAX_STORED_BYTES = 500 * 1024;
const NO_PERMISSION = "No tenés permiso para administrar formularios";

type Result<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

async function ownedForm(formId: string) {
  const ctx = await getPermissionAction("forms.manage");
  if (!ctx) return { error: NO_PERMISSION } as const;
  if (!UUID.test(formId)) return { error: "No encontré ese formulario" } as const;
  const service = await createServiceClient();
  const { data: form } = await service.from("forms").select("id, status, type").eq("id", formId).eq("workspace_id", ctx.workspace.id).maybeSingle();
  if (!form) return { error: "No encontré ese formulario" } as const;
  if (form.status === "archived") return { error: "Restauralo para poder editarlo" } as const;
  return { ctx, service, form } as const;
}

export async function uploadWelcomeImage(input: { formId: string; dataUrl: string }): Promise<Result<{ path: string; url: string | null }>> {
  const owned = await ownedForm(input.formId);
  if ("error" in owned) return { ok: false, error: owned.error ?? NO_PERMISSION };
  const { ctx, service } = owned;

  const match = typeof input.dataUrl === "string" ? DATA_URL.exec(input.dataUrl.trim()) : null;
  if (!match) return { ok: false, error: "La imagen tiene que ser PNG, JPG o WEBP" };
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(Buffer.from(match[1], "base64"));
  } catch {
    return { ok: false, error: "La imagen no se pudo leer" };
  }
  if (bytes.byteLength === 0) return { ok: false, error: "La imagen está vacía" };
  if (bytes.byteLength > MAX_INPUT_BYTES) return { ok: false, error: "La imagen pesa más de 8 MB: probá con una más liviana" };
  const mime = sniffMime(bytes);
  if (mime !== "image/png" && mime !== "image/jpeg" && mime !== "image/webp") return { ok: false, error: "La imagen tiene que ser PNG, JPG o WEBP" };

  let out: Buffer;
  try {
    const base = sharp(bytes, { failOn: "error" }).rotate().resize({ width: 1600, withoutEnlargement: true });
    out = await base.clone().webp({ quality: 80 }).toBuffer();
    if (out.byteLength > MAX_STORED_BYTES) out = await base.clone().webp({ quality: 60 }).toBuffer();
    if (out.byteLength > MAX_STORED_BYTES) out = await sharp(bytes).rotate().resize({ width: 1000, withoutEnlargement: true }).webp({ quality: 60 }).toBuffer();
  } catch {
    return { ok: false, error: "La imagen no se pudo leer" };
  }
  if (out.byteLength > MAX_STORED_BYTES) return { ok: false, error: "La imagen es demasiado pesada aun achicándola: probá con otra" };

  const path = welcomeImagePath(ctx.workspace.id, input.formId, randomUUID());
  const { error } = await service.storage.from(BRAND_ASSETS_BUCKET).upload(path, out, { contentType: "image/webp", upsert: false });
  if (error) {
    console.error("[forms] no pude subir la imagen de inicio:", error.message);
    return { ok: false, error: "No pude subir la imagen. Probá de nuevo." };
  }
  return { ok: true, path, url: brandLogoPublicUrl(path) };
}

/** «Considerar sin terminar después de…» (15 min a 24 h). */
export async function saveFormPartialSettings(input: { formId: string; abandonAfterMinutes: number }): Promise<Result> {
  const owned = await ownedForm(input.formId);
  if ("error" in owned) return { ok: false, error: owned.error ?? NO_PERMISSION };
  const { ctx, service } = owned;
  if (!isAbandonMinutes(input.abandonAfterMinutes)) return { ok: false, error: "Elegí uno de los tiempos de la lista" };

  const { error } = await service
    .from("forms")
    .update({ partial_settings: { abandonAfterMinutes: input.abandonAfterMinutes } })
    .eq("id", input.formId)
    .eq("workspace_id", ctx.workspace.id);
  if (error) return { ok: false, error: "No pude guardar. Probá de nuevo." };

  await logAudit({
    supabase: ctx.supabase,
    workspaceId: ctx.workspace.id,
    entityType: "form",
    entityId: input.formId,
    action: "form.updated",
    metadata: { abandon_after_minutes: input.abandonAfterMinutes },
    performedBy: ctx.user.id,
  });
  revalidatePath(`/dashboard/formularios/${input.formId}`);
  return { ok: true };
}
