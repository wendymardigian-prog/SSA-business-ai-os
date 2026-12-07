import { PageHeader } from "@/components/page-header";
import { DashboardSwitcher } from "@/components/dashboards/dashboard-switcher";
import { DashboardPeriodControl } from "@/components/dashboards/dashboard-period-control";
import type { DashboardOption } from "@/lib/dashboards/available";
import type { PeriodFilter } from "@/lib/dashboards/period-filter";
import type { DrawerData, DrawerKey } from "@/lib/dashboards/general/drawers";
import type { GeneralSummary } from "@/lib/dashboards/general/summary";
import { chartFacts, type GeneralFacts, type GeneralPeriod } from "@/lib/dashboards/general/types";
import { DrawerProvider } from "./detail-drawer";
import { FunnelCard } from "./funnel-card";
import { CollectionCards, ResultCards } from "./money-cards";
import { Comparator } from "./comparator";
import { TrendCard } from "./trend-card";
import { SourceTable } from "./source-table";
import { UpdatedAt } from "./updated-at";

/**
 * El dashboard General: compone los bloques. No decide nada; los números
 * salen de `lib/dashboards/general/*`.
 */

const FAILED_LABELS: Record<string, string> = {
  contactos: "los contactos",
  agendas: "las reuniones",
  ventas: "las ventas",
  cobros: "los pagos cobrados",
  cobranza: "los pagos pendientes",
  seguimientos: "los seguimientos",
};

export function GeneralDashboard({
  dashboards,
  filter,
  period,
  summary,
  facts,
  drawers,
  loadedAt,
  scoped,
}: {
  dashboards: DashboardOption[];
  filter: PeriodFilter;
  period: GeneralPeriod;
  summary: GeneralSummary;
  facts: GeneralFacts;
  drawers: Record<DrawerKey, DrawerData>;
  loadedAt: string;
  /** Quien mira tiene un alcance acotado: ve su parte. */
  scoped: boolean;
}) {
  const charts = chartFacts(facts);
  const failed = facts.failed.map((k) => FAILED_LABELS[k] ?? k);

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        route="/dashboard/dashboards/general"
        left={<DashboardSwitcher options={dashboards} />}
        filters={
          <div className="flex items-center gap-3">
            <UpdatedAt at={loadedAt} />
            <DashboardPeriodControl period={filter} defaultPreset="este-mes" />
          </div>
        }
      />
      <DrawerProvider drawers={drawers} kicker={`Embudo · ${period.label}`}>
        <div className="flex-1 space-y-3 overflow-auto bg-muted/30 px-4 py-4 md:px-8 lg:px-12">
          {failed.length > 0 && (
            <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
              No pude leer {failed.join(", ")}. Lo demás está al día; probá de nuevo en un rato.
            </p>
          )}
          {facts.truncated && (
            <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
              Este período tiene muchísimos datos y algunas cuentas se cortaron. Elegí un período más corto para verlas completas.
            </p>
          )}
          {facts.noSalesArea && (
            <p role="status" className="rounded-xl border border-border bg-card p-3 text-sm text-muted-foreground">
              La agenda no tiene un área de Ventas, así que el embudo no tiene reuniones para contar. Se configura en Agenda → Configuración → Áreas.
            </p>
          )}
          {scoped && <p className="text-xs text-muted-foreground">Ves los números de los contactos, reuniones y ventas que tenés a cargo.</p>}

          <FunnelCard summary={summary} period={period} />
          <ResultCards summary={summary} period={period} />
          <CollectionCards summary={summary} period={period} />
          <Comparator facts={charts} fromDay={period.fromDay} toDay={period.toDay} />
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            <TrendCard kind="contactos" facts={charts} fromDay={period.fromDay} toDay={period.toDay} />
            <TrendCard kind="citas" facts={charts} fromDay={period.fromDay} toDay={period.toDay} />
          </div>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            <TrendCard kind="ventas" facts={charts} fromDay={period.fromDay} toDay={period.toDay} />
            <TrendCard kind="facturacion" facts={charts} fromDay={period.fromDay} toDay={period.toDay} />
          </div>
          <SourceTable summary={summary} />
        </div>
      </DrawerProvider>
    </div>
  );
}
