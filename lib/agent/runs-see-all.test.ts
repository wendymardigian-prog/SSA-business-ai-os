import { describe, expect, it } from "vitest";
import { runsSeeAll } from "./runs-query";

const viewer = (role: string, keys: string[] = []) => ({ role, can: (k: string) => keys.includes(k) });

describe("runsSeeAll: el aviso de Corridas sale del permiso, no del cargo", () => {
  it("Owner y Admin ven todo (la RLS se lo deja)", () => {
    expect(runsSeeAll(viewer("owner"))).toBe(true);
    expect(runsSeeAll(viewer("admin"))).toBe(true);
  });
  it("un Member con «Ver los costos de IA» ve todo (se lee con servicio)", () => {
    expect(runsSeeAll(viewer("member", ["ai_costs.view"]))).toBe(true);
  });
  it("un Member con «Editar agentes» pero sin costos ve solo lo suyo", () => {
    expect(runsSeeAll(viewer("member", ["agents.edit"]))).toBe(false);
  });
});
