"use client";

import { useMemo, useState } from "react";
import { GRAINS, type Grain } from "@/lib/dashboards/general/buckets";
import { COMPARATOR_METRICS, bucketRows, findMetric, formatMetric, niceMax } from "@/lib/dashboards/general/series";
import type { ChartFacts } from "@/lib/dashboards/general/types";
import { GrainToggle } from "./grain-toggle";

/**
 * El comparador en el tiempo: una métrica en barras (eje izquierdo) y otra en
 * línea (eje derecho), por día, semana o mes. Pasando el mouse (o con el
 * foco) por cada período se ve la cuenta de los dos valores.
 */

const BAR = "var(--primary)";
const LINE = "var(--src-flow)";

export function Comparator({ facts, fromDay, toDay }: { facts: ChartFacts; fromDay: string | null; toDay: string }) {
  const [grain, setGrain] = useState<Grain>("week");
  const [barKey, setBarKey] = useState("agendas");
  const [lineKey, setLineKey] = useState("show");
  const [hover, setHover] = useState<number | null>(null);

  const win = useMemo(() => bucketRows(facts, grain, fromDay, toDay), [facts, grain, fromDay, toDay]);
  const B = findMetric(barKey);
  const L = findMetric(lineKey);
  const bars = win.rows.map((r) => B.of(r));
  const line = win.rows.map((r) => L.of(r));
  const bMax = niceMax(Math.max(0, ...bars.map((x) => x.value ?? 0)), B.unit);
  const lMax = niceMax(Math.max(0, ...line.map((x) => x.value ?? 0)), L.unit);
  const len = win.rows.length;

  const points = line
    .map((l, i) => (l.value === null ? null : `${(((i + 0.5) / len) * 1000).toFixed(1)},${(100 - Math.min(l.value / lMax, 1) * 100).toFixed(1)}`))
    .filter((p): p is string => p !== null);
  const every = len > 16 ? Math.ceil(len / 12) : 1;
  const unit = GRAINS.find((g) => g.value === grain)?.unit ?? "semana";
  const note = grain === "day" ? (win.capped ? "Día: los últimos 92 días" : "Día: el período elegido") : grain === "week" ? "Semana: últimas 13 (lunes a domingo)" : "Mes: últimos 6";

  return (
    <section aria-labelledby="comp-title" className="flex flex-col gap-4 rounded-[0.875rem] border border-border bg-card px-4 py-5 sm:px-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="comp-title" className="text-[1.0625rem] font-semibold">
            Comparador en el tiempo
          </h2>
          <p className="mt-1 text-[0.8125rem] text-muted-foreground">Elegí una métrica para las barras y otra para la línea. Pasá el mouse sobre cada período para ver la cuenta.</p>
        </div>
        <GrainToggle value={grain} onChange={setGrain} />
      </div>

      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="h-3 w-3 rounded-[3px]" style={{ background: BAR }} />
            Barras · eje izquierdo
          </span>
          <select value={barKey} onChange={(e) => setBarKey(e.target.value)} className="h-9 min-w-[15.5rem] rounded-lg border border-border bg-background px-2.5 text-[0.8125rem] text-foreground">
            {COMPARATOR_METRICS.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="h-[3px] w-3.5 rounded-sm" style={{ background: LINE }} />
            Línea · eje derecho
          </span>
          <select value={lineKey} onChange={(e) => setLineKey(e.target.value)} className="h-9 min-w-[15.5rem] rounded-lg border border-border bg-background px-2.5 text-[0.8125rem] text-foreground">
            {COMPARATOR_METRICS.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-muted-foreground sm:ml-auto">{note}</p>
      </div>

      <div className="flex h-72 min-h-0 gap-2 sm:gap-2.5">
        <Axis ticks={[formatMetric(B.unit, bMax), formatMetric(B.unit, bMax / 2), formatMetric(B.unit, 0)]} align="right" color={BAR} />
        <div className="relative mb-6 min-w-0 flex-1">
          <div className="absolute inset-x-0 top-0 border-t border-dashed border-border" />
          <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-border" />
          <div className="absolute inset-x-0 bottom-0 border-t border-muted-foreground/50" />
          {win.rows.map((r, i) => {
            const b = bars[i];
            const l = line[i];
            const h = `${(Math.min((b.value ?? 0) / bMax, 1) * 100).toFixed(2)}%`;
            return (
              <div
                key={r.key}
                className="absolute inset-y-0 outline-none hover:bg-primary/5 focus-visible:bg-primary/10"
                style={{ left: `${((i / len) * 100).toFixed(3)}%`, width: `${(100 / len).toFixed(3)}%` }}
                tabIndex={0}
                role="img"
                aria-label={`${r.title}: ${B.label} ${formatMetric(B.unit, b.value)}; ${L.label} ${formatMetric(L.unit, l.value)}`}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover((x) => (x === i ? null : x))}
                onFocus={() => setHover(i)}
                onBlur={() => setHover((x) => (x === i ? null : x))}
              >
                <div className="absolute inset-x-[18%] bottom-0 rounded-t" style={{ height: h, background: BAR, opacity: r.partial ? 0.45 : 1 }} />
                {i % every === 0 && <div className="absolute -inset-x-5 top-full mt-1.5 whitespace-nowrap text-center text-[0.6875rem] text-muted-foreground">{r.label}</div>}
              </div>
            );
          })}
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            <polyline points={points.join(" ")} fill="none" stroke={LINE} strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </svg>
          {line.map((l, i) =>
            l.value === null ? null : (
              <div
                key={i}
                aria-hidden
                className="pointer-events-none absolute h-[9px] w-[9px] -translate-x-1/2 translate-y-1/2 rounded-full border-[2.5px] bg-card"
                style={{ borderColor: LINE, left: `${(((i + 0.5) / len) * 100).toFixed(3)}%`, bottom: `${(Math.min(l.value / lMax, 1) * 100).toFixed(2)}%` }}
              />
            ),
          )}
          {hover !== null && win.rows[hover] && (
            <div
              role="status"
              className="pointer-events-none absolute top-0 z-30 w-64 rounded-[0.625rem] bg-zinc-900 px-3.5 py-3 text-xs leading-relaxed text-zinc-100 shadow-xl dark:bg-zinc-800"
              style={hover < len / 2 ? { left: `${(((hover + 0.6) / len) * 100).toFixed(2)}%` } : { right: `${(((len - hover - 0.4) / len) * 100).toFixed(2)}%` }}
            >
              <p className="mb-1.5 font-semibold text-white">{win.rows[hover].title}</p>
              <p>
                <span className="text-zinc-400">{B.label}:</span> <b>{formatMetric(B.unit, bars[hover].value)}</b>
              </p>
              <p className="font-mono text-[0.71875rem] text-amber-200">{bars[hover].calc}</p>
              <p className="mt-1.5">
                <span className="text-zinc-400">{L.label}:</span> <b>{formatMetric(L.unit, line[hover].value)}</b>
              </p>
              <p className="font-mono text-[0.71875rem] text-amber-200">{line[hover].calc}</p>
            </div>
          )}
        </div>
        <Axis ticks={[formatMetric(L.unit, lMax), formatMetric(L.unit, lMax / 2), formatMetric(L.unit, 0)]} align="left" color={LINE} />
      </div>
      <p className="sr-only">Granularidad: por {unit}.</p>
    </section>
  );
}

function Axis({ ticks, align, color }: { ticks: [string, string, string] | string[]; align: "left" | "right"; color: string }) {
  const pos = align === "right" ? "right-0" : "left-0";
  return (
    <div className="relative mb-6 w-12 shrink-0 text-[0.6875rem] font-medium sm:w-14" style={{ color }} aria-hidden>
      <span className={`absolute ${pos} top-0 -translate-y-1/2`}>{ticks[0]}</span>
      <span className={`absolute ${pos} top-1/2 -translate-y-1/2`}>{ticks[1]}</span>
      <span className={`absolute ${pos} bottom-0 translate-y-1/2`}>{ticks[2]}</span>
    </div>
  );
}
