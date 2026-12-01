import { cn } from "@/lib/utils";
import { formatPercent } from "@/lib/forms/metrics";
import { funnelHasData, type FunnelRow } from "@/lib/forms/question-funnel";

/**
 * «Por pregunta» (00541): cuántas visitas vieron cada pregunta, cuántas la completaron y cuánto se perdió contra la
 * anterior. Una lista (no una tabla): se lee igual en el celular. Las cuentas son de las visitas desde que existe esta
 * medición; lo de antes no se puede reconstruir.
 */
export function QuestionFunnel({ rows }: { rows: FunnelRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.views));
  return (
    <section className="rounded-xl border border-border bg-card p-4" aria-labelledby="por-pregunta">
      <h2 id="por-pregunta" className="text-sm font-semibold">
        Por pregunta
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Vista: la pregunta apareció en pantalla. Completada: la persona la respondió. Abandono: cuántos de los que completaron la pregunta anterior no
        completaron esta.
      </p>
      {!funnelHasData(rows) ? (
        <p className="mt-4 rounded-lg border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
          Todavía no hay visitas medidas en este período. Se cuentan desde que se activó esta medición.
        </p>
      ) : (
        <ol className="mt-4 space-y-3">
          {rows.map((row, index) => (
            <li key={row.key} className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
                <span className="min-w-0 font-medium">
                  <span className="text-muted-foreground">{index + 1}.</span> {row.label}
                  {!row.required && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(opcional)</span>}
                </span>
                <span className="flex gap-3 text-xs tabular-nums text-muted-foreground">
                  <span>
                    <span className="font-medium text-foreground">{row.views}</span> vistas
                  </span>
                  <span>
                    <span className="font-medium text-foreground">{row.completed}</span> completadas ({row.completionRate === null ? "—" : formatPercent(row.completionRate, 0)})
                  </span>
                  <span className={cn(row.dropVsPrevious !== null && row.dropVsPrevious >= 0.2 && "font-medium text-destructive")}>
                    Abandono: {row.dropVsPrevious === null ? "—" : formatPercent(row.dropVsPrevious, 0)}
                  </span>
                </span>
              </div>
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <div className="absolute inset-y-0 left-0 rounded-full bg-primary/30" style={{ width: `${(row.views / max) * 100}%` }} />
                <div className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${(row.completed / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
