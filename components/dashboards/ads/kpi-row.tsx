import { Tip } from "@/components/ui/tooltip";
import type { KpiDelta } from "@/lib/dashboards/ads-view";

/**
 * La fila de ocho cifras en una sola tarjeta.
 *
 * Ocho columnas en escritorio y cuatro (dos filas) en tablet y celular. Las
 * separaciones son un borde izquierdo por cifra, no un `divide-x`: con dos
 * filas, `divide-x` pintaria una raya al borde izquierdo de la segunda.
 */

export interface KpiItem {
  key: string;
  label: string;
  value: string;
  /** La linea de abajo ("CTR: 3,2%", "por clic"). */
  sub: string;
  /** Contra el periodo anterior. Null si no hay con que comparar. */
  delta: KpiDelta | null;
  /** Que es esta cifra: se abre al pasar por encima del nombre (y con el teclado). */
  tip?: string;
}

const DELTA_TONE = {
  good: "text-emerald-500",
  bad: "text-red-500",
  neutral: "text-muted-foreground",
} as const;

export function KpiRow({ items }: { items: KpiItem[] }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <div className={`grid grid-cols-4 gap-y-3 ${items.length > 8 ? "lg:grid-cols-9" : "lg:grid-cols-8"}`}>
        {items.map((item) => (
          <div
            key={item.key}
            className="min-w-0 border-l border-border/60 px-2 first:border-l-0 first:pl-0 sm:px-3 [&:nth-child(4n+1)]:border-l-0 [&:nth-child(4n+1)]:pl-0 lg:[&:nth-child(4n+1)]:border-l lg:[&:nth-child(4n+1)]:pl-3 lg:first:border-l-0 lg:first:pl-0"
          >
            <div className="mb-1.5 flex min-w-0">
              <Tip
                side="bottom"
                className="min-w-0"
                content={
                  item.tip ? (
                    <>
                      <span className="mb-1 block font-semibold">{item.label}</span>
                      <span className="block text-muted-foreground">{item.tip}</span>
                    </>
                  ) : null
                }
              >
                <span
                  tabIndex={item.tip ? 0 : undefined}
                  className={`truncate text-[0.5625rem] font-medium uppercase leading-none tracking-normal text-muted-foreground sm:text-[0.625rem] sm:tracking-wider ${item.tip ? "cursor-help underline decoration-dotted decoration-disabled-foreground/40 underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" : ""}`}
                >
                  {item.label}
                </span>
              </Tip>
            </div>
            <Tip asChild content={item.value}>
              <p className="truncate text-base font-bold leading-none text-foreground sm:text-xl">
                {item.value}
              </p>
            </Tip>
            <div className="mt-1.5 flex flex-col items-start gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-1">
              <Tip asChild content={item.sub}>
                <p className="max-w-full truncate text-[0.625rem] text-muted-foreground">
                  {item.sub}
                </p>
              </Tip>
              {item.delta && (
                <span className={`shrink-0 text-[0.625rem] font-medium ${DELTA_TONE[item.delta.tone]}`}>
                  {item.delta.percent >= 0 ? "▲" : "▼"}
                  {Math.abs(item.delta.percent).toFixed(1)}%
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
