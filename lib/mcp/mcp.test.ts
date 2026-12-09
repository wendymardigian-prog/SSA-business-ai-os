import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { aggregate, dateBucketKey, planQuery } from "./query";
import type { TableInfo } from "./schema";
import { checkConfirmation, issueConfirmation, stableJson, CONFIRM_TTL_MS } from "./confirm";
import { allActions, findAction, searchActions, visibleFor } from "./catalog";
import { nextNavigationMessage, toJsonText } from "./result";

process.env.SUPABASE_SERVICE_ROLE_KEY ??= "test-service-role-key";

const contacts: TableInfo = {
  schema: "public",
  name: "contacts",
  ref: "contacts",
  description: null,
  columns: ["id", "workspace_id", "display_name", "setter_status", "created_at", "score"].map((name) => ({ name, type: "string", format: null, required: false, description: null })),
};

describe("consulta guiada", () => {
  it("rechaza columnas que no existen (nunca llegan al select)", () => {
    const r = planQuery({ tabla: "contacts", columnas: ["id", "password_hash"] }, contacts);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("password_hash");
  });

  it("filtra por el negocio activo salvo que se pida lo contrario", () => {
    const a = planQuery({ tabla: "contacts", columnas: ["id"] }, contacts);
    const b = planQuery({ tabla: "contacts", columnas: ["id"], todos_los_negocios: true }, contacts);
    expect(a.ok && a.plan.workspaceFilter).toBe(true);
    expect(b.ok && b.plan.workspaceFilter).toBe(false);
  });

  it("sin columnas ni agrupación pide columnas", () => {
    expect(planQuery({ tabla: "contacts" }, contacts).ok).toBe(false);
  });

  it("valida in / is", () => {
    expect(planQuery({ tabla: "contacts", columnas: ["id"], filtros: [{ columna: "id", op: "in", valor: "x" }] }, contacts).ok).toBe(false);
    expect(planQuery({ tabla: "contacts", columnas: ["id"], filtros: [{ columna: "id", op: "is", valor: "x" }] }, contacts).ok).toBe(false);
  });

  it("agrupa y calcula", () => {
    const rows = [
      { setter_status: "a", score: 1 },
      { setter_status: "a", score: "3" },
      { setter_status: "b", score: null },
      { setter_status: null, score: 5 },
    ];
    const out = aggregate(rows, ["setter_status"], [{ op: "count" }, { op: "sum", columna: "score" }, { op: "avg", columna: "score" }]);
    expect(out).toEqual([
      { setter_status: "a", count: 2, sum_score: 4, avg_score: 2 },
      { setter_status: "b", count: 1, sum_score: null, avg_score: null },
      { setter_status: null, count: 1, sum_score: 5, avg_score: 5 },
    ]);
    expect(aggregate([], [], [{ op: "count" }])).toEqual([{ count: 0 }]);
  });
});

