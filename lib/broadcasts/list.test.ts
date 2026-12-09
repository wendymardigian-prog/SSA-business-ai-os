import { describe, expect, it } from "vitest";
import { canDeleteBroadcast, canEditBroadcastMessage, canReopenBroadcast, parseStatusFilters, STATUS_FILTERS, statusFilterParam, statusFiltersParam } from "./list";
import { BROADCAST_STATUS } from "./status";

describe("parseStatusFilters", () => {
  it("lee cada estado (un link viejo con uno solo) y vuelve con la misma palabra", () => {
    for (const f of STATUS_FILTERS) {
      expect(parseStatusFilters(f.param)).toEqual([f.status]);
      expect(statusFilterParam(f.status)).toBe(f.param);
      expect(statusFiltersParam([f.status])).toBe(f.param);
    }
  });

  it("varios estados: con comas o repetidos, en el orden de las píldoras", () => {
    expect(parseStatusFilters("programado,borrador")).toEqual(["draft", "scheduled"]);
    expect(parseStatusFilters(["pausado", "enviando"])).toEqual(["sending", "paused"]);
    expect(statusFiltersParam(["paused", "draft"])).toBe("borrador,pausado");
    expect(parseStatusFilters(statusFiltersParam(["paused", "draft"]) ?? undefined)).toEqual(["draft", "paused"]);
  });

  it("todo lo que no conoce se descarta; sin nada es Todos", () => {
    expect(parseStatusFilters(undefined)).toEqual([]);
    expect(parseStatusFilters("")).toEqual([]);
    expect(parseStatusFilters("draft")).toEqual([]);
    expect(parseStatusFilters("cualquiera,terminado")).toEqual(["completed"]);
    expect(statusFiltersParam([])).toBeNull();
  });

  it("cubre todos los estados de un broadcast", () => {
    expect(STATUS_FILTERS.map((f) => f.status).sort()).toEqual(Object.keys(BROADCAST_STATUS).sort());
  });
});

describe("canDeleteBroadcast", () => {
  it("se ofrece si nunca salió nada y no se está enviando", () => {
    for (const status of ["draft", "scheduled", "paused", "cancelled", "completed"] as const) {
      expect(canDeleteBroadcast({ status, sent: 0, failed: 0 })).toBe(true);
    }
  });

  it("no se ofrece mientras se envía", () => {
    expect(canDeleteBroadcast({ status: "sending", sent: 0, failed: 0 })).toBe(false);
  });

  it("no se ofrece si salió o falló alguno", () => {
    expect(canDeleteBroadcast({ status: "cancelled", sent: 3, failed: 0 })).toBe(false);
    expect(canDeleteBroadcast({ status: "paused", sent: 0, failed: 1 })).toBe(false);
  });
});

describe("canReopenBroadcast", () => {
  it("se ofrece en un programado o pausado que nunca mandó nada", () => {
    expect(canReopenBroadcast({ status: "scheduled", sent: 0, failed: 0 })).toBe(true);
    expect(canReopenBroadcast({ status: "paused", sent: 0, failed: 0 })).toBe(true);
  });

  it("no se ofrece si ya salió o falló alguno", () => {
    expect(canReopenBroadcast({ status: "paused", sent: 2, failed: 0 })).toBe(false);
    expect(canReopenBroadcast({ status: "paused", sent: 0, failed: 1 })).toBe(false);
  });

  it("no se ofrece en un borrador, uno enviándose, terminado o cancelado", () => {
    for (const status of ["draft", "sending", "completed", "cancelled"] as const) {
      expect(canReopenBroadcast({ status, sent: 0, failed: 0 })).toBe(false);
    }
  });
});

describe("canEditBroadcastMessage", () => {
  it("solo en programado o pausado", () => {
    expect(canEditBroadcastMessage("scheduled")).toBe(true);
    expect(canEditBroadcastMessage("paused")).toBe(true);
    for (const status of ["draft", "sending", "completed", "cancelled"] as const) expect(canEditBroadcastMessage(status)).toBe(false);
  });
});
