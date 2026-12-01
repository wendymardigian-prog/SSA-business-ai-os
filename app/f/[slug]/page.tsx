import type { Metadata } from "next";
import { CheckCircle2 } from "lucide-react";
import { brandName } from "@/lib/brand";
import { createServiceClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/supabase/auth-user";
import { PublicForm } from "@/components/forms/public/public-form";
import { AttributionTracker } from "@/components/attribution/attribution-tracker";
import { isAlreadyAnswered, loadLinkPrefill, loadPreviewFormData, loadPublicContractContext, loadPublicFormData } from "@/lib/forms/public-load";
import { withoutUrlOverrides } from "@/lib/forms/link-prefill";
import { isAvailable } from "@/lib/forms/public-client";
import { loadFormShare } from "@/lib/forms/share-preview";
import { shareMetadata } from "@/lib/og/share";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

/** Los parámetros de la URL como mapa plano: el primer valor de cada nombre. */
function flatten(params: SearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === "string") out[key] = first;
  }
  return out;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const service = await createServiceClient();
  const form = await loadPublicFormData(service, slug);
  const title = isAvailable(form) ? form.design?.title : null;
  const share = isAvailable(form) ? await loadFormShare(service, form) : null;
  return {
    title: { absolute: title || (isAvailable(form) ? form.business_name : null) || brandName() },
    ...(share?.description ? { description: share.description } : {}),
    ...(share ? shareMetadata(share) : {}),
  };
}

/**
 * `/f/[slug]` (F9). Lee la definición por `get_public_form` (lista blanca):
 * esta página nunca ve la configuración interna del formulario. Un formulario
 * en borrador, pausado, archivado o inexistente se ve igual: "no disponible".
 *
 * `?preview=1` muestra el borrador, pero solo a quien tiene sesión y puede ver
 * formularios (lo decide la RLS); para los demás es la página de siempre.
 */
export default async function PublicFormPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { slug } = await params;
  const query = flatten(await searchParams);

  const service = await createServiceClient();
  let form = await loadPublicFormData(service, slug);
  let preview = false;

  if (query.preview === "1") {
    const { supabase, user } = await getAuthUser();
    if (user) {
      const draft = await loadPreviewFormData(supabase, slug);
      if (draft) {
        form = draft;
        preview = true;
      }
    }
  }

  const embed = query.embed === "1" || query.embed === "true";
  // Modo Contrato con un link firmado: los datos del contacto y la venta para mostrar las variables del paso 2.
  const contractContext = !preview && isAvailable(form) && form.contract?.mode === "contract" ? await loadPublicContractContext(service, slug, query.c) : null;

  // Con un link firmado (el que se manda por email o WhatsApp), el formulario abre con el nombre, el email y el teléfono de
  // la persona ya puestos: los revisa y los corrige. Lo que la URL ya trae gana sobre el link.
  const linkPrefill = !preview && isAvailable(form) && query.c ? withoutUrlOverrides(await loadLinkPrefill(service, slug, query.c, form.fields), query) : {};

  if (!isAvailable(form)) {
    return (
      <main className="flex min-h-dvh items-center justify-center px-4">
        <p className="text-center text-muted-foreground">Este formulario no está disponible.</p>
      </main>
    );
  }

  // Una encuesta de "una vez por contacto" con el link firmado de quien ya respondió: se dice antes del formulario.
  if (!preview && form.type === "survey" && query.c && (await isAlreadyAnswered(service, slug, query.c))) {
    return (
      <main data-embed-content className={embed ? "px-1 py-1" : "px-4 py-8"}>
        <div className="mx-auto w-full max-w-[640px] py-10 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-green-500" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-semibold">Ya respondiste, ¡gracias!</h1>
        </div>
      </main>
    );
  }

  // «Mostrar el logo del negocio» (18/11/2026): arriba de todo, solo en el link propio. Incrustado en otra web no:
  // esa página ya tiene su marca. `business_logo_url` ya viene null si el formulario lo tiene apagado.
  const logo = !embed ? form.business_logo_url : null;
  return (
    <main data-embed-content className={embed ? "px-1 py-1" : "px-4 py-8"}>
      {/* Fuera de un iframe, la página anota de dónde vino la persona (cookie `ssa_attr`). */}
      {!embed && !preview && <AttributionTracker />}
      {logo && (
        <div className="mx-auto mb-6 flex w-full max-w-[640px] justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- logo del bucket público de marca (el optimizador de imágenes está apagado) */}
          <img src={logo} alt={form.business_name ?? brandName()} className="h-12 w-auto max-w-full object-contain" />
        </div>
      )}
      <PublicForm form={form} params={query} mode={embed ? "embed" : "public_page"} preview={preview} linkToken={query.c} contractContext={contractContext} explicitPrefill={linkPrefill} />
    </main>
  );
}
