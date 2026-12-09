"use client";

import { useViewerTimezone } from "@/components/dashboard-chrome";
import { Fragment, useState } from "react";
import Link from "next/link";
import { Activity, ArrowDown, ArrowUp, ChevronDown, Download, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RunFilters, RunRow, RunsScreenOptions } from "@/lib/agent/screen";
import { RUN_SOURCE_LABELS, RUN_STATUS_LABELS, TRIGGER_LABELS, describeModelError, describeRunDetail } from "@/lib/agent/run-labels";
import { getAiTask } from "@/lib/ai-tasks/catalog";
import { AGENT_FILTER_NONE, countActiveRunFilters, runListParamValue } from "@/lib/agent/runs-query";
import { MultiFilterField } from "@/components/ui/multi-filter-field";
import { RUN_DETAIL_FILTERS } from "@/lib/agent/runs-filters";
import { RUN_SHORTCUTS, isShortcutActive, shortcutParams } from "@/lib/agent/runs-shortcuts";
import { formatDateTime } from "@/components/contacts/ui";
import { EmptyState, FilterSelect, Pagination, formatUsd, useUrlFilters } from "./filters";
import { FilterMenu, MenuGroupLabel } from "@/components/ui/filter-menu";
import { RunDetail, RunStatusBadge } from "./run-detail";
import { ClickableTr } from "@/components/ui/clickable-row";
import { Tip } from "@/components/ui/tooltip";

/**
 * La pantalla global de Corridas (R1-R4): los once filtros de siempre mas
 * origen, en un popover sobre `FilterMenu` (R2), la tabla de doce columnas
 * (R3) con el detalle compartido expandible (R4), y el export a CSV.
 */
