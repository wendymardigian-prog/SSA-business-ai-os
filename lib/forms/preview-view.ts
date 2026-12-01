/**
 * La vista previa del editor (plano formularios-ui, F8). Puro: arma lo que el componente publico necesita
 * desde el borrador, y la pantalla final que se muestra al "enviar" sin mandar nada.
 */
import type { FormDesign } from "./defaults";
import type { FormDefinition, PublicFormType } from "./fields";
import type { PublicFormData } from "./public-client";
import { toPublicFields } from "./public-definition";
import { parsePresentation } from "./presentation";
import { brandLogoPublicUrl } from "@/lib/brand";
import { FALLBACK_ID, eventIdsOf, messageOf, validateSuccess, type EndResult, type RenderedSuccess, type SuccessConfig } from "./success";
import { endResolver, knownPaths, resolveEnd, type EventInfo } from "./success-paths";
import type { FormField } from "./fields";

/** Lo del contrato que necesita la vista previa (la configuración guardada y el link temporal a la firma del negocio). */
export interface PreviewContract {
  title: string;
  acceptLabel: string;
  signatureRequired: boolean;
  mode?: "terms" | "contract";
  businessSigner?: { enabled: boolean; name: string; role: string };
  signatureUrl?: string | null;
}

/** Lo que `get_public_form` entregaria, pero armado desde el borrador: lo que el editor muestra es lo que se publicaria. */
export function buildPreviewData(input: {
  type: PublicFormType;
  slug: string;
  design: FormDesign;
  definition: FormDefinition;
  contract?: PreviewContract | null;
}): PublicFormData {
  const { type, contract } = input;
  return {
    status: "available",
    slug: input.slug,
    type,
    version_id: "preview",
    design: previewDesign(input.design),
    fields: toPublicFields(input.definition.fields),
    contract:
      type === "contract" && contract
        ? {
            text: input.definition.contractText ?? "",
            version_number: 0,
            title: contract.title,
            accept_label: contract.acceptLabel,
            mode: contract.mode ?? "terms",
            business_signer:
              contract.mode === "contract" && contract.businessSigner?.enabled && contract.businessSigner.name
                ? { name: contract.businessSigner.name, role: contract.businessSigner.role, signature_url: contract.signatureUrl ?? null }
                : null,
          }
        : null,
    signature_required: type === "contract" ? (contract?.signatureRequired ?? true) : false,
    survey: null,
  };
}

/** El diseño como lo recibe la página pública: la imagen de inicio como URL, nunca como ruta del bucket. */
function previewDesign(design: FormDesign): PublicFormData["design"] {
  const presentation = parsePresentation(design);
  return {
    title: design.title,
    intro: design.intro,
    submitLabel: design.submitLabel,
    showLogo: design.showLogo,
    layout: presentation.layout,
    welcome: {
      enabled: presentation.welcome.enabled,
      buttonLabel: presentation.welcome.buttonLabel,
      imageUrl: presentation.welcome.imagePath ? brandLogoPublicUrl(presentation.welcome.imagePath) : null,
    },
  };
}

/** Lo que la vista previa sabe para armar el final. */
export interface PreviewEndContext {
  formName: string;
  /** Lo respondido en la prueba (o la respuesta de ejemplo), en texto, por clave. */
  answers: Record<string, string>;
  /** Las preguntas (para las condiciones). Sin ellas, ningún camino se cumple. */
  fields?: FormField[];
  /**
   * Los eventos que se pueden abrir, con su link. Sin pasarlo (todavía no se cargaron), cada evento se muestra con una
   * dirección de ejemplo; pasándolo, uno que falta es «Destino roto».
   */
  events?: ReadonlyMap<string, EventInfo>;
  /** Número de respuesta de ejemplo para `rid`. */
  number?: number;
}

export const PREVIEW_EVENT_BASE = "https://tu-dominio/calendario/evento";

function previewEvents(success: SuccessConfig, events: ReadonlyMap<string, EventInfo> | undefined): ReadonlyMap<string, EventInfo> {
  if (events) return events;
  return new Map(eventIdsOf(success).map((id) => [id, { id, name: "Evento de la agenda", url: PREVIEW_EVENT_BASE }]));
}

function previewCtx(ctx: PreviewEndContext) {
  return { formName: ctx.formName, answers: ctx.answers, number: ctx.number ?? 1043, submissionId: "00000000-0000-0000-0000-000000000000" };
}

/**
 * La pantalla final de la vista previa: el final que le tocaría a lo respondido (con caminos, el que se cumple). Un
 * link NO se abre: vuelve como `redirect` y la vista previa lo muestra («Te estamos llevando…» con la dirección).
 */
export function previewEnding(success: SuccessConfig | null | undefined, context: PreviewEndContext): RenderedSuccess {
  const parsed = validateSuccess(success ?? { mode: "message" });
  if (!parsed.ok) {
    return { mode: "message", title: "", body: `La pantalla final todavía no es válida: ${parsed.error}` };
  }
  const fields = context.fields ?? [];
  const answers = Object.fromEntries(Object.entries(context.answers).map(([k, value]) => [k, { value }]));
  return resolveEnd({
    success: parsed.success,
    resolve: endResolver({ fields, answers, contactIsNew: true }),
    ctx: previewCtx(context),
    events: previewEvents(parsed.success, context.events),
    known: knownPaths(fields),
  }).rendered;
}

/** El final de UN camino (la pestaña de cada camino), con la respuesta de ejemplo. `pathId` = `fallback` o `page`. */
export function previewPathEnding(success: SuccessConfig, pathId: string, context: PreviewEndContext): RenderedSuccess {
  const result: EndResult | null =
    success.mode === "branches"
      ? pathId === FALLBACK_ID
        ? success.fallback
        : (success.branches.find((b) => b.id === pathId)?.result ?? null)
      : success.mode === "page"
        ? success.page
        : messageOf(success);
  if (!result) return { mode: "message", title: "", body: "" };
  if (result.kind === "page" && result.dest === "event" && !result.eventTypeId) {
    return { mode: "message", title: "Falta elegir el evento", body: "Elige a qué evento de la agenda lleva este camino." };
  }
  const single: SuccessConfig = result.kind === "message" ? { mode: "message", ...stripKind(result) } : { mode: "page", page: result };
  const resolved = resolveEnd({
    success: single,
    resolve: () => undefined,
    ctx: previewCtx(context),
    events: previewEvents(single, context.events),
  });
  return resolved.outcome.broken?.length ? { mode: "message", title: "Destino roto", body: "El evento de este camino está apagado o se borró: quien responde verá el final de «Si no se cumple ninguno»." } : resolved.rendered;
}

function stripKind(result: Extract<EndResult, { kind: "message" }>) {
  const { kind: _kind, ...rest } = result;
  return rest;
}
