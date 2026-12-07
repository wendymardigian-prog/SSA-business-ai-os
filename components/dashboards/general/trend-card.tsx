"use client";

import { useMemo, useState } from "react";
import { TrendChart } from "@/components/dashboards/chat/trend-chart";
import { GRAINS, type Grain } from "@/lib/dashboards/general/buckets";
import { CITAS_FILTERS, TREND_SEGMENTS, trendData, type TrendKind, type TrendLabels } from "@/lib/dashboards/general/series";
import { money, num } from "@/lib/dashboards/general/format";
import { statusLabel } from "@/lib/scheduling/booking-status";
import type { BookingStatus } from "@/lib/scheduling/types";
import { FINANCING_TYPE_LABELS } from "@/lib/sales/labels";
import type { ChartFacts } from "@/lib/dashboards/general/types";
import { GrainToggle } from "./grain-toggle";

/**
 * Una tendencia (contactos, citas, ventas o facturación) en barras apiladas,
 * con su granularidad y su segmentación. Todo se calcula acá, sobre lo que ya
 * trajo la página.
 */

const TITLES: Record<TrendKind, string> = {
  contactos: "Tendencia de contactos",
  citas: "Tendencia de citas",
  ventas: "Tendencia de ventas",
  facturacion: "Tendencia de facturación",
};

export function TrendCard({ kind, facts, fromDay, toDay }: { kind: TrendKind; facts: ChartFacts; fromDay: string | null; toDay: string }) {
  const [grain, setGrain] = useState<Grain>("week");
  const [segment, setSegment] = useState<string>(TREND_SEGMENTS[kind][0].value);
  const [citasFilter, setCitasFilter] = useState<string>("todas");

  const labels: TrendLabels = useMemo(
    () => ({
      status: (s) => {
        try {
          return statusLabel(s as BookingStatus);
        } catch {
          return s;
        }
      },
      member: (id) => (id ? facts.memberName[id] ?? "Sin asignar" : "Sin asignar"),
      method: (k) => (k ? facts.methodName[k] ?? k : "Sin método"),
      financing: (k) => (k ? FINANCING_TYPE_LABELS[k as keyof typeof FINANCING_TYPE_LABELS] ?? k : "Sin dato"),
    }),
    [facts],
  );

  const data = useMemo(() => trendData(facts, kind, segment, grain, fromDay, toDay, labels, citasFilter), [facts, kind, segment, grain, fromDay, toDay, labels, citasFilter]);
  const unit = GRAINS.find((g) => g.value === grain)?.unit ?? "semana";
  const empty = data.series.every((s) => s.values.every((v) => v === 0));
  const format = (v: number) => (data.money ? money(v * 100) : num(v));

  return (
    <section aria-labelledby={`trend-${kind}`} className="flex min-h-[26rem] flex-col gap-3 rounded-[0.875rem] border border-border bg-card px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={`trend-${kind}`} className="text-base font-semibold">
            {TITLES[kind]}
          </h2>
          <p className="mt-0.5 text-[0.78125rem] text-muted-foreground">Por {unit} · pasá el mouse por cada barra para ver el detalle</p>
        </div>
        <GrainToggle value={grain} onChange={setGrain} />
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Segmentar por
          <select value={segment} onChange={(e) => setSegment(e.target.value)} className="h-9 min-w-[10rem] rounded-lg border border-border bg-background px-2.5 text-[0.8125rem] text-foreground">
            {TREND_SEGMENTS[kind].map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        {kind === "citas" && (
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Mostrar
            <select value={citasFilter} onChange={(e) => setCitasFilter(e.target.value)} className="h-9 min-w-[10rem] rounded-lg border border-border bg-background px-2.5 text-[0.8125rem] text-foreground">
              {CITAS_FILTERS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {empty ? (
        <p className="flex flex-1 items-center justify-center rounded-[0.625rem] border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {kind === "contactos" && facts.contactDaysFailed ? "No se pudieron contar los contactos." : "No hay datos en este rango."}
        </p>
      ) : (
        <TrendChart
          points={data.window.rows.map((r) => ({ bucket: r.label, label: r.title }))}
          series={data.series.map((s) => ({ key: s.key, label: s.label, color: s.color, points: s.values.map((v, i) => ({ bucket: data.window.rows[i].label, value: v })) }))}
          mode={data.series.length > 1 ? "stack" : "single"}
          formatValue={format}
          ariaLabel={`${TITLES[kind]} por ${unit}`}
        />
      )}
    </section>
  );
}
