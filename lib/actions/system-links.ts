"use server";

import { getAnyPermissionAction } from "@/lib/auth/guards";
import { loadLinkDestinations } from "@/lib/attribution/load-link-destinations";
import type { SystemLinkTargets } from "@/lib/editor/system-links";

/**
 * Lo que ofrece «Elegir del sistema» al armar un enlace en un mensaje (`lib/editor/system-links.ts`): los formularios
 * publicados (su link personal) y las agendas (su link para reservar). Se pide al abrir el selector.
 *
 * Lo abre quien arma mensajes: automatizaciones (`flows.edit`), formularios y contratos (`forms.manage`) o agendas
 * (`scheduling.use`). Cada grupo pide además su clave (`loadLinkDestinations`): sin ella viene vacío, no un error. Lee con
 * la sesión de la persona (la RLS decide) y el negocio sale de la sesión.
 *
 * En un archivo `"use server"` todo lo exportado es una función asincrónica.
 */
export async function loadSystemLinkTargets(): Promise<{ ok: true; targets: SystemLinkTargets } | { ok: false; error: string }> {
  const ctx = await getAnyPermissionAction(["flows.edit", "forms.manage", "scheduling.use"]);
  if (!ctx) return { ok: false, error: "No tenés permiso para armar mensajes." };
  try {
    const destinations = await loadLinkDestinations(ctx);
    const forms = destinations.forms
      .map((f) => ({ name: f.label, slug: decodeURIComponent(f.url.split("/f/")[1]?.split(/[?#]/)[0] ?? ""), ...(f.formType ? { type: f.formType } : {}) }))
      .filter((f) => f.slug.length > 0);
    const events = destinations.events.map((e) => ({ label: e.label, url: e.url }));
    return { ok: true, targets: { forms, events } };
  } catch (error) {
    console.error("[mensajes] no pude cargar los formularios y agendas:", error instanceof Error ? error.message : "error desconocido");
    return { ok: false, error: "No pude cargar tus formularios y agendas. Podés pegar el link a mano." };
  }
}
