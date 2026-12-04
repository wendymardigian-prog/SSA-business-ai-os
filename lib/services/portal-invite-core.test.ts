// @plantilla-quitar(servicios)
import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const sendEmail = vi.fn();
const host = vi.fn();

vi.mock("@/lib/services/db", () => ({ svcRpc: (_c: unknown, fn: string, args: unknown) => rpc(fn, args) }));
vi.mock("@/lib/portal-admin/load", () => ({
  loadPortalHost: () => host(),
  portalUrl: (h: string, p: string) => `https://${h}${p}`,
}));
vi.mock("@/lib/email/send", () => ({ sendTransactionalEmail: (p: unknown) => sendEmail(p) }));
vi.mock("@/lib/email/templates", () => ({ portalInviteEmail: (a: { inviteUrl: string }) => ({ subject: "Tu acceso", html: `<a href="${a.inviteUrl}">Entrar</a>` }) }));

import { sendPortalInvite } from "./portal-invite-core";

const WS = { id: "11111111-1111-4111-8111-111111111111", name: "Negocio de prueba" };
const CONTACT = "22222222-2222-4222-8222-222222222222";
const service = {
  from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { display_name: "Persona de prueba" } }) }) }) }) }),
};
const run = (over: Partial<Parameters<typeof sendPortalInvite>[0]> = {}) =>
  sendPortalInvite({ service: service as never, workspace: WS, contactId: CONTACT, actorUserId: null, ...over });

beforeEach(() => {
  rpc.mockReset();
  sendEmail.mockReset().mockResolvedValue({ ok: true });
  host.mockReset().mockResolvedValue({ host: "portal.example.com", welcome: {}, fromEmail: "portal@example.com" });
});

describe("sendPortalInvite", () => {
  it("sin dirección del portal no pide token ni manda nada", async () => {
    host.mockResolvedValue({ host: null, welcome: {}, fromEmail: null });
    expect(await run()).toEqual({ ok: true, data: { outcome: "no_host" } });
    expect(rpc).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("con skipIfActive, una cuenta activa no recibe otra invitación", async () => {
    rpc.mockResolvedValueOnce({ ok: true, data: { status: "active" } });
    expect(await run({ skipIfActive: true })).toEqual({ ok: true, data: { outcome: "already_active" } });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[0][0]).toBe("portal_admin_account");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("si no puede leer la cuenta, no invita", async () => {
    rpc.mockResolvedValueOnce({ ok: false, error: { code: "XX000", message: "No se pudo hacer", detail: null } });
    const res = await run({ skipIfActive: true });
    expect(res.ok).toBe(false);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("sin persona usa la función del sistema y manda el email desde el remitente del portal", async () => {
    rpc.mockResolvedValueOnce({ ok: true, data: { status: "invited" } }); // la cuenta
    rpc.mockResolvedValueOnce({ ok: true, data: { status: "ok", token: "tok", email: "persona@example.com" } });
    expect(await run({ skipIfActive: true })).toEqual({ ok: true, data: { outcome: "sent" } });
    expect(rpc.mock.calls[1]).toEqual(["portal_admin_invite", { p_workspace_id: WS.id, p_contact_id: CONTACT }]);
    const email = sendEmail.mock.calls[0][0];
    expect(email).toMatchObject({ to: "persona@example.com", kind: "portal_invite", category: "transactional", fromOverride: "portal@example.com", createdBy: null, contactId: CONTACT });
    expect(email.html).toContain("https://portal.example.com/entrar/invitacion/tok");
  });

  it("con una persona usa la función que la anota", async () => {
    rpc.mockResolvedValueOnce({ ok: true, data: { status: "ok", token: "tok", email: "persona@example.com" } });
    await run({ actorUserId: "33333333-3333-4333-8333-333333333333" });
    expect(rpc.mock.calls[0][0]).toBe("portal_admin_invite_issue");
    expect(sendEmail.mock.calls[0][0].createdBy).toBe("33333333-3333-4333-8333-333333333333");
  });

  it.each(["no_email", "email_conflict", "suspended", "rate_limited"])("devuelve %s sin mandar nada", async (status) => {
    rpc.mockResolvedValueOnce({ ok: true, data: { status, retry_after_seconds: 30 } });
    const res = await run();
    expect(res).toEqual({ ok: true, data: { outcome: status, retryAfterSeconds: 30 } });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("si el email no sale, lo dice", async () => {
    rpc.mockResolvedValueOnce({ ok: true, data: { status: "ok", token: "tok", email: "persona@example.com" } });
    sendEmail.mockResolvedValue({ ok: false, reason: "not_configured" });
    expect(await run()).toEqual({ ok: true, data: { outcome: "email_not_configured" } });
    sendEmail.mockResolvedValue({ ok: false, reason: "provider_error" });
    rpc.mockResolvedValueOnce({ ok: true, data: { status: "ok", token: "tok", email: "persona@example.com" } });
    expect(await run()).toEqual({ ok: true, data: { outcome: "email_failed" } });
  });
});
