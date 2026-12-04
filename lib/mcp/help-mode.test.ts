import { describe, expect, it, vi } from "vitest";

/**
 * El modo «solo ayuda» del conector (docs/mcp.md): quien no tiene «Usar el MCP» entra igual, pero el servidor solo
 * registra la lista cerrada de `HELP_MODE_TOOLS`. Si alguien suma una herramienta de datos o de acciones a ese modo,
 * este test falla a propósito. Sin base ni red: el servidor se arma de verdad y se le habla con un cliente MCP en memoria.
 */

vi.mock("server-only", () => ({}));
vi.mock("@/lib/eod/nav-flag", () => ({ eodNavFlag: async () => false })); // @plantilla-quitar(formularios)

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { HELP_MODE_TOOLS, buildMcpServer, type McpEnv } from "./server";
import { HELP_PROMPT_NAMES } from "./tools/help";

function env(keys: string[]): McpEnv {
  return {
    ctx: {
      workspace: { id: "w1", name: "Negocio de prueba", timezone: "UTC" },
      user: { id: "u1", email: "persona@example.com", user_metadata: {} },
      supabase: {},
      role: "member",
      roleId: null,
      permissions: { keys, scopes: {}, channels: { mode: "all" } },
      can: (k: string) => keys.includes(k),
      scope: () => "own",
    } as unknown as McpEnv["ctx"],
    actor: { userId: "u1", workspaceId: "w1" },
    connectionId: "c1",
    clientName: "Prueba",
  };
}

async function connect(mode: "full" | "help", keys: string[] = []) {
  process.env.NEXT_PUBLIC_APP_URL = "https://app.tunegocio.com";
  const server = buildMcpServer(env(keys), mode);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "prueba", version: "1.0.0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  return { server, client };
}

describe("el modo «solo ayuda»", () => {
  it("registra exactamente las herramientas de ayuda: nada de datos ni acciones", async () => {
    const { client } = await connect("help");
    const names = (await client.listTools()).tools.map((t) => t.name).sort();
    expect(names).toEqual([...HELP_MODE_TOOLS].sort());
    for (const forbidden of ["consultar", "sql_owner", "ejecutar_accion", "listar_tablas", "listar_acciones", "enviar_whatsapp"]) {
      expect(names).not.toContain(forbidden);
    }
  });

  it("las instrucciones dicen que es solo ayuda", async () => {
    const { client } = await connect("help");
    expect(client.getInstructions()).toContain("SOLO de ayuda");
  });

  it("el modo completo conserva todo y suma la ayuda", async () => {
    const { client } = await connect("full", ["mcp.usar"]);
    const names = (await client.listTools()).tools.map((t) => t.name);
    for (const n of ["consultar", "sql_owner", "ejecutar_accion", "listar_acciones", "ayuda", "pantallas"]) expect(names).toContain(n);
    expect(client.getInstructions()).toContain("«ayuda» ANTES de responder");
  });

  it("los dos modos ofrecen los atajos (prompts)", async () => {
    for (const mode of ["help", "full"] as const) {
      const { client } = await connect(mode);
      expect((await client.listPrompts()).prompts.map((p) => p.name).sort()).toEqual([...HELP_PROMPT_NAMES].sort());
    }
  });

  it("«ayuda» responde con el manual y el link a la pantalla", async () => {
    const { client } = await connect("help");
    const r = await client.callTool({ name: "ayuda", arguments: { consulta: "cómo se asigna el responsable de un chat" } });
    const text = (r.content as Array<{ text: string }>)[0].text;
    expect(r.isError).toBeFalsy();
    expect(text).toContain("bandeja");
    expect(text).toContain("https://app.tunegocio.com/dashboard/inbox");
  });

  it("«ayuda» sin nada devuelve el índice, con la guía de conexiones y el capítulo del conector", async () => {
    const { client } = await connect("help");
    const r = await client.callTool({ name: "ayuda", arguments: {} });
    const text = (r.content as Array<{ text: string }>)[0].text;
    expect(text).toContain("\"capitulo\": \"conexiones\"");
    expect(text).toContain("\"capitulo\": \"claude-y-otras-ias\"");
  });

  it("«pantallas» solo lista lo que el rol ve", async () => {
    const { client } = await connect("help", ["contacts.view"]);
    const r = await client.callTool({ name: "pantallas", arguments: {} });
    const text = (r.content as Array<{ text: string }>)[0].text;
    expect(text).toContain("/dashboard/contacts");
    expect(text).not.toContain("/dashboard/settings/team");
    expect(text).toContain("/dashboard/cuenta");
  });
});