export function RunsScreen({
  rows,
  total,
  pageSize,
  filters,
  showCost,
  seesAll,
  canExport = false,
  options,
  currentAgentId = null,
  currentOrigen = null,
}: {
  rows: RunRow[];
  total: number;
  pageSize: number;
  filters: RunFilters;
  showCost: boolean;
  /** Ve las corridas de todo el negocio (`runsSeeAll`). Si no, solo las de sus conversaciones. */
  seesAll: boolean;
  /** `data.export`: sin esto no se ofrece «Exportar CSV» (Equipo y roles, F24). */
  canExport?: boolean;
  options: RunsScreenOptions;
  /** El agente de la pestaña (Bloque Agentes IA): no cuenta como filtro activo. null en la pantalla global. */
  currentAgentId?: string | null;
  /** El origen de la pestaña de una tarea: idem, para "todos" no contar. */
  currentOrigen?: string | null;
}) {
  const timeZone = useViewerTimezone();
  const { pending, setParam, setPage, clearAll, search } = useUrlFilters();
  const activeCount = countActiveRunFilters(filters, currentAgentId, currentOrigen);
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      {!seesAll && (
        <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          Ves solo las corridas de tus conversaciones. Para ver las de todo el negocio hace falta el permiso «Ver los costos de IA».
        </p>
      )}

      {/* Atajos de un clic (R2) */}
      <div className="flex flex-wrap gap-2">
        {RUN_SHORTCUTS.filter((s) => !s.needsCost || showCost).map((s) => {
          const active = isShortcutActive(s.key, { resultado: filters.resultados.length === 1 ? filters.resultados[0] : "", sinPrecio: filters.sinPrecio, masLentas: filters.masLentas, orden: filters.orden });
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => {
                if (active) {
                  // Vuelve a apagarlo: limpia lo que ese atajo puso.
                  if (s.key === "errores" || s.key === "escaladas") setParam("resultado", "");
                  else setParam(Object.keys(shortcutParams(s.key))[0], "");
                } else {
                  for (const [k, v] of Object.entries(shortcutParams(s.key))) setParam(k, v);
                }
              }}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                active ? "border-primary-edge bg-primary/10 text-primary-ink" : "border-border text-muted-foreground hover:bg-accent",
              )}
              aria-pressed={active}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      {/* Filtros, en un solo popover (R2) */}
      <div className="flex flex-wrap items-center gap-2">
        <FilterMenu label="Filtros" value={activeCount > 0 ? activeCount : "todos"} active={activeCount > 0} align="left" menuClassName="topbar:w-[360px] space-y-3 p-3">
          <div className="space-y-3">
            <div>
              <MenuGroupLabel>Agente y canal</MenuGroupLabel>
              <div className="flex flex-col gap-2 px-1">
                <MultiFilterField
                  label="Agente"
                  options={[...options.agents.map((a) => ({ value: a.id, label: a.name })), { value: AGENT_FILTER_NONE, label: "Sin agente (flows, secuencias, indexación)" }]}
                  selected={filters.agentes}
                  onChange={(v) => setParam("agente", runListParamValue(v, currentAgentId))}
                />
                <MultiFilterField label="Canal" options={options.channels.map((c) => ({ value: c.id, label: c.label }))} selected={filters.canales} onChange={(v) => setParam("canal", runListParamValue(v))} />
              </div>
            </div>
            <div>
              <MenuGroupLabel>Qué fue</MenuGroupLabel>
              <div className="flex flex-col gap-2 px-1">
                <MultiFilterField
                  label="Origen"
                  options={options.sources.map((s) => ({ value: s, label: originLabel(s) }))}
                  selected={filters.origenes}
                  onChange={(v) => setParam("origen", runListParamValue(v, currentOrigen))}
                />
                <MultiFilterField
                  label="Resultado"
                  options={Object.entries(RUN_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
                  selected={filters.resultados}
                  onChange={(v) => setParam("resultado", runListParamValue(v))}
                />
                <FilterSelect label="Modelo" value={filters.modelo} onChange={(v) => setParam("modelo", v)} options={options.models.map((m) => ({ value: m, label: m }))} />
                <FilterSelect label="Acción ejecutada" allLabel="cualquiera" value={filters.accion} onChange={(v) => setParam("accion", v)} options={options.tools.map((t) => ({ value: t.name, label: t.label }))} />
                {options.rules.length > 1 && (
                  <FilterSelect label="Regla" allLabel="cualquiera" value={filters.regla} onChange={(v) => setParam("regla", v)} options={options.rules} />
                )}
                <FilterSelect label="Qué pasó" allLabel="cualquier cosa" value={filters.detalle} onChange={(v) => setParam("detalle", v)} options={RUN_DETAIL_FILTERS} />
              </div>
            </div>
            <div>
              <MenuGroupLabel>Contacto</MenuGroupLabel>
              <div className="px-1">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const q = (new FormData(e.currentTarget).get("q") as string) ?? "";
                    setParam("q", q.trim());
                  }}
                >
                  <input name="q" type="search" defaultValue={filters.q} placeholder="Buscar por contacto…" aria-label="Buscar por contacto" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm" />
                </form>
              </div>
            </div>
            {showCost && (
              <div>
                <MenuGroupLabel>Costo</MenuGroupLabel>
                <div className="flex items-center gap-1.5 px-1 text-sm">
                  <input type="number" min={0} step={0.01} placeholder="USD mín" aria-label="Costo mínimo" defaultValue={filters.costoMin ?? ""} onBlur={(e) => setParam("costo_min", e.target.value)} className="w-full rounded-lg border border-input bg-background px-2 py-2 text-sm" />
                  <span className="text-xs text-muted-foreground">a</span>
                  <input type="number" min={0} step={0.01} placeholder="USD máx" aria-label="Costo máximo" defaultValue={filters.costoMax ?? ""} onBlur={(e) => setParam("costo_max", e.target.value)} className="w-full rounded-lg border border-input bg-background px-2 py-2 text-sm" />
                </div>
              </div>
            )}
          </div>
        </FilterMenu>

        {activeCount > 0 && (
          <button type="button" onClick={() => clearAll(["range", "from", "to"])} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <X className="h-3 w-3" />
            {activeCount} filtro{activeCount === 1 ? "" : "s"} activo{activeCount === 1 ? "" : "s"} · Limpiar
          </button>
        )}
        {pending && <span className="text-xs text-muted-foreground">Actualizando…</span>}

        {/*
          R3, arreglado: antes reconstruía la URL a mano con las claves
          internas de RunFilters ("sinPrecio", "costoMin"…), que no son las
          que lee la ruta de export ("sin_precio", "costo_min"…) ni llevaban
          el período (range/from/to). El export siempre traía los últimos 30
          días e ignoraba esos filtros. Ahora manda la URL real.
        */}
        {canExport && (
        <a
          href={`/api/v1/agent-runs/export?${search}`}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-accent"
        >
          <Download className="h-3.5 w-3.5" aria-hidden />
          Exportar CSV
        </a>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-10 w-10" />}
          title="No hay corridas con este filtro"
          text="Las corridas aparecen acá en cuanto un agente, un flow, una secuencia o cualquier otra fuente de IA registre una. Probá ampliar el período o limpiar los filtros."
          filtered={activeCount > 0}
          onClear={() => clearAll(["range", "from", "to"])}
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <SortHeader label="Cuándo" asc="antiguas" desc="recientes" orden={filters.orden} setParam={setParam} />
                  <th className="px-3 py-2 font-medium">Origen</th>
                  <th className="px-3 py-2 font-medium">Disparador</th>
                  <th className="px-3 py-2 font-medium">Contacto</th>
                  <th className="px-3 py-2 font-medium">Canal</th>
                  <th className="px-3 py-2 font-medium">Modelo</th>
                  <th className="px-3 py-2 font-medium">Estado</th>
                  <th className="px-3 py-2 font-medium">Motivo</th>
                  <th className="px-3 py-2 text-right font-medium">Pasos</th>
                  <SortHeader label="Duración" align="right" asc="rapidas" desc="lentas" orden={filters.orden} setParam={setParam} />
                  {showCost && <th className="px-3 py-2 text-right font-medium">Tokens</th>}
                  {showCost && <SortHeader label="Costo" align="right" asc="baratas" desc="caras" orden={filters.orden} setParam={setParam} />}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((run) => {
                  const open = expanded === run.id;
                  const motivo = [...describeRunDetail(run.statusDetail), run.error ? describeModelError(run.error) : null].filter(Boolean)[0] ?? "—";
                  const totalTokens = run.cost ? (run.cost.inputTokens ?? 0) + (run.cost.outputTokens ?? 0) + (run.cost.cachedTokens ?? 0) + (run.cost.embeddingTokens ?? 0) : null;
                  return (
                    <Fragment key={run.id}>
                      <ClickableTr className="hover:bg-accent/30" aria-expanded={open} onOpen={() => setExpanded(open ? null : run.id)}>
                        <td className="whitespace-nowrap px-3 py-2">
                          <span className="inline-flex items-center gap-1.5">
                            <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
                            {formatDateTime(run.createdAt, timeZone)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          {RUN_SOURCE_LABELS[run.source] ?? run.source}
                          {run.source === "agent" && run.agentName ? ` · ${run.agentName}` : ""}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{TRIGGER_LABELS[run.trigger] ?? run.trigger}</td>
                        <td className="whitespace-nowrap px-3 py-2">
                          {run.contactId ? (
                            <span>{run.contactName ?? "Contacto sin nombre"}</span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{run.channelLabel ?? "—"}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{run.model ? `${run.provider}/${run.model}` : "—"}</td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <RunStatusBadge status={run.status} />
                        </td>
                        <Tip asChild content={typeof motivo === "string" ? motivo : null}>
                          <td className="max-w-[220px] truncate px-3 py-2 text-muted-foreground">{motivo}</td>
                        </Tip>
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{run.stepCount}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{run.latencyMs !== null ? `${(run.latencyMs / 1000).toFixed(1)} s` : "—"}</td>
                        {showCost && <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{totalTokens ?? "—"}</td>}
                        {showCost && (
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                            {run.cost?.usd === null ? <span className="text-warn">sin precio</span> : formatUsd(run.cost?.usd)}
                          </td>
                        )}
                      </ClickableTr>
                      {open && (
                        <tr>
                          <td colSpan={showCost ? 12 : 10} className="bg-muted/20 px-4 py-4">
                            <RunDetail run={run} showCost={showCost} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={filters.page} total={total} pageSize={pageSize} onPage={setPage} />
        </>
      )}

      {showCost && rows.some((r) => r.cost && r.cost.usd === null && r.status !== "running") && (
        <p className="rounded-lg border border-warn/40 bg-warn/5 px-3 py-2 text-xs text-warn">
          Alguna corrida no tiene costo calculado: falta el precio de su modelo en la tabla de precios.
        </p>
      )}
    </div>
  );
}

/**
 * Un encabezado de columna ordenable (Bloque Agentes IA): un clic alterna
 * entre el sentido ascendente y descendente de esa columna; un clic desde
 * otra columna u "recientes" arranca por `desc` (el sentido mas util: mas
 * cara, mas lenta, mas reciente primero).
 */
function SortHeader({
  label,
  align,
  asc,
  desc,
  orden,
  setParam,
}: {
  label: string;
  align?: "right";
  asc: string;
  desc: string;
  orden: string;
  setParam: (key: string, value: string) => void;
}) {
  const active = orden === asc || orden === desc;
  const next = orden === desc ? asc : desc;
  return (
    <th
      className={cn("px-3 py-2 font-medium", align === "right" && "text-right")}
      aria-sort={active ? (orden === asc ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => setParam("orden", next)}
        className={cn(
          "inline-flex items-center gap-1 hover:text-foreground",
          align === "right" && "flex-row-reverse",
          active ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {label}
        {active ? (
          orden === asc ? (
            <ArrowUp className="h-3 w-3" aria-hidden />
          ) : (
            <ArrowDown className="h-3 w-3" aria-hidden />
          )
        ) : null}
      </button>
    </th>
  );
}

/**
 * El nombre de un valor de Origen. "close_classification" es un pseudo-valor
 * (no es un `agent_runs.source` real, ver runs-query.ts); su nombre sale del
 * catálogo de tareas, no de RUN_SOURCE_LABELS.
 */
function originLabel(source: string): string {
  return RUN_SOURCE_LABELS[source] ?? getAiTask(source)?.name ?? source;
}
