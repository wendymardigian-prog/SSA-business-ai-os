import { describe, it, expect } from "vitest";
import type { FormField } from "./fields";
import { defaultEventParams, endPreviewTabs, moveBranch, newBranch, resultSummary, switchMode } from "./end-editor";
import type { SuccessConfig } from "./success";

const fields = [
  { key: "nombre_completo", type: "short_text", label: "Nombre completo" },
  { key: "correo", type: "email", label: "Email" },
  { key: "telefono", type: "phone", label: "Teléfono" },
  { key: "facturacion", type: "single_select", label: "Facturación", options: ["a", "b"] },
] as unknown as FormField[];

describe("editor de «Después de enviar»", () => {
  it("con un evento vienen name, email, phone y las preguntas que coinciden", () => {
    const params = defaultEventParams(fields, { mode: "create_or_link", update: "fill_empty", map: [{ fieldKey: "correo", target: "contact.email" }] }, { questionKeys: ["facturacion", "otra"] });
    expect(params.map((p) => [p.key, p.value.kind === "var" ? p.value.path : ""])).toEqual([
      ["name", "answer.nombre_completo"],
      ["email", "answer.correo"],
      ["phone", "answer.telefono"],
      ["facturacion", "answer.facturacion"],
    ]);
  });

  it("sin pregunta de ese dato usa el del contacto", () => {
    const params = defaultEventParams([], null, null);
    expect(params.map((p) => (p.value.kind === "var" ? p.value.path : ""))).toEqual(["contact.name", "contact.email", "contact.phone"]);
  });

  it("cambiar de modo conserva lo que se puede y «Según las respuestas» arranca con un camino", () => {
    const msg: SuccessConfig = { mode: "message", title: "Hola" };
    const branches = switchMode(msg, "branches");
    expect(branches.mode).toBe("branches");
    if (branches.mode === "branches") {
      expect(branches.branches).toHaveLength(1);
      expect(branches.fallback).toEqual({ kind: "message", title: "Hola" });
      expect(switchMode(branches, "message")).toEqual({ mode: "message", title: "Hola" });
    }
  });

  it("ordenar arrastrando y pestañas por camino con «Si no se cumple ninguno» al final", () => {
    const a = newBranch(1, () => 0.1);
    const b = { ...newBranch(2, () => 0.2), name: "Media" };
    expect(moveBranch([a, b], 1, 0).map((x) => x.id)).toEqual([b.id, a.id]);
    const tabs = endPreviewTabs({ mode: "branches", branches: [a, b], fallback: { kind: "message" } });
    expect(tabs.map((t) => t.label)).toEqual(["Camino 1", "Camino 2 · Media", "Si no se cumple ninguno"]);
  });

  it("resumen del destino", () => {
    expect(resultSummary({ kind: "page", dest: "url", url: "https://realestaterocket.io/llamada-b", params: [] }, null).text).toBe("Otra página · realestaterocket.io/llamada-b");
    expect(resultSummary({ kind: "page", dest: "event", eventTypeId: "x", params: [] }, new Map()).text).toBe("Agenda · evento apagado o borrado");
  });
});
