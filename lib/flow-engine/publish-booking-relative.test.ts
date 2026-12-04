/**
 * Publicar un recordatorio relativo a una reunion («24 h antes») agenda los avisos de las reuniones que ya existen,
 * igual que prenderlo desde la Agenda. Otro disparador no los toca.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb } from "@/lib/agent/testing/memory-db";

const backfill = vi.fn(async (_db: unknown, _workspaceId: string) => 0);
vi.mock("@/lib/scheduling/automation/relative", () => ({ backfillRelativeJobs: (db: unknown, ws: string) => backfill(db, ws) }));

const { publishFlow } = await import("./publish");

const WS = "ws-1";

function world(triggerData: Record<string, unknown>) {
  return memoryDb({
    flows: [
      {
        id: "flow-1",
        workspace_id: WS,
        name: "Recordatorio",
        status: "draft",
        version: 0,
        nodes: [
          { id: "t", type: "trigger", data: triggerData },
          { id: "n", type: "delay", data: { duration: 5, unit: "minutes" } },
        ],
        edges: [{ id: "e", source: "t", target: "n" }],
        viewport: null,
      },
    ],
    workspaces: [{ id: WS, timezone: "America/Costa_Rica" }],
    flow_versions: [],
    triggers: [],
    scheduled_jobs: [],
    integration_configs: [],
    channels: [],
  });
}

const publish = (db: ReturnType<typeof memoryDb>) =>
  publishFlow({ db: db.client, userId: "u-1", workspaceId: WS, flowId: "flow-1", getServiceClient: async () => db.client });

describe("publicar un recordatorio de agenda", () => {
  beforeEach(() => backfill.mockClear());

  it("«antes de la reunión»: agenda los avisos de lo ya agendado", async () => {
    const db = world({ triggerType: "booking_before_start", offset_minutes: 60 });
    const res = await publish(db);
    expect(res.ok).toBe(true);
    expect(backfill).toHaveBeenCalledTimes(1);
    expect(backfill.mock.calls[0]?.[1]).toBe(WS);
  });

  it("un disparador que no es relativo no toca los avisos", async () => {
    const db = world({ triggerType: "booking_created" });
    const res = await publish(db);
    expect(res.ok).toBe(true);
    expect(backfill).not.toHaveBeenCalled();
  });

  it("si agendar falla, la publicacion igual sale bien", async () => {
    backfill.mockRejectedValueOnce(new Error("caida"));
    const db = world({ triggerType: "booking_before_start", offset_minutes: 60 });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await publish(db);
    spy.mockRestore();
    expect(res.ok).toBe(true);
  });
});