describe("agrupar por fecha", () => {
  const BA = "America/Argentina/Buenos_Aires"; // UTC-3
  const bookings: TableInfo = {
    schema: "public",
    name: "bookings",
    ref: "bookings",
    description: null,
    columns: [
      { name: "id", format: "uuid" },
      { name: "workspace_id", format: "uuid" },
      { name: "status", format: "text" },
      { name: "created_at", format: "timestamp with time zone" },
      { name: "report_date", format: "date" },
    ].map((c) => ({ ...c, type: "string", required: false, description: null })),
  };

  it("corta el día en la zona pedida, no en UTC", () => {
    // 01:30 UTC del 9/12 = 22:30 del 8/12 en Buenos Aires.
    expect(dateBucketKey("2026-12-09T01:30:00+00:00", "dia", BA)).toBe("2026-12-08");
    expect(dateBucketKey("2026-12-09T01:30:00+00:00", "dia", "UTC")).toBe("2026-12-09");
    expect(dateBucketKey("2026-12-09T01:30:00+00:00", "hora", BA)).toBe("2026-12-08 22:00");
    expect(dateBucketKey("2026-12-09T01:30:00+00:00", "mes", BA)).toBe("2026-12");
  });

  it("semana ISO, de lunes a domingo, también al cambiar de año", () => {
    expect(dateBucketKey("2026-12-07T12:00:00Z", "semana", "UTC")).toBe("2026-W50"); // lunes
    expect(dateBucketKey("2026-12-13T12:00:00Z", "semana", "UTC")).toBe("2026-W50"); // domingo
    expect(dateBucketKey("2027-01-01T12:00:00Z", "semana", "UTC")).toBe("2026-W53");
    expect(dateBucketKey("2024-12-30T12:00:00Z", "semana", "UTC")).toBe("2025-W01");
  });

  it("una fecha civil no se convierte; lo que no es fecha da null", () => {
    expect(dateBucketKey("2026-12-08", "dia", BA, true)).toBe("2026-12-08");
    expect(dateBucketKey(null, "dia", BA)).toBeNull();
    expect(dateBucketKey("no", "dia", BA)).toBeNull();
  });

  it("usa la zona del negocio y rechaza lo que no sirve", () => {
    const ok = planQuery({ tabla: "bookings", agrupar_por_fecha: { columna: "created_at", por: "dia" } }, bookings, BA);
    expect(ok.ok && ok.plan.dateBucket).toMatchObject({ column: "created_at", timeZone: BA, key: "dia_created_at", wallClock: false });
    expect(ok.ok && ok.plan.select).toContain("created_at");
    const own = planQuery({ tabla: "bookings", agrupar_por_fecha: { columna: "created_at", por: "dia", zona: "UTC" } }, bookings, BA);
    expect(own.ok && own.plan.dateBucket?.timeZone).toBe("UTC");
    expect(planQuery({ tabla: "bookings", agrupar_por_fecha: { columna: "status", por: "dia" } }, bookings, BA).ok).toBe(false);
    expect(planQuery({ tabla: "bookings", agrupar_por_fecha: { columna: "created_at", por: "dia", zona: "No/Existe" } }, bookings, BA).ok).toBe(false);
    expect(planQuery({ tabla: "bookings", agrupar_por_fecha: { columna: "report_date", por: "hora" } }, bookings, BA).ok).toBe(false);
    const bad = planQuery({ tabla: "bookings", agrupar_por_fecha: { columna: "created_at", por: "dia" } }, bookings, "No/Existe");
    expect(bad.ok && bad.plan.dateBucket?.timeZone).toBe("UTC");
  });

  it("cuenta por día (y por otra columna), ordenado por fecha", () => {
    const planned = planQuery({ tabla: "bookings", agrupar_por: ["status"], agrupar_por_fecha: { columna: "created_at", por: "dia" } }, bookings, BA);
    if (!planned.ok) throw new Error(planned.error);
    const rows = [
      { status: "scheduled", created_at: "2026-12-09T01:30:00Z" }, // 8/12 en BA
      { status: "scheduled", created_at: "2026-12-08T12:00:00Z" },
      { status: "cancelled", created_at: "2026-12-07T15:00:00Z" },
      { status: "scheduled", created_at: null },
    ];
    expect(aggregate(rows, planned.plan.groupBy, planned.plan.metrics, planned.plan.dateBucket)).toEqual([
      { status: "cancelled", dia_created_at: "2026-12-07", count: 1 },
      { status: "scheduled", dia_created_at: "2026-12-08", count: 2 },
      { status: "scheduled", dia_created_at: null, count: 1 },
    ]);
  });
});

