/**
 * Cómo la página pública lee un formulario. SOLO servidor.
 *
 * La ÚNICA puerta es `get_public_form` (lista blanca en la base): nunca un
 * `select` sobre `forms` con el cliente de servicio para armar lo que ve el
 * público. La vista previa del editor es la excepción y se lee con el cliente
 * DE LA PERSONA, así que la RLS (`can_view_forms`) decide si puede.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { brandLogoPublicUrl, resolveBrand } from "@/lib/brand";
import { parsePresentation } from "./presentation";
import { showsLogo } from "./show-logo";
import type { Database } from "@/lib/types/database";
import { SLUG_PATTERN } from "./list";
import { fieldsOf } from "./server-ports";
import { toPublicFields } from "./public-definition";
import { verifyFormLink } from "./signed-link";
import { CONTRACTS_BUCKET } from "./contract/storage";
import { loadContractLinkContext } from "./contract/link-context";
import { linkPrefillValues, type LinkPrefillField, type LinkPrefillMapEntry } from "./link-prefill";
import type { PublicFormData, PublicFormResult } from "./public-client";

type Db = SupabaseClient<Database>;

export async function loadPublicFormData(service: Db, slug: string): Promise<PublicFormResult> {
  if (!SLUG_PATTERN.test(slug)) return { status: "unavailable" };
  const { data, error } = await service.rpc("get_public_form", { p_slug: slug });
  if (error || !data || typeof data !== "object") return { status: "unavailable" };
  const result = data as unknown as PublicFormResult;
  if (result.status !== "available") return { status: "unavailable" };
  const brand = await formBrand(service, slug);
  const withName = { ...result, design: publicDesign(result.design), business_name: brand.name, business_logo_url: showsLogo(result.design) ? brand.logoUrl : null };
  return withSignerUrl(service, withName);
}

/**
 * El diseño que llega al navegador (00541): el formato y la pantalla de inicio con la URL PÚBLICA de su imagen (la
 * ruta del bucket se cambia acá y no sale). Solo valores conocidos.
 */
function publicDesign(raw: unknown): PublicFormData["design"] {
  const d = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const presentation = parsePresentation(d);
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  return {
    title: str(d.title),
    intro: str(d.intro),
    submitLabel: str(d.submitLabel),
    showLogo: typeof d.showLogo === "boolean" ? d.showLogo : undefined,
    layout: presentation.layout,
    welcome: {
      enabled: presentation.welcome.enabled,
      buttonLabel: presentation.welcome.buttonLabel,
      imageUrl: presentation.welcome.imagePath ? brandLogoPublicUrl(presentation.welcome.imagePath) : null,
    },
  };
}

/**
 * El nombre y el logo del negocio dueño del formulario (00266): con dos negocios en la instalación, un contrato de
 * uno no puede decir el nombre (ni mostrar el logo) del otro. Es la misma regla que usa el servidor al firmar
 * (`loadPublishedForm`). Ante cualquier error, el nombre de la instalación y sin logo: la página nunca se cae por
 * esto (y nunca muestra un logo que podría ser de otro negocio).
 */
async function formBrand(db: Db, slug: string): Promise<{ name: string; logoUrl: string | null }> {
  try {
    const { data: form } = await db.from("forms").select("workspace_id").ilike("slug", slug).maybeSingle();
    if (!form) return { name: resolveBrand(null).name, logoUrl: null };
    const { data: workspace } = await db.from("workspaces").select("brand_name, brand_logo_path, brand_color").eq("id", form.workspace_id).maybeSingle();
    if (!workspace) return { name: resolveBrand(null).name, logoUrl: null };
    const brand = resolveBrand(workspace);
    return { name: brand.name, logoUrl: brand.logoUrl };
  } catch {
    return { name: resolveBrand(null).name, logoUrl: null };
  }
}

/**
 * La firma del negocio (modo Contrato) sale de `get_public_form` con la RUTA de su imagen en el bucket privado: acá
 * se cambia por un link temporal (1 hora) y la ruta no llega al navegador. Sin poder firmar el link, la firma se
 * muestra sin imagen (el PDF la lleva igual).
 */
async function withSignerUrl(service: Db, form: PublicFormData): Promise<PublicFormData> {
  const signer = form.contract?.business_signer as (NonNullable<NonNullable<PublicFormData["contract"]>["business_signer"]> & { signature_path?: string }) | null | undefined;
  if (!form.contract || !signer) return form;
  const { signature_path: path, ...rest } = signer;
  let url: string | null = null;
  if (typeof path === "string" && path) {
    try {
      const { data } = await service.storage.from(CONTRACTS_BUCKET).createSignedUrl(path, 60 * 60);
      url = data?.signedUrl ?? null;
    } catch {
      url = null;
    }
  }
  return { ...form, contract: { ...form.contract, business_signer: { ...rest, signature_url: url } } };
}

/**
 * Modo Contrato con un link firmado (`?c=`): los datos del contacto y de la venta para MOSTRAR las variables del paso
 * 2. El token se verifica igual que al enviar; uno inválido no da error, solo no completa nada. El texto que se firma
 * lo vuelve a armar el servidor al enviar.
 */
export async function loadPublicContractContext(service: Db, slug: string, token: string | null | undefined, verify: typeof verifyFormLink = verifyFormLink) {
  if (!token || !SLUG_PATTERN.test(slug)) return null;
  const { data: form } = await service.from("forms").select("id, workspace_id, type, status, contract_config").ilike("slug", slug).eq("status", "published").maybeSingle();
  if (!form || form.type !== "contract" || (form.contract_config as { mode?: string } | null)?.mode !== "contract") return null;
  const link = await verify(service, token, { workspaceId: form.workspace_id, formId: form.id });
  if (!link.ok) return null;
  try {
    return await loadContractLinkContext(service, form.workspace_id, link);
  } catch {
    return null;
  }
}

