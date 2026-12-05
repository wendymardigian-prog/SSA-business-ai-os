import { describe, it, expect } from "vitest";
import { duplicateNodes, TASK_KEY_NOTICE, type DupEdge, type DupNode } from "./canvas-duplicate";

function ids() {
  let n = 0;
  let p = 0;
  return { newNodeId: () => `copy_${++n}`, newPathId: (taken: Iterable<string>) => { const used = new Set(taken); let id; do { id = `p_new${String(++p).padStart(3, "0")}`; } while (used.has(id)); return id; } };
}

const trigger: DupNode = { id: "t", type: "trigger", position: { x: 0, y: 0 }, data: { triggerType: "service_started" } };
const msg: DupNode = { id: "m", type: "sendMessage", position: { x: 0, y: 100 }, data: { messages: [{ text: "Hola" }] } };
const branch: DupNode = {
  id: "b",
  type: "branch",
  position: { x: 0, y: 200 },
  data: { paths: [{ id: "p_aaaaaa", label: "Lite", logic: "and", conditions: [] }, { id: "p_bbbbbb", label: "6 meses", logic: "and", conditions: [] }] },
};
const mailA: DupNode = { id: "ea", type: "action", position: { x: -100, y: 300 }, data: { actionType: "send_email" } };
const mailB: DupNode = { id: "eb", type: "action", position: { x: 100, y: 300 }, data: { actionType: "send_email" } };
const edges: DupEdge[] = [
  { id: "e1", source: "t", target: "m" },
  { id: "e2", source: "m", target: "b" },
  { id: "e3", source: "b", target: "ea", sourceHandle: "p_aaaaaa" },
  { id: "e4", source: "b", target: "eb", sourceHandle: "p_bbbbbb" },
];
const all = [trigger, msg, branch, mailA, mailB];

describe("duplicateNodes", () => {
  it("un paso: id nuevo, corrido, datos clonados y sin flechas", () => {
    const out = duplicateNodes(all, edges, ["m"], ids());
    expect(out.nodes).toHaveLength(1);
    expect(out.nodes[0]).toMatchObject({ id: "copy_1", type: "sendMessage", position: { x: 48, y: 148 } });
    expect(out.edges).toEqual([]);
    (out.nodes[0].data as { messages: Array<{ text: string }> }).messages[0].text = "cambiado";
    expect((msg.data as { messages: Array<{ text: string }> }).messages[0].text).toBe("Hola");
  });

  it("el disparador nunca se duplica", () => {
    const out = duplicateNodes(all, edges, ["t"], ids());
    expect(out.nodes).toEqual([]);
    expect(out.newIds).toEqual([]);
  });

  it("varios: se copian las flechas entre ellos, con los caminos del Condiciones remapeados", () => {
    const out = duplicateNodes(all, edges, ["t", "b", "ea", "eb"], ids());
    expect(out.nodes.map((n) => n.id)).toEqual(["copy_1", "copy_2", "copy_3"]);
    const paths = (out.nodes[0].data as { paths: Array<{ id: string; label: string }> }).paths;
    expect(paths.map((p) => p.label)).toEqual(["Lite", "6 meses"]);
    expect(paths.map((p) => p.id)).not.toContain("p_aaaaaa");
    expect(out.edges.map((e) => [e.source, e.sourceHandle, e.target])).toEqual([
      ["copy_1", paths[0].id, "copy_2"],
      ["copy_1", paths[1].id, "copy_3"],
    ]);
    // Ninguna flecha hacia lo que no se copió (el mensaje de antes ni el disparador).
    expect(out.edges.some((e) => e.source === "m" || e.target === "m")).toBe(false);
    // Los ids de flecha no chocan con los originales.
    expect(out.edges.map((e) => e.id).some((id) => edges.some((e) => e.id === id))).toBe(false);
  });

  it("«Crear tarea» con clave: la copia sale sin clave y avisa; sin clave, sin aviso", () => {
    const task: DupNode = { id: "k", type: "action", position: { x: 0, y: 0 }, data: { actionType: "create_task", title: "Llamar", sourceKey: "svc:{{service.id}}" } };
    const out = duplicateNodes([task], [], ["k"], ids());
    expect(out.nodes[0].data).toEqual({ actionType: "create_task", title: "Llamar" });
    expect(out.notices).toEqual([TASK_KEY_NOTICE]);
    expect((task.data as { sourceKey: string }).sourceKey).toBe("svc:{{service.id}}");
    const plain = duplicateNodes([{ ...task, data: { actionType: "create_task", title: "x" } }], [], ["k"], ids());
    expect(plain.notices).toEqual([]);
  });
});
