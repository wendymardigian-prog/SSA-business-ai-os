import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { clientIp } from "@/lib/scheduling/antispam";
import { savePartial } from "@/lib/forms/partial-save";
import { PARTIAL_MAX_BYTES } from "@/lib/forms/partial";
import { createPartialPorts, loadPublishedForm } from "@/lib/forms/server-ports";
import { appUrl } from "@/lib/app-url";
import { corsHeaders, decideOrigin, selfOrigins, withCors } from "@/lib/http/cors";
import { declaresMoreThan, readBytesCapped } from "@/lib/http/read-capped";
import { originsForWorkspace } from "@/lib/http/workspace-origins";
import { workspaceOfPublishedForm } from "@/lib/forms/site-origins";
import type { WebsiteSettings } from "@/lib/settings/website";

export const dynamic = "force-dynamic";

const METHODS = ["POST"];
const NO_ORIGINS: WebsiteSettings = { allowedOrigins: [] };

function reply(status: number, headers: Record<string, string>) {
  return new NextResponse(null, { status, headers: withCors(headers) });
}

/** OPTIONS: el «¿puedo?» del navegador desde la web de un cliente (mismo criterio que el envío). */
export async function OPTIONS(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const origin = request.headers.get("origin");
  let settings = NO_ORIGINS;
  try {
    const service = await createServiceClient();
    const workspaceId = await workspaceOfPublishedForm(service, slug);
    if (workspaceId) settings = await originsForWorkspace(service, workspaceId);
  } catch {
    settings = NO_ORIGINS;
  }
  const decision = decideOrigin(origin, selfOrigins(appUrl(), request.headers), settings);
  return new NextResponse(null, { status: 204, headers: withCors(corsHeaders(decision, origin, METHODS)) });
}

/**
 * POST /api/public/forms/[slug]/partial (00541): lo que alguien va completando, antes de enviar.
 *
 * Mismo orden que el envío: un cuerpo que declara más de 64 KB → 413 sin leer; el formulario y los orígenes de su
 * workspace (un `Origin` ajeno → 403, sin guardar); el tope leyendo; `savePartial` (topes, honeypot, validación).
 * Nunca devuelve datos: 204 si se guardó (o no había nada que guardar). Nunca loguea las respuestas ni la URL.
 */
export async function POST(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const origin = request.headers.get("origin");
  if (declaresMoreThan(request.headers, PARTIAL_MAX_BYTES)) return reply(413, {});

  try {
    const service = await createServiceClient();
    const form = await loadPublishedForm(service, slug);
    const settings = form ? await originsForWorkspace(service, form.workspaceId) : NO_ORIGINS;
    const decision = decideOrigin(origin, selfOrigins(appUrl(), request.headers), settings);
    const cors = corsHeaders(decision, origin, METHODS);
    if (decision === "denied") return reply(403, {});
    if (!form) return reply(404, cors);

    const read = await readBytesCapped(request, PARTIAL_MAX_BYTES);
    if (!read.ok) return reply(413, cors);
    let payload: unknown;
    try {
      payload = JSON.parse(new TextDecoder().decode(read.bytes));
    } catch {
      return reply(400, cors);
    }

    const outcome = await savePartial(
      { ...createPartialPorts(service), loadForm: async () => form },
      { slug, ip: clientIp(request.headers), userAgent: request.headers.get("user-agent"), cookieHeader: request.headers.get("cookie"), payload },
    );
    return reply(outcome.status, cors);
  } catch {
    console.error(`[forms] partial result=error`);
    return reply(500, {});
  }
}
