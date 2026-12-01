import { resolveBrand } from "@/lib/brand";
import { isPortalFormType } from "@/lib/forms/fields"; // @plantilla-quitar(servicios)
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/guards";
import { publicBaseUrl } from "@/lib/public-url";
import { createServiceClient } from "@/lib/supabase/server";
import { resolveViewerTimezone } from "@/lib/user-timezone";
import { getWorkspaceMembers } from "@/lib/workspace-members";
import { FormEditor } from "@/components/forms/editor/form-editor";
import { loadEmailReadiness } from "@/lib/email/readiness";
import { CONTRACTS_BUCKET } from "@/lib/forms/contract/storage";
import type { EditorExtras, EditorForm, EditorVersion } from "@/components/forms/editor/types";
import { flowsForForm } from "@/lib/forms/data/form-flows";
import { countResponses } from "@/lib/forms/editor-bar-load";
import { parseStoredContactConfig, type CustomFieldDef } from "@/lib/forms/contact-config";
import { parseStoredSurveyConfig } from "@/lib/forms/survey";
import { parseStoredContractConfig } from "@/lib/forms/contract/config";
import { defaultDesign, type FormDesign } from "@/lib/forms/defaults";
import type { FormDefinition, FormStatus, FormType } from "@/lib/forms/fields";
import { DEFAULT_SUCCESS, validateSuccess } from "@/lib/forms/success";
import { parseStoredEodConfig } from "@/lib/eod/config";
import { parsePartialSettings } from "@/lib/forms/partial";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * El editor de un formulario (F4). Se lee con el cliente de la persona: la RLS
 * (`can_view_forms`) decide si lo ve. Editar exige `forms.manage`; sin eso la
 * pantalla se muestra en solo lectura.
 */
export default async function FormularioEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePermission("forms.view");
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const { supabase, workspace } = ctx;
  const { data: form } = await supabase.from("forms").select("*").eq("id", id).eq("workspace_id", workspace.id).maybeSingle();
  if (!form) notFound();
  if (isPortalFormType(form.type)) notFound(); // Servicios A1 (F52): se editan desde la clase del programa. @plantilla-quitar(servicios)

  const [{ data: versionRows }, members, timeZone] = await Promise.all([
    supabase.from("form_versions").select("id, version_number, definition, contract_text, contract_text_sha256, published_by, published_at, success").eq("form_id", id).order("version_number", { ascending: false }),
    getWorkspaceMembers(workspace.id),
    resolveViewerTimezone(workspace.timezone),
  ]);

  const service = await createServiceClient();
  const isEod = form.type === "eod";
  const [{ data: customRows }, { data: tagRows }, flows, { data: roleRows }, responseCount, emailReadiness, { data: linkableRows }] = await Promise.all([
    supabase.from("custom_field_definitions").select("id, slug, name, type").eq("workspace_id", workspace.id).is("deleted_at", null).order("name", { ascending: true }),
    supabase.from("tags").select("id, name").eq("workspace_id", workspace.id).order("name", { ascending: true }),
    flowsForForm(supabase, id, { [id]: form.name }),
    isEod
      ? service.from("workspace_roles").select("id, name").eq("workspace_id", workspace.id).order("name", { ascending: true })
      : Promise.resolve({ data: [] as Array<{ id: string; name: string }> }),
    countResponses(supabase, workspace.id, id, form.type as FormType),
    // Después de comprobar que la persona ve el formulario; filtrado por el workspace de la sesión.
    form.type === "contract" ? loadEmailReadiness(service, workspace.id) : Promise.resolve(undefined),
    // Solo un contrato: los formularios publicados que se pueden enlazar desde el correo de la copia firmada.
    form.type === "contract"
      ? supabase.from("forms").select("name, slug").eq("workspace_id", workspace.id).eq("status", "published").in("type", ["custom", "survey", "contract"]).neq("id", id).order("name", { ascending: true })
      : Promise.resolve({ data: [] as Array<{ name: string; slug: string }> }),
  ]);

  const names = new Map(members.map((m) => [m.userId, m.name]));
  const versions: EditorVersion[] = (versionRows ?? []).map((v) => ({
    number: v.version_number,
    publishedAt: v.published_at,
    publishedByName: v.published_by ? names.get(v.published_by) ?? null : null,
    shaPrefix: v.contract_text_sha256 ? v.contract_text_sha256.slice(0, 12) : null,
  }));

  const current = (versionRows ?? []).find((v) => v.id === form.current_version_id);
  const published: FormDefinition | null = current
    ? { ...(current.definition as unknown as FormDefinition), ...(current.contract_text !== null ? { contractText: current.contract_text } : {}) }
    : null;

  const success = validateSuccess(form.success);
  // 00540: el final publicado con la versión (una versión anterior sin copia usa el del formulario).
  const publishedSuccessParsed = current ? validateSuccess(current.success ?? form.success) : null;
  const design = { ...defaultDesign(form.name), ...((form.design ?? {}) as Partial<FormDesign>) };

  const editorForm: EditorForm = {
    id: form.id,
    name: form.name,
    type: form.type as FormType,
    status: form.status as FormStatus,
    slug: form.slug,
    updatedAt: form.updated_at,
    draftDefinition: (form.draft_definition as unknown as FormDefinition) ?? { fields: [] },
    design,
    success: success.ok ? success.success : DEFAULT_SUCCESS,
    publishedSnapshot: published,
    publishedSuccess: publishedSuccessParsed?.ok ? publishedSuccessParsed.success : null,
    contactConfig: parseStoredContactConfig(form.contact_config),
    tagsOnSubmit: form.tags_on_submit ?? [],
    notifyEnabled: form.notify_enabled,
    notifyUserIds: form.notify_user_ids ?? [],
    surveyConfig: form.type === "survey" ? parseStoredSurveyConfig(form.survey_config) : null,
    contractConfig: form.type === "contract" ? parseStoredContractConfig(form.contract_config, form.name) : null,
    eodConfig: isEod ? parseStoredEodConfig(form.eod_config) : null,
    abandonAfterMinutes: parsePartialSettings(form.partial_settings).abandonAfterMinutes,
  };

  // La firma del negocio guardada, para verla en el editor (link temporal: el bucket es privado).
  const signerPath = editorForm.contractConfig?.businessSigner.signaturePath;
  const businessSignatureUrl = signerPath ? ((await service.storage.from(CONTRACTS_BUCKET).createSignedUrl(signerPath, 60 * 60)).data?.signedUrl ?? null) : null;

  const extras: EditorExtras = {
    customFields: (customRows ?? []) as CustomFieldDef[],
    tags: tagRows ?? [],
    members: members.map((m) => ({ userId: m.userId, name: m.name })),
    flows,
    canFlows: ctx.can("flows.edit"),
    roles: roleRows ?? [],
    responseCount,
    emailReadiness,
    businessSignatureUrl,
    businessLogoUrl: resolveBrand(workspace).logoUrl,
    linkableForms: (linkableRows ?? []).map((f) => ({ name: f.name, slug: f.slug })),
  };

  return (
    <FormEditor
      form={editorForm}
      versions={versions}
      canManage={ctx.can("forms.manage")}
      canDelete={ctx.can("forms.delete")}
      publicBase={publicBaseUrl(workspace)}
      timeZone={timeZone}
      extras={extras}
    />
  );
}
