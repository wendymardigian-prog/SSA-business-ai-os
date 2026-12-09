import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { loadWorkspaceAgents } from "./config";
import { serializeToolsForScreen } from "./tools/config";
import { ruleFilterOptions } from "./runs-filters";
import { loadActiveSources, parseRunFilters } from "./runs-query";
import { csvListParam } from "@/lib/url-params";
import { resolvePeriod } from "@/lib/dashboards/period";
import { parsePeriodFilter } from "./ai-dashboard/url-state";
import type { RunFilters, RunsScreenOptions } from "./screen";
import { AI_TASKS } from "@/lib/ai-tasks/catalog";

type Db = SupabaseClient<Database>;

/**
 * Lo que necesitan tanto la pantalla de Corridas como el export a CSV (R1,
 * R3): un solo lugar para no mantener dos copias de "como se arman los
 * filtros y las opciones".
 */
export async function loadRunsScreenInputs(args: {
  workspaceId: string;
  timeZone: string;
  service: Db;
  userClient: Db;
  includeCost: boolean;
  searchParams: URLSearchParams;
  rawParams: Record<string, string | string[] | undefined>;
  /** La pestaña Runs de un agente (Bloque Agentes IA): ese es "el de la pestaña". null en el resto. */
  currentAgentId?: string | null;
  /** La pestaña Runs de una tarea: idem, pero de Origen. null en el resto. */
  currentOrigen?: string | null;
}): Promise<{
  filters: RunFilters;
  dateRange: { from: string | null; to: string | null };
  client: Db;
  agents: Array<{ id: string; name: string }>;
  channels: Array<{ id: string; label: string }>;
  options: RunsScreenOptions;
}> {
  const client = args.includeCost ? args.service : args.userClient;

  const periodFilter = parsePeriodFilter(args.searchParams);
  const dateRange =
    periodFilter.from && periodFilter.to
      ? { from: periodFilter.from, to: periodFilter.to }
      : resolvePeriod(periodFilter.period, new Date(), args.timeZone);

  const [agentConfigs, channelsRes, sources, pricingRes] = await Promise.all([
    loadWorkspaceAgents(args.service, args.workspaceId),
    args.userClient.from("channels").select("id, platform, username, display_name").eq("workspace_id", args.workspaceId),
    loadActiveSources(client, { workspaceId: args.workspaceId, dateRange }),
    args.includeCost ? args.service.from("model_pricing").select("provider, model").eq("workspace_id", args.workspaceId) : null,
  ]);

  const channelsRaw = (channelsRes.data ?? []) as Array<{ id: string; platform: string; username: string | null; display_name: string | null }>;
  const channelLabel = (c: (typeof channelsRaw)[number]) => c.display_name ?? (c.username ? `@${c.username}` : c.platform);
  const channels = channelsRaw.map((c) => ({ id: c.id, label: channelLabel(c) }));

  const tools = serializeToolsForScreen().map((t) => ({ name: t.name, label: t.label }));
  const pricing = pricingRes?.data ?? [];
  const models = [
    ...new Set([...agentConfigs.flatMap((a) => [a.model, a.fallbackModel]), ...pricing.map((p) => p.model)].filter((m): m is string => Boolean(m))),
  ].sort();

  // Las reglas son de UN agente: el filtro de regla aparece solo con un único agente elegido en la URL.
  const agentList = csvListParam(args.rawParams.agente);
  const selectedAgent = agentList.length === 1 ? agentConfigs.find((a) => a.id === agentList[0]) : undefined;
  const ruleList = selectedAgent ? selectedAgent.responseRules.map((r) => ({ id: r.id, name: r.name ?? null })) : [];

  const agents = agentConfigs.map((a) => ({ id: a.id, name: a.name }));

  // "Clasificación al cierre" (Bloque Agentes IA) no tiene `source` propio: se
  // ofrece en Origen solo si su tarea hermana (conversation_summary) tuvo
  // alguna corrida en el período, para no ofrecer un filtro que nunca trae nada.
  const sourcesWithTasks = sources.includes(AI_TASKS.close_classification.source)
    ? [...sources, AI_TASKS.close_classification.id]
    : sources;
  // La tarea de la pestaña siempre es una opción, tenga o no corridas en el
  // período: si no, el <select> queda sin su <option> y el navegador lo
  // muestra como "todos" aunque el filtro (correcto) ya la tenga puesta.
  const sourcesForOptions =
    args.currentOrigen && !sourcesWithTasks.includes(args.currentOrigen) ? [...sourcesWithTasks, args.currentOrigen] : sourcesWithTasks;

  const filters = parseRunFilters(args.rawParams, {
    currentAgentId: args.currentAgentId ?? null,
    agentIds: agents.map((a) => a.id),
    channelIds: channels.map((c) => c.id),
    toolNames: tools.map((t) => t.name),
    models,
    allowCost: args.includeCost,
    ruleIds: ruleList.map((r) => r.id),
    sources: sourcesForOptions,
    currentOrigen: args.currentOrigen ?? null,
  });

  return {
    filters,
    dateRange,
    client,
    agents,
    channels,
    options: { agents, channels, models, tools, sources: sourcesForOptions, rules: ruleFilterOptions(ruleList) },
  };
}
