import { NO_SOURCE } from "@/lib/dashboards/general/definitions";
import { money, num, pct } from "@/lib/dashboards/general/format";
import { ratio } from "@/lib/dashboards/general/definitions";
import type { GeneralSummary, SourceRow } from "@/lib/dashboards/general/summary";

/**
 * El embudo por fuente: la primera fuente de cada contacto, con su paso a
 * paso hasta la plata. En el teléfono la tabla se desliza de costado dentro
 * de su caja.
 */

const COLS = "minmax(9rem,1.6fr) repeat(8, minmax(5.5rem,1fr))";
const HEAD = ["Contactos nuevos", "Agendas", "Confirmadas", "% confirmó", "Asistidas", "Show rate", "Ventas", "Cash collected"];

function cells(r: SourceRow, contactsFailed: boolean): string[] {
  return [contactsFailed ? "—" : num(r.contacts), num(r.agendas), num(r.confirmadas), pct(ratio(r.confirmadas, r.agendas)), num(r.asistidas), pct(ratio(r.asistidas, r.confirmadas)), num(r.ventas), money(r.cashCents)];
}

export function SourceTable({ summary: s }: { summary: GeneralSummary }) {
  // Si la base no pudo contar los contactos, la columna dice «—», no 0.
  const contactsFailed = s.contacts.now === null;
  const empty = s.sourceTotal.contacts + s.sourceTotal.agendas + s.sourceTotal.ventas + s.sourceTotal.cashCents === 0;
  const showNoSourceHint = s.noSourceSales.ventas > 0 && s.sourceTotal.ventas > 0 && s.noSourceSales.ventas / s.sourceTotal.ventas >= 0.2;

  return (
    <section aria-labelledby="source-title" className="flex flex-col gap-2.5 rounded-[0.875rem] border border-border bg-card px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="source-title" className="text-base font-semibold">
          Embudo por fuente
        </h2>
        <span className="text-xs text-muted-foreground">Fuente = primera fuente del contacto · agendas en personas</span>
      </div>

      {empty ? (
        <p className="rounded-[0.625rem] border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Todavía no hay contactos ni ventas en este período.</p>
      ) : (
        <div className="overflow-x-auto">
          <div role="table" aria-label="Embudo por fuente" className="min-w-[52rem]">
            <div role="row" className="grid border-b border-border pb-2 text-[0.78125rem] font-medium text-muted-foreground" style={{ gridTemplateColumns: COLS }}>
              <span role="columnheader">Fuente</span>
              {HEAD.map((h) => (
                <span key={h} role="columnheader" className="text-right">
                  {h}
                </span>
              ))}
            </div>
            {s.bySource.map((r) => (
              <div key={r.source} role="row" className="grid py-1 text-[0.84375rem]" style={{ gridTemplateColumns: COLS }}>
                <span role="cell">{r.source}</span>
                {cells(r, contactsFailed).map((c, i) => (
                  <span key={i} role="cell" className="text-right tabular-nums">
                    {c}
                  </span>
                ))}
              </div>
            ))}
            <div role="row" className="grid border-t border-border pt-2 text-[0.84375rem] font-semibold" style={{ gridTemplateColumns: COLS }}>
              <span role="cell">Total</span>
              {cells(s.sourceTotal, contactsFailed).map((c, i) => (
                <span key={i} role="cell" className="text-right tabular-nums">
                  {c}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {showNoSourceHint && (
        <p className="rounded-lg bg-[color-mix(in_oklab,var(--warn)_10%,transparent)] px-3 py-2 text-xs text-[var(--warn)]">
          «{NO_SOURCE}» trae {num(s.noSourceSales.ventas)} ventas y {money(s.noSourceSales.cashCents)}: completar la atribución de esos contactos es lo que más cambia esta tabla.
        </p>
      )}
    </section>
  );
}