describe("confirmación de lo delicado", () => {
  const subject = { userId: "u1", workspaceId: "w1", action: "contacts#deleteContact", args: [{ id: "c1", b: 2, a: 1 }] };

  it("sirve para lo mismo, con los argumentos en cualquier orden de claves", () => {
    const token = issueConfirmation(subject, 1000);
    expect(checkConfirmation(token, { ...subject, args: [{ a: 1, b: 2, id: "c1" }] }, 2000).ok).toBe(true);
  });

  it("no sirve para otros argumentos, otra acción, otra persona u otro negocio", () => {
    const token = issueConfirmation(subject, 1000);
    expect(checkConfirmation(token, { ...subject, args: [{ id: "c2", a: 1, b: 2 }] }, 2000)).toEqual({ ok: false, reason: "mismatch" });
    expect(checkConfirmation(token, { ...subject, action: "contacts#mergeContacts" }, 2000).ok).toBe(false);
    expect(checkConfirmation(token, { ...subject, userId: "u2" }, 2000).ok).toBe(false);
    expect(checkConfirmation(token, { ...subject, workspaceId: "w2" }, 2000).ok).toBe(false);
  });

  it("vence a los 5 minutos y rechaza basura", () => {
    const token = issueConfirmation(subject, 1000);
    expect(checkConfirmation(token, subject, 1000 + CONFIRM_TTL_MS + 1)).toEqual({ ok: false, reason: "expired" });
    expect(checkConfirmation("hola", subject).ok).toBe(false);
    expect(checkConfirmation(null, subject).ok).toBe(false);
  });

  it("JSON estable", () => {
    expect(stableJson({ b: 1, a: [{ d: 1, c: undefined }] })).toBe('{"a":[{"d":1}],"b":1}');
  });
});

describe("catálogo de acciones", () => {
  it("está al día con lib/actions (node scripts/build-mcp-catalog.mjs)", () => {
    expect(() => execFileSync(process.execPath, ["scripts/build-mcp-catalog.mjs", "--check"], { stdio: "pipe" })).not.toThrow();
  }, 60_000);

  it("no ofrece contraseñas, invitaciones, links públicos ni cambiar el negocio por cookie", () => {
    const ids = allActions().map((a) => a.id);
    for (const banned of ["password-reset#requestPasswordReset", "password-reset#setNewPassword", "account#changeMyPassword", "workspace#switchWorkspace", "team#registerFromInvite", "team#acceptInvite", "email-unsubscribe#confirmUnsubscribe", "mcp-connections#approveMcpAuthorization"]) {
      expect(ids).not.toContain(banned);
    }
  });

  it("toda acción está clasificada y lo que borra, manda, invita o toca roles es delicado", () => {
    for (const a of allActions()) expect(["read", "write", "sensitive"]).toContain(a.kind);
    for (const id of ["roles#patchRole", "team#inviteTeamMember", "whatsapp-group-inbox#sendGroupMessage"]) expect(findAction(id)?.kind).toBe("sensitive");
    // Mandarse una prueba a uno mismo no es delicado (overrides.json).
    for (const a of allActions()) if (/^(delete|remove|send|invite|publish|merge|restore)/i.test(a.name) && !/^sendMyTest/.test(a.name)) expect(a.kind, a.id).toBe("sensitive");
  });

  it("solo ofrece lo que el rol puede intentar", () => {
    const none = visibleFor(() => false);
    expect(none.every((a) => a.permissions.length === 0)).toBe(true);
    expect(visibleFor(() => true).length).toBe(allActions().length);
    expect(searchActions(allActions(), "upload document").some((a) => a.id === "knowledge#uploadDocument")).toBe(true);
  });

  it("las acciones que la ruta del conector puede cargar son exactamente las del catálogo", () => {
    const loaders = readFileSync("lib/mcp/action-loaders.generated.ts", "utf8");
    for (const file of new Set(allActions().map((a) => a.file))) expect(loaders).toContain(`"${file}":`);
  });
});

describe("respuestas", () => {
  it("corta lo enorme con aviso y aguanta lo que no es JSON", () => {
    const big = toJsonText({ x: "a".repeat(200) }, 50);
    expect(big).toContain("respuesta cortada");
    expect(toJsonText({ n: BigInt(3), m: new Map([["a", 1]]) })).toContain('"n": "3"');
  });

  it("traduce un redirect de Next en vez de dar un error de servidor", () => {
    expect(nextNavigationMessage({ digest: "NEXT_REDIRECT;replace;/login;307;" })).toContain("sesión");
    expect(nextNavigationMessage({ digest: "NEXT_REDIRECT;replace;/dashboard?inicio=1;307;" })).toContain("acceso");
    expect(nextNavigationMessage(new Error("x"))).toBeNull();
  });
});