/**
 * Los datos de la persona del link firmado para prellenar el formulario (nombre, email y teléfono; nada más). Solo con un
 * link válido de ESTE formulario: uno roto, vencido o de otro formulario no da nada, y un error nunca rompe la página
 * (el formulario se ve vacío, como antes). El mapeo al contacto es interno: acá se lee, pero no sale.
 */
export async function loadLinkPrefill(
  service: Db,
  slug: string,
  token: string | null | undefined,
  fields: ReadonlyArray<LinkPrefillField>,
  verify: typeof verifyFormLink = verifyFormLink,
): Promise<Record<string, string>> {
  if (!token || !SLUG_PATTERN.test(slug)) return {};
  try {
    const { data: form } = await service.from("forms").select("id, workspace_id, type, contact_config").ilike("slug", slug).eq("status", "published").maybeSingle();
    if (!form || form.type === "eod") return {};
    const link = await verify(service, token, { workspaceId: form.workspace_id, formId: form.id });
    if (!link.ok) return {};
    const { data: contact } = await service
      .from("contacts")
      .select("display_name, email, phone, whatsapp_phone")
      .eq("id", link.contactId)
      .eq("workspace_id", form.workspace_id)
      .is("deleted_at", null)
      .maybeSingle();
    if (!contact) return {};
    const map = (form.contact_config as { map?: LinkPrefillMapEntry[] } | null)?.map;
    return linkPrefillValues(contact, fields, Array.isArray(map) ? map : []);
  } catch {
    return {};
  }
}

/** El borrador tal como lo vería quien responde. Con el cliente del usuario: la RLS decide. */
export async function loadPreviewFormData(userClient: Db, slug: string): Promise<PublicFormData | null> {
  if (!SLUG_PATTERN.test(slug)) return null;
  const { data: form } = await userClient
    .from("forms")
    .select("slug, type, draft_definition, design, contract_config, survey_config")
    .ilike("slug", slug)
    .maybeSingle();
  // Un reporte de fin de día no tiene página pública: tampoco vista previa.
  if (!form || form.type === "eod") return null;

  const design = (form.design ?? {}) as PublicFormData["design"];
  const contract = form.contract_config as { title?: string; acceptLabel?: string; signatureRequired?: boolean; mode?: string; businessSigner?: { enabled?: boolean; name?: string; role?: string; signaturePath?: string | null } } | null;
  const draft = form.draft_definition as { contractText?: string } | null;

  return {
    status: "available",
    slug: form.slug,
    type: form.type as PublicFormData["type"],
    version_id: "preview",
    design: publicDesign({
      title: design.title,
      intro: design.intro,
      submitLabel: design.submitLabel,
      showLogo: design.showLogo,
      layout: (design as { layout?: unknown }).layout,
      welcome: (design as { welcome?: unknown }).welcome,
    }),
    fields: toPublicFields(fieldsOf(form.draft_definition)),
    contract:
      form.type === "contract"
        ? {
            text: draft?.contractText ?? "",
            version_number: 0,
            title: contract?.title ?? null,
            accept_label: contract?.acceptLabel ?? null,
            mode: contract?.mode === "contract" ? "contract" : "terms",
            business_signer:
              contract?.mode === "contract" && contract.businessSigner?.enabled && contract.businessSigner.name
                ? { name: contract.businessSigner.name, role: contract.businessSigner.role ?? null, signature_url: null }
                : null,
          }
        : null,
    signature_required: form.type === "contract" ? (contract?.signatureRequired ?? true) : false,
    survey: form.type === "survey" ? { scoreFieldKey: (form.survey_config as { scoreFieldKey?: string } | null)?.scoreFieldKey ?? null } : null,
    ...(await previewBrand(userClient, slug, design)),
  };
}

async function previewBrand(db: Db, slug: string, design: PublicFormData["design"]) {
  const brand = await formBrand(db, slug);
  return { business_name: brand.name, business_logo_url: showsLogo(design) ? brand.logoUrl : null };
}

/**
 * "Ya respondiste" ANTES de mostrar la encuesta (F22): con un link firmado válido
 * (`?c=`) de una encuesta con "una vez por contacto", si ese contacto ya respondió
 * (y la respuesta no es spam), la página lo dice sin armar el formulario.
 *
 * Con el cliente de servicio: la persona no tiene sesión. Un token inválido, vencido o
 * de otro formulario se ignora y la página funciona como si no hubiera `c`: nunca da error.
 */
export async function isAlreadyAnswered(
  service: Db,
  slug: string,
  token: string | null | undefined,
  verify: typeof verifyFormLink = verifyFormLink,
): Promise<boolean> {
  if (!token || !SLUG_PATTERN.test(slug)) return false;

  const { data: form } = await service
    .from("forms")
    .select("id, workspace_id, type, status, survey_config")
    .ilike("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (!form || form.type !== "survey") return false;
  if ((form.survey_config as { oncePerContact?: boolean } | null)?.oncePerContact !== true) return false;

  const link = await verify(service, token, { workspaceId: form.workspace_id, formId: form.id });
  if (!link.ok) return false;

  const { data: existing } = await service
    .from("form_submissions")
    .select("id")
    .eq("form_id", form.id)
    .eq("once_key", `contact:${link.contactId}`)
    .neq("status", "spam")
    .limit(1)
    .maybeSingle();
  return !!existing;
}
