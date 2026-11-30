import { NextRequest, NextResponse } from "next/server";
import { after } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { createBooking } from "@/lib/scheduling/booking/create";
import { clientIp, originFrom, pickUtm, safeReferrer } from "@/lib/scheduling/antispam";
import { isValidTimeZone } from "@/lib/timezone";
import { notifyBooking } from "@/lib/scheduling/notifications";
import { bookingUtmPayload, fillFromRequestCookies } from "@/lib/scheduling/booker/attribution";
import { rememberCapiRequestContext } from "@/lib/meta/capi/run";
import { capiEventId } from "@/lib/meta/capi/build-event";
import { readTextCapped } from "@/lib/http/read-capped";
import { linkBookingToSubmission } from "@/lib/forms/booking-link"; // @plantilla-quitar(formularios)

/**
 * POST /api/public/scheduling/bookings (F26): crea la agenda.
 *
 * El servidor vuelve a validar el horario con datos frescos. El cliente nunca
 * decide si un horario es valido.
 */
export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    const text = await readTextCapped(request, 64_000);
    if (text === null) return NextResponse.json({ error: "Pedido demasiado grande" }, { status: 413 });
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ reason: "bad_request" }, { status: 400 });
  }

  const username = String(body.user ?? "");
  const slug = String(body.event ?? "");
  const startUtc = String(body.startUtc ?? "");
  const tz = String(body.timezone ?? "UTC");
  if (!username || !slug || Number.isNaN(Date.parse(startUtc)) || !isValidTimeZone(tz)) {
    return NextResponse.json({ reason: "bad_request" }, { status: 400 });
  }

  const service = await createServiceClient();
  const result = await createBooking(service, {
    username,
    slug,
    startUtc,
    inviteeTz: tz,
    responses: (body.responses as Record<string, unknown>) ?? {},
    origin: originFrom({ embed: typeof body.embed === "string" ? body.embed : body.embed ? "1" : null }),
    // Toda la atribucion (Extra L, F16), re-saneada, y las cookies de anuncios que el navegador no mando.
    utm: bookingUtmPayload(
      fillFromRequestCookies(pickUtm((body.utm as Record<string, unknown>) ?? {}), request.headers.get("cookie")),
      (body.utm as Record<string, unknown>) ?? {},
      body.landingPage,
    ),
    referrerUrl: safeReferrer(body.referrer),
    landingPage: safeReferrer(body.landingPage),
    honeypot: body.website,
    ip: clientIp(request.headers),
  });

  if (!result.ok) {
    return NextResponse.json({ reason: result.reason, message: result.message, fields: result.fields, alternatives: result.alternatives }, { status: result.status });
  }
  if (!result.uid) {
    // El campo trampa: respuesta que parece exitosa, sin nada creado.
    return NextResponse.json({ uid: "ok", startUtc: result.startUtc, endUtc: result.endUtc });
  }

  // El aviso al anfitrion no puede frenar la respuesta al invitado.
  const bookingId = result.bookingId;
  const ip = clientIp(request.headers);
  const userAgent = request.headers.get("user-agent");
  const rid = typeof body.rid === "string" ? body.rid : null;
  after(async () => {
    // La reunión que viene del link de un formulario queda unida a esa respuesta (solo si es del mismo contacto).
    if (rid) await linkBookingToSubmission(service, { bookingId, rid }); // @plantilla-quitar(formularios)
    await notifyBooking(service, bookingId, "booking_created");
    // La IP y el navegador de quien agendo, para la API de Conversiones de Meta (00328). Solo si el negocio la
    // configuro; nunca lanza.
    const { data: booking } = await service.from("bookings").select("workspace_id").eq("id", bookingId).maybeSingle();
    if (booking) await rememberCapiRequestContext(service, { workspaceId: booking.workspace_id, sourceType: "booking", sourceId: bookingId, ip, userAgent });
  });

  return NextResponse.json({
    uid: result.uid,
    startUtc: result.startUtc,
    endUtc: result.endUtc,
    redirectUrl: result.redirectUrl,
    // El codigo con el que «Enviar evento a Meta» manda esta reunion: una web con Pixel lo usa como `eventID` para que
    // Meta no la cuente dos veces. No es el codigo publico de la reunion (ese es una credencial).
    metaEventId: capiEventId({ type: "booking", bookingId }),
  });
}
