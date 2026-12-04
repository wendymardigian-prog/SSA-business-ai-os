"use client";

import { useMemo } from "react";
import { DataTable, type DataColumn } from "@/components/ui/data-table/data-table";
import { useTablePrefs } from "@/components/ui/data-table/use-table-prefs";
import { NO_LABEL_KEY, groupsOverlap, type LabelGroup } from "@/lib/catalog/variant-labels";
import { formatMoney } from "@/lib/shared/format";

export interface LabelGroupColumn<T> {
  key: string;
  label: string;
  value: (totals: T) => number | null;
  tone?: string;
}

const money = (value: number | null) => (value === null ? "—" : formatMoney(value));

/**
 * El resumen por etiqueta de variante (00546), arriba de la tabla de Ventas o de Pagos: una fila por etiqueta y
 * «Sin etiqueta» al final. Tocar una etiqueta filtra la tabla por ella. Una venta con varias etiquetas cuenta en cada
 * una: entonces la suma de las filas pasa el total y se avisa (el total real es el del pie de la tabla de abajo).
 */
export function LabelGroups<T>({
  tableKey,
  groups,
  total,
  noun,
  columns,
  onPick,
  truncated,
}: {
  tableKey: string;
  groups: ReadonlyArray<LabelGroup<T>>;
  /** Cuántas ventas (o pagos) hay en el filtro: para saber si alguna cayó en más de un grupo. */
  total: number;
  /** Singular y plural de lo que se cuenta («venta», «ventas»). */
  noun: [string, string];
  columns: ReadonlyArray<LabelGroupColumn<T>>;
  onPick: (label: string) => void;
  truncated?: boolean;
}) {
  const metas = useMemo<DataColumn<LabelGroup<T>>[]>(
    () => [
      {
        key: "label",
        label: "Etiqueta",
        hideable: false,
        defaultWidth: 220,
        render: (g) => (g.key === NO_LABEL_KEY ? <span className="text-muted-foreground">{g.name}</span> : <span className="font-medium">{g.name}</span>),
      },
      { key: "count", label: noun[1][0].toUpperCase() + noun[1].slice(1), align: "right", defaultWidth: 110, render: (g) => g.count.toLocaleString("es-AR") },
      ...columns.map(
        (c): DataColumn<LabelGroup<T>> => ({
          key: c.key,
          label: c.label,
          align: "right",
          defaultWidth: 140,
          cellClassName: c.tone,
          render: (g) => money(c.value(g.totals)),
        }),
      ),
    ],
    [columns, noun],
  );
  const state = useTablePrefs(tableKey, "base", metas, null);

  if (groups.length === 0) return null;
  const overlap = groupsOverlap(groups, total);
  const onlyUnlabeled = groups.every((g) => g.key === NO_LABEL_KEY);

  return (
    <section aria-label="Resumen por etiqueta" className="mb-4">
      <DataTable
        columns={metas}
        rows={groups}
        rowKey={(g) => g.key}
        state={state}
        caption="Resumen por etiqueta"
        onRowClick={(g) => {
          if (g.key !== NO_LABEL_KEY) onPick(g.name);
        }}
      />
      <p className="mt-1 text-[11px] text-muted-foreground">
        {overlap
          ? `Cada ${noun[0]} con varias etiquetas cuenta en cada una: la suma de las filas pasa el total (${total.toLocaleString("es-AR")} ${total === 1 ? noun[0] : noun[1]}).`
          : onlyUnlabeled
            ? "Ninguna variante tiene etiquetas todavía: se ponen en Ajustes → Productos, en cada variante."
            : "Tocá una etiqueta para ver solo esas."}
        {truncated ? " El resumen cuenta las primeras 20.000." : ""}
      </p>
    </section>
  );
}
