// @plantilla-quitar(servicios)
/**
 * La invitación al portal, en un solo lugar: la usan el botón de la ficha (`inviteToPortal`, con la persona que invita)
 * y el paso «Dar acceso al portal» de Automatizaciones (sin persona: corre como sistema).
 *
 * Quien llama ya decidió que se puede invitar (el botón mira el permiso y el alcance con la sesión; una automatización
 * la publicó alguien con permiso). Acá:
 *   - sin dirección del portal cargada no se genera nada (`no_host`);
 *   - la base deja la huella de un token nuevo (el anterior deja de valer) y lo devuelve UNA vez: con una persona,
 *     `portal_admin_invite_issue` (00500, la anota en el historial); sin persona, `portal_admin_invite` (00341, solo
 *     `service_role`, corre como sistema);
 *   - el token va solo al email, por el Resend del negocio, como transaccional (sale aunque la persona se haya dado de
 *     baja de marketing), desde el remitente de Ajustes del portal. Nunca se guarda ni se loguea.
 *
 * Con `skipIfActive`, una cuenta que ya entró al portal no recibe otra invitación (`already_active`). Si no se puede
 * leer la cuenta, no se invita: mejor no mandar nada que mandarle una invitación de más a quien ya entra.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { svcRpc, type SvcResult } from "@/lib/services/db";
import { loadPortalHost, portalUrl } from "@/lib/portal-admin/load";
import { sendTransactionalEmail } from "@/lib/email/send";
import { portalInviteEmail } from "@/lib/email/templates";
import { resolveBrand, type WorkspaceBrandFields } from "@/lib/brand";

type Db = SupabaseClient<any, any, any>;

export type PortalInviteOutcome =
  | "sent"
  | "already_active"
  | "no_host"
  | "no_email"
  | "email_conflict"
  | "suspended"
  | "rate_limited"
  | "email_failed"
  | "email_not_configured";

export interface PortalInviteWorkspace extends WorkspaceBrandFields {
  id: string;
  name: string;
}

export interface PortalInviteArgs {
  /** El cliente de servicio. */
  service: Db;
  workspace: PortalInviteWorkspace;
  contactId: string;
  /** La persona que invita (botón de la ficha). Null = una automatización. */
  actorUserId: string | null;
  skipIfActive?: boolean;
}

export type PortalInviteResult = SvcResult<{ outcome: PortalInviteOutcome; retryAfterSeconds?: number }>;

const KNOWN: readonly string[] = ["no_email", "email_conflict", "suspended", "rate_limited"];

export async function sendPortalInvite(args: PortalInviteArgs): Promise<PortalInviteResult> {
  const { service, workspace, contactId, actorUserId } = args;
  const { host, welcome, fromEmail } = await loadPortalHost(service, workspace.id);
  if (!host) return { ok: true, data: { outcome: "no_host" } };

  if (args.skipIfActive) {
    const account = await svcRpc<{ status?: string } | null>(service, "portal_admin_account", { p_workspace_id: workspace.id, p_contact_id: contactId });
    if (!account.ok) return account;
    if (account.data?.status === "active") return { ok: true, data: { outcome: "already_active" } };
  }

  const res = actorUserId
    ? await svcRpc<IssueResult>(service, "portal_admin_invite_issue", { p_workspace_id: workspace.id, p_contact_id: contactId, p_actor_user_id: actorUserId })
    : await svcRpc<IssueResult>(service, "portal_admin_invite", { p_workspace_id: workspace.id, p_contact_id: contactId });
  if (!res.ok) return res;
  const d = res.data;
  if (d.status !== "ok" || !d.token || !d.email) {
    const outcome = (KNOWN.includes(d.status) ? d.status : "email_failed") as PortalInviteOutcome;
    return { ok: true, data: { outcome, retryAfterSeconds: d.retry_after_seconds } };
  }

  const { data: contact } = await service.from("contacts").select("display_name").eq("id", contactId).eq("workspace_id", workspace.id).maybeSingle();
  const content = portalInviteEmail({
    workspaceName: workspace.name,
    inviteUrl: portalUrl(host, `/entrar/invitacion/${d.token}`),
    studentName: (contact as { display_name?: string | null } | null)?.display_name ?? null,
    subject: welcome.invite_subject,
    body: welcome.invite_body,
    brand: resolveBrand(workspace),
  });
  const sent = await sendTransactionalEmail({
    workspaceId: workspace.id,
    to: d.email,
    subject: content.subject,
    html: content.html,
    kind: "portal_invite",
    relatedEntityType: "contact",
    relatedEntityId: contactId,
    contactId,
    createdBy: actorUserId,
    category: "transactional",
    // «Enviar desde» de Ajustes del portal: su dominio se comprobó verificado al guardarlo.
    fromOverride: fromEmail,
    deps: { supabase: service },
  });
  if (!sent.ok) return { ok: true, data: { outcome: sent.reason === "not_configured" ? "email_not_configured" : "email_failed" } };
  return { ok: true, data: { outcome: "sent" } };
}

interface IssueResult {
  status: string;
  token?: string;
  email?: string;
  account_id?: string;
  retry_after_seconds?: number;
}
