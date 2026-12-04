import "server-only";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { GetPromptResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { appUrl } from "@/lib/app-url";
import { eodNavFlag } from "@/lib/eod/nav-flag"; // @plantilla-quitar(formularios)
import { canUseInbox } from "@/lib/inbox/channel-access";
import { loadHelpSources } from "@/lib/manual/load";
import { isModuleEnabled } from "@/lib/services/module"; // @plantilla-quitar(servicios)
import { answerHelp, filterScreens, visibleScreens } from "../help";
import { fail, ok } from "../result";
import type { McpEnv } from "../server";
import { addTool } from "../register";

/**
 * El centro de ayuda del conector (docs/mcp.md): el manual del sistema, la guía de conexiones y las pantallas con su
 * link. Está en los dos modos (también para quien no tiene «Usar el MCP»): no lee ningún dato del negocio, salvo lo
 * que decide qué pantallas ve la persona (sus permisos y los módulos prendidos).
 */

export const HELP_TOOL_NAMES = ["ayuda", "pantallas"] as const;
export const HELP_PROMPT_NAMES = ["ayuda", "hacelo_por_mi", "mostrame_en_pantalla"] as const;

/** Cómo usar la ayuda, corto: va en la descripción de la herramienta porque hay apps que no leen las instrucciones. */
const AYUDA_DESCRIPTION =
  "El centro de ayuda del sistema: el manual (un capítulo por módulo: para qué sirve, cómo se usa, cómo decide por dentro, preguntas frecuentes y qué no hace) y la guía para conectar servicios (WhatsApp, Instagram, Google, email, IA, Claude por MCP). Usala SIEMPRE antes de explicar cómo funciona o cómo se hace algo en el sistema, decí de qué capítulo sale la respuesta y no inventes reglas que no estén. Sin parámetros: el índice. Con «capitulo»: ese capítulo entero. Con «consulta»: las secciones que coinciden. Cada resultado trae el link a sus pantallas: dáselo a la persona para que lo abra, o abrilo vos si tenés un navegador.";

async function screenFlags(env: McpEnv) {
  const { ctx } = env;
  let eod = false;
  try {
    eod = await eodNavFlag(ctx.workspace.id, ctx.user.id); // @plantilla-quitar(formularios)
  } catch {
    eod = false;
  }
  return {
    eod,
    inbox: canUseInbox(ctx.permissions),
    services: isModuleEnabled(ctx.workspace as { services_enabled?: boolean | null }), // @plantilla-quitar(servicios)
  };
}

function userPrompt(text: string): GetPromptResult {
  return { messages: [{ role: "user", content: { type: "text", text } }] };
}

export function registerHelpTools(server: McpServer, env: McpEnv): void {
  const { ctx } = env;

  addTool(
    server,
    "ayuda",
    {
      title: "Ayuda: cómo funciona y cómo se usa el sistema",
      description: AYUDA_DESCRIPTION,
      inputSchema: {
        consulta: z.string().trim().max(300).optional().describe("La pregunta, en palabras de la persona: «cómo se asigna un chat», «por qué un lead no tiene anuncio»."),
        capitulo: z.string().trim().max(80).optional().describe("Un capítulo del índice (por ejemplo «bandeja», «atribucion», «conexiones»)."),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ consulta, capitulo }) => {
      const chapters = loadHelpSources();
      if (chapters.length === 0) return fail("No pude leer el manual del sistema. Probá de nuevo en un rato.");
      const answer = answerHelp(chapters, appUrl(), { consulta, capitulo });
      if (answer.kind === "index") {
        const note =
          answer.motivo === "indice"
            ? "Índice del centro de ayuda. Pedí un capítulo con «capitulo» o buscá con «consulta»."
            : "No encontré eso en el manual. Estos son los capítulos: pedí el que corresponda con «capitulo». Si no está en ninguno, decile a la persona que el manual no lo cubre (no lo inventes).";
        return ok({ capitulos: answer.capitulos }, note);
      }
      return ok(
        { secciones: answer.secciones, pantallas: answer.pantallas },
        `${answer.secciones.length} sección(es)${answer.recortado ? " (recortado: pedí un capítulo puntual para ver más)" : ""}. Citá el capítulo de donde sale la respuesta.`,
      );
    },
  );

  addTool(
    server,
    "pantallas",
    {
      title: "Pantallas del sistema y sus links",
      description:
        "Las pantallas que esta persona puede abrir (según su rol), con el link directo de cada una. Usalo cuando la persona quiera ver algo o hacerlo ella misma, o cuando algo no se pueda hacer por el conector: dale el link y los pasos (de «ayuda»). Si tenés un navegador (por ejemplo Claude in Chrome), podés abrir el link; la persona tiene que haber entrado al sistema en ese navegador.",
      inputSchema: { buscar: z.string().trim().max(80).optional().describe("Palabras del nombre: «bandeja», «agenda», «roles»…") },
      annotations: { readOnlyHint: true },
    },
    async ({ buscar }) => {
      const all = visibleScreens({ baseUrl: appUrl(), can: ctx.can, permissionKeys: ctx.permissions.keys, flags: await screenFlags(env) });
      const found = filterScreens(all, buscar);
      if (found.length === 0) return ok({ pantallas: all }, `Ninguna pantalla coincide con «${buscar}». Estas son todas las que podés abrir.`);
      return ok({ pantallas: found });
    },
  );

  // ─── Prompts: atajos que algunas apps muestran como comandos (por ejemplo, «/» en Claude Code) ────────────────────
  const registerPrompt = server.registerPrompt as unknown as (
    name: string,
    config: { title: string; description: string; argsSchema: Record<string, z.ZodType> },
    cb: (args: Record<string, string | undefined>) => GetPromptResult,
  ) => unknown;

  registerPrompt.call(
    server,
    "ayuda",
    {
      title: "Preguntar cómo funciona algo",
      description: "Una pregunta sobre cómo funciona o cómo se usa el sistema, respondida con el manual.",
      argsSchema: { pregunta: z.string().describe("Qué querés saber") },
    },
    ({ pregunta }) =>
      userPrompt(
        `Pregunta sobre el sistema: ${pregunta ?? ""}\n\nRespondela con la herramienta «ayuda» (buscá con «consulta»; si no alcanza, pedí el capítulo). Explicalo en lenguaje simple, decí de qué capítulo sale y sumá el link a la pantalla. Si el manual no lo dice, decilo: no inventes.`,
      ),
  );

  registerPrompt.call(
    server,
    "hacelo_por_mi",
    {
      title: "Hacelo por mí",
      description: "Pedirle a la IA que haga algo en el sistema, con tus permisos.",
      argsSchema: { tarea: z.string().describe("Qué querés que haga") },
    },
    ({ tarea }) =>
      userPrompt(
        `Quiero que hagas esto en el sistema: ${tarea ?? ""}\n\nHacelo por el conector: primero una herramienta guiada si hay; si no, listar_acciones → describir_accion → ejecutar_accion. Si algo es delicado, mostrame el resumen y esperá mi OK antes de confirmar. Si mi rol no lo permite o el conector no puede, decímelo y dame el link a la pantalla («pantallas») con los pasos («ayuda»).`,
      ),
  );

  registerPrompt.call(
    server,
    "mostrame_en_pantalla",
    {
      title: "Mostrame en pantalla",
      description: "Ver dónde se hace algo: el link a la pantalla y los pasos (o hacerlo en el navegador, si la IA tiene uno).",
      argsSchema: { tarea: z.string().describe("Qué querés ver o hacer") },
    },
    ({ tarea }) =>
      userPrompt(
        `Quiero ver en pantalla cómo se hace esto: ${tarea ?? ""}\n\nBuscá los pasos con «ayuda» y el link con «pantallas». Dame el link y los pasos numerados con los nombres exactos de los botones. Si tenés un navegador (por ejemplo Claude in Chrome), abrí el link y hacelo a la vista; si te pide iniciar sesión, pedime que entre yo (nunca escribas una contraseña), y antes de guardar, enviar o borrar algo, preguntame.`,
      ),
  );
}
