import { requirePermission } from "@/lib/auth/guards";
import { availableDashboards } from "@/lib/dashboards/available";
import { readDashboardPeriod, resolveDashboardPeriod } from "@/lib/dashboards/period-filter";
import { generalPeriod } from "@/lib/dashboards/general/period";
import { loadGeneralFacts } from "@/lib/dashboards/general/load";
import { computeSummary } from "@/lib/dashboards/general/summary";
import { buildAllDrawers } from "@/lib/dashboards/general/drawers";
import { hostNames } from "@/lib/scheduling/data/bookings";
import { workspaceMethods } from "@/lib/sales/workspace-methods";
import { resolveViewerTimezone } from "@/lib/user-timezone";
import { GeneralDashboard } from "@/components/dashboards/general/general-dashboard";

export const dynamic = "force-dynamic";

/**
 * El dashboard General: el embudo del negocio de punta a punta (contactos,
 * agendas, confirmadas, asistidas y cierres), la plata y la cobranza.
 *
 * Lee con la sesión (la RLS de cada tabla decide qué cuenta para quien mira),
 * calcula con reglas puras (`lib/dashboards/general/*`) y le pasa al navegador
 * los datos ya chicos: los gráficos cambian de día a mes sin volver acá.
 */
export default async function GeneralDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requirePermission("dashboards.general.view");
  const { workspace, supabase } = ctx;
  const dashboards = availableDashboards(ctx.can);
  const sp = await searchParams;

  const filter = readDashboardPeriod(sp, "este-mes");
  const now = new Date();
  const [tz, members] = await Promise.all([resolveViewerTimezone(workspace.timezone), hostNames(workspace.id)]);
  const range = resolveDashboardPeriod(filter, now, tz);
  const period = generalPeriod(filter.period, Boolean(filter.from && filter.to), range, now, tz);

  const methodName = Object.fromEntries(workspaceMethods(workspace).configs.map((m) => [m.key, m.name]));
  const memberName = Object.fromEntries(members);

  const facts = await loadGeneralFacts(supabase, { workspaceId: workspace.id, period, tz, memberName, methodName });
  const summary = computeSummary(facts, period);
  const access = {
    contacts: true,
    agenda: ctx.can("scheduling.use") || ctx.can("bookings.view"),
    sales: ctx.can("sales.view"),
  };
  const drawers = buildAllDrawers(summary, facts, period, access);

  return (
    <GeneralDashboard
      dashboards={dashboards}
      filter={filter}
      period={period}
      summary={summary}
      facts={facts}
      drawers={drawers}
      loadedAt={now.toISOString()}
      scoped={ctx.role === "member"}
    />
  );
}
