// @plantilla-quitar(servicios)
import { beforeEach, describe, expect, it, vi } from "vitest";

const invite = vi.fn();
const notify = vi.fn();
vi.mock("@/lib/services/portal-invite-core", () => ({ sendPortalInvite: (a: unknown) => invite(a) }));
vi.mock("@/lib/notifications/create", () => ({ createNotificationOnce: (a: unknown) => notify(a) }));
vi.mock("@/lib/services/certificate-core", () => ({ issueCertificateCore: vi.fn() }));
vi.mock("@/lib/designer/module-extensions", () => ({ loadModuleDesignExtensions: vi.fn() }));

import { serviceActionNodes } from "./service-actions";

const WS = "11111111-1111-4111-8111-111111111111";
const CONTACT = "22222222-2222-4222-8222-222222222222";
const node = serviceActionNodes.find((n) => n.type === "svc_portal_invite")!;
const supabase = {
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: WS, name: "Negocio" } }) }) }) }),
};

async function run(contactId: string | null = CONTACT) {
  const notes: Array<{ status: string; reason: string }> = [];
  await node.execute({
    supabase,
    data: {},
    context: { workspaceId: WS, contactId, variables: {}, noteStep: (n: { status: string; reason: string }) => notes.push(n) },
    node: { id: "portal-access" },
  } as never);
  return notes;
}

beforeEach(() => {
  invite.mockReset();
  notify.mockReset().mockResolvedValue(true);
});

describe("«Dar acceso al portal»", () => {
  it("está registrado y necesita contacto", () => {
    expect(node).toBeTruthy();
    expect(node.needsContact).toBe(true);
    expect(node.label).toBe("Dar acceso al portal");
  });

  it("invita como sistema, sin reinvitar a quien ya entra", async () => {
    invite.mockResolvedValue({ ok: true, data: { outcome: "sent" } });
    expect(await run()).toEqual([]);
    expect(invite.mock.calls[0][0]).toMatchObject({ contactId: CONTACT, actorUserId: null, skipIfActive: true, workspace: { id: WS } });
    expect(notify).not.toHaveBeenCalled();
  });

  it("una cuenta activa se saltea sin avisar", async () => {
    invite.mockResolvedValue({ ok: true, data: { outcome: "already_active" } });
    expect((await run())[0].status).toBe("skipped");
    expect(notify).not.toHaveBeenCalled();
  });

  it("sin email falla y avisa en la campana", async () => {
    invite.mockResolvedValue({ ok: true, data: { outcome: "no_email" } });
    const notes = await run();
    expect(notes[0].status).toBe("failed");
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ type: "svc_hook_failed", entityType: "contact", entityId: CONTACT }));
  });

  it("un error de la base no lanza: falla y avisa", async () => {
    invite.mockResolvedValue({ ok: false, error: { code: "XX000", message: "No se pudo hacer", detail: null } });
    expect((await run())[0].status).toBe("failed");
    expect(notify).toHaveBeenCalled();
  });

  it("si algo lanza, no tumba el flujo", async () => {
    invite.mockRejectedValue(new Error("boom"));
    expect((await run())[0]).toEqual({ status: "failed", reason: "Algo falló al dar el acceso al portal." });
  });

  it("sin contacto se saltea", async () => {
    expect((await run(null))[0].status).toBe("skipped");
    expect(invite).not.toHaveBeenCalled();
  });
});
