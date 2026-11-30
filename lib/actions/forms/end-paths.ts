"use server";

import { getPermissionAction } from "@/lib/auth/guards";
import { createServiceClient } from "@/lib/supabase/server";
import { publicBaseUrl, type WorkspaceDomainSource } from "@/lib/public-url";
import { listEventTypes } from "@/lib/scheduling/data/event-types";
import { buildEventDestinations } from "@/lib/attribution/piece-link-destinations";
import { resolveViewerTimezone } from "@/lib/user-timezone";
import { formatInZone } from "@/lib/forms/responses-query";
import type { EndEventOption, EndTestResponse, EndTestSubmission } from "@/lib/forms/end-editor-types";

/**
 * Lo que el editor de «Después de enviar» pide al servidor. SOLO LECTURA.
 *
 *  - Los eventos que se pueden elegir como destino: activos y ocultos, con su dueño activo (los mismos que ofrece
 *    «Armar un link», `buildEventDestinations`). Pide `forms.manage` (quien arma el formulario elige a dónde lleva): se
 *    leen con el cliente de servicio filtrando por el negocio de la sesión, porque quien edita formularios puede no
 *    tener la Agenda en su rol y aun así tiene que poder elegir el evento.
 *  - Las respuestas para «Probar caminos»: con el cliente de QUIEN PIDE (la RLS decide cuáles ve) y `forms.view`. La
 *    cuenta de qué camino toma la hace el navegador con `resolveEnd`, sobre lo que está en pantalla (con cambios sin
 *    guardar).
 *
 * En un archivo `"use server"` todo lo exportado es una función asincrónica (los tipos van en `end-editor-types.ts`).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYSTEM_KEYS = new Set(["name", "email", "phone"]);

export async function loadEndEventOptions(): Promise<{ ok: true; events: EndEventOption[] } | { ok: false; error: string }> {
  const ctx = await getPermissionAction("forms.manage");
  if (!ctx) return { ok: false, error: "No tienes permiso para editar formularios." };
  try {
    const service = await createServiceClient();
    const workspaceId = ctx.workspace.id;
    const [events, profiles] = await Promise.all([
      listEventTypes(service, workspaceId),
      service.from("scheduling_profiles").select("user_id, username, display_name, is_active").eq("workspace_id", workspaceId),
    ]);
    if (profiles.error) throw new Error(profiles.error.code ?? "perfiles");
    const base = publicBaseUrl(ctx.workspace as WorkspaceDomainSource);
    const destinations = buildEventDestinations({ events, profiles: profiles.data ?? [], base });
    const byId = new Map(events.map((e) => [e.id, e]));
    return {
      ok: true,
      events: destinations.map((d) => {
        const event = byId.get(d.id)!;
        const fields = (Array.isArray(event.booking_fields) ? event.booking_fields : []) as unknown as Array<{ identifier?: string; visibility?: string } | null>;
        return {
          id: d.id,
          label: d.label,
          name: event.title,
          url: d.url,
          hidden: event.status === "hidden",
          questionKeys: fields
            .filter((f): f is { identifier: string; visibility?: string } => !!f && typeof f.identifier === "string" && !SYSTEM_KEYS.has(f.identifier) && f.visibility !== "hidden")
            .map((f) => f.identifier),
        };
      }),
    };
  } catch (err) {
    console.error("[forms] no pude cargar los eventos para «Después de enviar»:", err instanceof Error ? err.message : "error");
    return { ok: false, error: "No pude cargar los eventos de la agenda. Prueba de nuevo." };
  }
}

/** Las últimas 20 respuestas del formulario que esta persona puede ver, para «Probar caminos». */
export async function listEndTestResponses(input: { formId: string }): Promise<{ ok: true; responses: EndTestResponse[] } | { ok: false; error: string }> {
  const ctx = await getPermissionAction("forms.view");
  if (!ctx) return { ok: false, error: "No tienes permiso para ver las respuestas." };
  if (!UUID.test(input.formId)) return { ok: false, error: "No encontré ese formulario." };
  const { supabase, workspace } = ctx;
  const { data, error } = await supabase
    .from("form_submissions")
    .select("id, number, created_at, contact_id")
    .eq("form_id", input.formId)
    .eq("workspace_id", workspace.id)
    .neq("status", "spam")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) return { ok: false, error: "No pude cargar las respuestas. Prueba de nuevo." };
  const contactIds = [...new Set((data ?? []).map((s) => s.contact_id).filter((id): id is string => !!id))];
  const { data: contacts } = contactIds.length ? await supabase.from("contacts").select("id, display_name").in("id", contactIds) : { data: [] };
  const names = new Map((contacts ?? []).map((c) => [c.id, c.display_name]));
  const timeZone = await resolveViewerTimezone(workspace.timezone);
  return {
    ok: true,
    responses: (data ?? []).map((s) => {
      const name = s.contact_id ? names.get(s.contact_id) : null;
      const number = (s as { number?: number | null }).number;
      return { id: s.id, label: [number ? `n.º ${number}` : null, name || "Sin contacto", formatInZone(s.created_at, timeZone)].filter(Boolean).join(" · ") };
    }),
  };
}

/** Lo que hace falta de una respuesta recibida para saber qué camino toma. */
export async function loadEndTestSubmission(input: { formId: string; submissionId: string }): Promise<{ ok: true; submission: EndTestSubmission } | { ok: false; error: string }> {
  const ctx = await getPermissionAction("forms.view");
  if (!ctx) return { ok: false, error: "No tienes permiso para ver las respuestas." };
  if (!UUID.test(input.formId) || !UUID.test(input.submissionId)) return { ok: false, error: "No encontré esa respuesta." };
  const { supabase, workspace } = ctx;
  const { data } = await supabase
    .from("form_submissions")
    .select("answers, attribution, score, number, contact_id, contact_created")
    .eq("id", input.submissionId)
    .eq("form_id", input.formId)
    .eq("workspace_id", workspace.id)
    .maybeSingle();
  if (!data) return { ok: false, error: "No encontré esa respuesta." };
  let contact: EndTestSubmission["contact"] = null;
  if (data.contact_id) {
    const { data: c } = await supabase.from("contacts").select("display_name, email, phone").eq("id", data.contact_id).maybeSingle();
    if (c) contact = { name: c.display_name ?? null, email: c.email ?? null, phone: c.phone ?? null };
  }
  return {
    ok: true,
    submission: {
      answers: (data.answers ?? {}) as EndTestSubmission["answers"],
      attribution: (data.attribution ?? {}) as Record<string, unknown>,
      score: data.score ?? null,
      number: (data as { number?: number | null }).number ?? null,
      contactIsNew: data.contact_id ? data.contact_created : null,
      contact,
    },
  };
}
