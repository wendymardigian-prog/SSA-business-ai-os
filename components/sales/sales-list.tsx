"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, SlidersHorizontal, X } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { FilterMenu, MenuGroupLabel } from "@/components/ui/filter-menu";
import { ColumnsMenu } from "@/components/ui/data-table/columns-menu";
import { DataTable, type DataColumn } from "@/components/ui/data-table/data-table";
import { useTablePrefs } from "@/components/ui/data-table/use-table-prefs";
import { ViewsMenu } from "@/components/ui/data-table/views-menu";
import { ChannelChip } from "@/components/shared/channel-chip";
import { BulkDeleteButton } from "@/components/trash/bulk-delete-button";
import { SearchPicker } from "@/components/sales/search-picker";
import { PendingBreakdown } from "@/components/sales/pending-breakdown";
import { SaleWizard } from "@/components/sales/wizard/sale-wizard";
import { searchPiecesForSale, type PieceOption } from "@/lib/actions/sales-attribution";
import { SalesViewToggle } from "@/components/sales/sales-view-toggle";
import type { WizardConfig } from "@/components/sales/wizard/types";
import { CHANNELS, CHANNEL_LABELS, MEDIUMS, MEDIUM_LABELS, SOURCES, SOURCE_LABELS } from "@/lib/contacts/taxonomy";
import { formatMoney } from "@/lib/shared/format";
import { ATTRIBUTION_TYPE_LABELS, SALE_STATUS_LABELS, SALE_STATUSES, type SaleStatus } from "@/lib/sales/labels";
import { PILLS, PILL_LABELS, countActiveSalesFilters, parseSalesFilters, salesFiltersToParams, scopeChip, type Pill, type SaleListRow, type SalesFilters } from "@/lib/sales/list";
import { saleStatusClasses } from "@/lib/sales/status-colors";
import { MODULE_CELL_TONE_CLASS, type ModuleColumn } from "@/lib/sales/module-columns";
import { SALES_COLUMN_METAS, SALES_TABLE_KEY, moduleColumnMeta } from "@/lib/sales/columns";
import type { SalesTotals } from "@/lib/sales/sales-totals";
import { isColumnVisible, type TablePrefs } from "@/lib/ui/data-table/prefs";
import { keepVisible } from "@/lib/ui/data-table/selection";
import { BULK_NOUNS } from "@/lib/trash/bulk-summary";
import { viewFilterString, withViewParam, type TableViewItem } from "@/lib/ui/data-table/views";
import { nextSort } from "@/lib/ui/data-table/sort";
import { SALES_SORT_DEFAULT_DIR, type SalesSortKey } from "@/lib/sales/sort";
import type { OpenPayment } from "@/lib/sales/next-payment";
import { Tip } from "@/components/ui/tooltip";
import { GroupMenu } from "@/components/ui/topbar-controls";
import { LabelGroups } from "@/components/sales/label-groups";
import type { LabelGroup } from "@/lib/catalog/variant-labels";
import { PersonAvatar } from "@/components/ui/person-avatar";

export type SalesListRowView = SaleListRow & { contactName: string; vendedorName: string | null };

export interface SalesListData {
  rows: SalesListRowView[];
  total: number;
  page: number;
  pageSize: number;
  filters: SalesFilters;
  loadError: boolean;
  pills: Record<Pill, number>;
  hasAnySale: boolean;
  scopeAll: boolean;
  canManage: boolean;
  /** Con `sales.delete`: casillas en la tabla y «Eliminar seleccionadas» (Papelera). */
  canDelete?: boolean;
  products: Array<{ id: string; name: string }>;
  variants: Array<{ id: string; product_id: string; name: string }>;
  /** Las etiquetas de variante en uso (00546), para el filtro «Etiqueta». */
  labelOptions: Array<{ name: string; count: number }>;
  /** El resumen por etiqueta (`?agrupar=etiqueta`); null sin agrupar o si no se pudo calcular. */
  labelGroups: Array<LabelGroup<{ amount: number | null; paid: number | null; pending: number | null }>> | null;
  members: Array<{ id: string; name: string }>;
  timeZone: string;
  /** El titulo de la pieza del filtro `?pieza=` (null si no hay filtro o la pieza no se ve). */
  pieceTitle: string | null;
  /** Monto, Cobrado y Pendiente de TODAS las ventas del filtro (null si no se pudieron calcular). */
  totals: SalesTotals | null;
  /** Se pidió ordenar por algo que sale de los pagos y no se pudo: la tabla quedó por fecha. */
  sortFallback?: boolean;
  /** Las vistas guardadas de esta persona para la tabla. */
  views: {
    items: TableViewItem[];
    defaultViewId: string | null;
    activeId: string | null;
    /** Lo que va en `?vista=` al armar un link de esta pantalla. */
    viewParam: string | null;
    /** Las columnas guardadas en la vista activa (null = las normales). */
    activeBase: TablePrefs | null;
    userId: string;
    isAdmin: boolean;
  };
}

type SalesGroupTotals = { amount: number | null; paid: number | null; pending: number | null };
const SALES_GROUP_COLUMNS = [
  { key: "amount", label: "Vendido", value: (t: SalesGroupTotals) => t.amount },
  { key: "paid", label: "Cobrado", value: (t: SalesGroupTotals) => t.paid, tone: "text-emerald-700 dark:text-emerald-400" },
  { key: "pending", label: "Pendiente", value: (t: SalesGroupTotals) => t.pending },
] as const;

const selectClass = "h-8 w-full rounded-lg border border-input bg-background px-2 text-sm";

/** La lista de ventas (F25). Qué se ve lo decide la base (RLS); los filtros viven en la URL. */
export function SalesList({ data, wizard, moduleColumns = [] }: { data: SalesListData; wizard: WizardConfig; moduleColumns?: ModuleColumn[] }) {
  const { rows, total, page, pageSize, filters } = data;
  const router = useRouter();
  const pathname = usePathname();
  const [wizardOpen, setWizardOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  // Lo elegido que sigue a la vista: al cambiar de página o de filtro, lo que ya no se ve se suelta.
  const selected = useMemo(() => keepVisible(picked, rows.map((r) => r.id)), [picked, rows]);

  const active = countActiveSalesFilters(filters);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const hasProducts = wizard.catalog.length > 0;

  // Las columnas: las de BAIOS más las de los módulos. Lo que se ve, el orden, las fijas y los anchos salen de las preferencias
  // de la persona (la vista activa más sus cambios sin guardar).
  const columns = useMemo<DataColumn<SalesListRowView>[]>(() => buildColumns(moduleColumns), [moduleColumns]);
  const state = useTablePrefs(SALES_TABLE_KEY, data.views.activeId ?? "base", columns, data.views.activeBase);
  const showOrigin = isColumnVisible(columns.find((c) => c.key === "origin")!, state.prefs);
  const basePath = data.views.viewParam ? `${pathname}?vista=${data.views.viewParam}` : pathname;

  function go(next: Partial<SalesFilters>) {
    const merged: SalesFilters = { ...filters, ...next, page: next.page ?? 1 };
    const qs = withViewParam(salesFiltersToParams(merged), data.views.viewParam).toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  const toggleStatus = (s: string) => go({ status: filters.status.includes(s) ? filters.status.filter((x) => x !== s) : [...filters.status, s], pill: null });
  const variantsOfProduct = filters.productId ? data.variants.filter((v) => v.product_id === filters.productId) : data.variants;
  const empty = !data.hasAnySale && active === 0 && !filters.q && !filters.pill;
  // El estado de cobro (las pastillas) tambien vive adentro de «Filtros»: cuenta para el globito.
  const menuActive = active + (filters.pill ? 1 : 0);

  // Buscar, Filtros y Columnas van en la barra de arriba (nunca una barra adentro de la pagina).
  const barFilters = empty ? undefined : (
    <>
      <ExpandableSearch
        value={filters.q ?? ""}
        onCommit={(q) => go({ q: q || null })}
        label="Buscar ventas por contacto"
        placeholder="Buscar por contacto…"
      />
      <FilterMenu
        label="Filtros"
        compact
        badge={menuActive}
        active={menuActive > 0}
        icon={<SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />}
        menuClassName="topbar:w-[460px]"
      >
        <div className="space-y-3 px-2.5 pb-2 pt-1">
          <p className="text-xs text-muted-foreground">{scopeChip(data.scopeAll)}</p>

          <div>
            <MenuGroupLabel>Estado de cobro</MenuGroupLabel>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Estado de cobro">
              {PILLS.map((p) => (
                <button
                  key={p}
                  type="button"
                  role="menuitemradio"
                  aria-checked={filters.pill === p}
                  onClick={() => go({ pill: filters.pill === p ? null : p, status: [] })}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${filters.pill === p ? "border-primary-edge bg-primary/10 font-medium text-primary-ink" : "border-border hover:bg-accent"}`}
                >
                  {PILL_LABELS[p]}
                  <span className="rounded-full bg-muted px-1.5 text-[11px] text-muted-foreground">{data.pills[p]}</span>
                </button>
              ))}
            </div>
          </div>

          <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
            <legend className="mb-1 text-xs font-medium">Estado</legend>
            {SALE_STATUSES.map((s) => (
              <label key={s} className="flex items-center gap-1.5 text-sm">
                <input type="checkbox" checked={filters.status.includes(s)} onChange={() => toggleStatus(s)} /> {SALE_STATUS_LABELS[s as SaleStatus]}
              </label>
            ))}
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Producto">
              <select className={selectClass} value={filters.productId ?? ""} onChange={(e) => go({ productId: e.target.value || null, variantId: null })}>
                <option value="">Todos</option>
                {data.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label="Variante">
              <select className={selectClass} value={filters.variantId ?? ""} onChange={(e) => go({ variantId: e.target.value || null })}>
                <option value="">Todas</option>
                {variantsOfProduct.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
            </Field>
            <Field label="Etiqueta de variante">
              <select className={selectClass} value={filters.label ?? ""} onChange={(e) => go({ label: e.target.value || null })} disabled={data.labelOptions.length === 0 && !filters.label}>
                <option value="">{data.labelOptions.length === 0 && !filters.label ? "No hay etiquetas todavía" : "Todas"}</option>
                {filters.label && !data.labelOptions.some((o) => o.name === filters.label) && <option value={filters.label}>{filters.label}</option>}
                {data.labelOptions.map((o) => <option key={o.name} value={o.name}>{o.name}</option>)}
              </select>
            </Field>
            <Field label="Vendedor">
              <select className={selectClass} value={filters.vendedorId ?? ""} onChange={(e) => go({ vendedorId: e.target.value || null })}>
                <option value="">Todos</option>
                {data.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </Field>
            <Field label="Setter">
              <select className={selectClass} value={filters.setterId ?? ""} onChange={(e) => go({ setterId: e.target.value || null })}>
                <option value="">Todos</option>
                {data.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </Field>
            <Field label="Atribución">
              <select className={selectClass} value={filters.attributionType ?? ""} onChange={(e) => go({ attributionType: e.target.value || null })}>
                <option value="">Todas</option>
                {Object.entries(ATTRIBUTION_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="Canal">
              <select className={selectClass} value={filters.channel ?? ""} onChange={(e) => go({ channel: (e.target.value || null) as SalesFilters["channel"] })}>
                <option value="">Todos</option>
                {CHANNELS.map((c) => <option key={c} value={c}>{CHANNEL_LABELS[c]}</option>)}
              </select>
            </Field>
            <div className="sm:col-span-2">
              <SearchPicker<PieceOption>
                label="Pieza de contenido"
                placeholder="Buscá por título o por código"
                search={searchPiecesForSale}
                getKey={(p) => p.id}
                renderOption={(p) => (
                  <>
                    <span className="font-medium">{p.title}</span>
                    <span className="text-xs text-muted-foreground">Código {p.code}</span>
                  </>
                )}
                selectedLabel={filters.pieceId ? (data.pieceTitle ?? "Una pieza que no podés ver") : null}
                onPick={(p) => go({ pieceId: p.id })}
                onClear={() => go({ pieceId: null })}
              />
            </div>
            <Field label="Origen (source)">
              <select className={selectClass} value={filters.utmSource ?? ""} onChange={(e) => go({ utmSource: e.target.value || null })}>
                <option value="">Todos</option>
                {SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABELS[s]}</option>)}
              </select>
            </Field>
            <Field label="Medio (medium)">
              <select className={selectClass} value={filters.utmMedium ?? ""} onChange={(e) => go({ utmMedium: e.target.value || null })}>
                <option value="">Todos</option>
                {MEDIUMS.map((m) => <option key={m} value={m}>{MEDIUM_LABELS[m]}</option>)}
              </select>
            </Field>
            <Field label="Campaña contiene">
              <CampaignInput value={filters.utmCampaign ?? ""} onCommit={(v) => go({ utmCampaign: v || null })} />
            </Field>
            <Field label="Fechas de venta">
              <div className="flex gap-1">
                <input type="date" aria-label="Desde" className={selectClass} value={filters.from ?? ""} onChange={(e) => go({ from: e.target.value || null })} />
                <input type="date" aria-label="Hasta" className={selectClass} value={filters.to ?? ""} onChange={(e) => go({ to: e.target.value || null })} />
              </div>
            </Field>
          </div>

          {menuActive > 0 && (
            <div className="flex items-center justify-between border-t border-border pt-2">
              <span className="text-xs text-muted-foreground">{menuActive === 1 ? "1 filtro activo" : `${menuActive} filtros activos`}</span>
              <button
                type="button"
                onClick={() => go({ ...parseSalesFilters({}), q: filters.q, sort: filters.sort, groupBy: filters.groupBy })}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="h-3 w-3" aria-hidden />
                Limpiar filtros
              </button>
            </div>
          )}
        </div>
      </FilterMenu>
      <GroupMenu
        value={filters.groupBy ?? "none"}
        noneKey="none"
        options={[
          { key: "none", label: "Sin agrupar" },
          { key: "etiqueta", label: "Etiqueta" },
        ]}
        onSelect={(key) => go({ groupBy: key === "etiqueta" ? "etiqueta" : null, page: filters.page })}
      />
      <ViewsMenu
        tableKey={SALES_TABLE_KEY}
        views={data.views.items}
        defaultViewId={data.views.defaultViewId}
        activeId={data.views.activeId}
        userId={data.views.userId}
        isAdmin={data.views.isAdmin}
        members={data.members}
        state={state}
        currentFilters={viewFilterString(salesFiltersToParams(filters))}
      />
      <ColumnsMenu state={state} />
    </>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        route="/dashboard/ventas"
        left={<SalesViewToggle active="ventas" />}
        filters={barFilters}
        right={
          (data.canDelete && selected.size > 0) || (data.canManage && hasProducts) ? (
            <div className="flex shrink-0 items-center gap-2">
              {data.canDelete && <BulkDeleteButton entity="sale" ids={[...selected]} noun={BULK_NOUNS.sale} onDone={() => setPicked(new Set())} />}
              {data.canManage && hasProducts && (
                <button type="button" onClick={() => setWizardOpen(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 sm:px-3" aria-label="Nueva venta">
                  <Plus className="h-4 w-4" aria-hidden />
                  <span className="hidden sm:inline">Nueva venta</span>
                </button>
              )}
            </div>
          ) : undefined
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
        {empty ? (
          <EmptyState canManage={data.canManage} hasProducts={hasProducts} canManageCatalog={wizard.canManageCatalog} onNew={() => setWizardOpen(true)} />
        ) : (
          <>
            {data.loadError ? (
              <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-center text-sm">
                <p className="text-red-700 dark:text-red-300">No se pudieron cargar las ventas.</p>
                <button type="button" onClick={() => router.refresh()} className="mt-3 h-8 rounded-lg border border-border px-3 hover:bg-accent">Reintentar</button>
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-xl border border-border p-8 text-center text-sm text-muted-foreground">
                <p>No hay ventas con estos filtros.</p>
                <button type="button" onClick={() => router.push(basePath)} className="mt-3 h-8 rounded-lg border border-border px-3 text-foreground hover:bg-accent">Limpiar filtros</button>
              </div>
            ) : (
              <>
                {filters.groupBy === "etiqueta" && data.labelGroups && (
                  <LabelGroups
                    tableKey="sales_label_groups"
                    groups={data.labelGroups}
                    total={data.totals?.count ?? total}
                    truncated={data.totals?.truncated}
                    noun={["venta", "ventas"]}
                    columns={SALES_GROUP_COLUMNS}
                    onPick={(label) => go({ label })}
                  />
                )}
                {filters.groupBy === "etiqueta" && !data.labelGroups && (
                  <p className="mb-3 text-xs text-muted-foreground">No pude armar el resumen por etiqueta. Recargá la página para intentarlo de nuevo.</p>
                )}
                <DataTable
                  className="hidden md:block"
                  columns={columns}
                  rows={rows}
                  rowKey={(r) => r.id}
                  state={state}
                  caption="Ventas"
                  rowHref={(r) => `/dashboard/ventas/${r.id}`}
                  totals={totalCells(data.totals)}
                  sort={data.sortFallback ? null : filters.sort}
                  onSortChange={(key) => {
                    const k = key as SalesSortKey;
                    const next = nextSort(filters.sort, k, SALES_SORT_DEFAULT_DIR[k]);
                    go({ sort: { key: k, dir: next.dir } });
                  }}
                  selection={data.canDelete ? { selected, onChange: setPicked, rowLabel: (r) => `Elegir la venta de ${r.contactName}` } : undefined}
                />
                {data.totals?.truncated && <p className="mt-1 hidden text-[11px] text-muted-foreground md:block">Hay más de 20.000 ventas con este filtro: los totales cuentan las primeras 20.000. Acotá el filtro para ver el total exacto.</p>}
                {!data.totals && <p className="mt-1 hidden text-[11px] text-muted-foreground md:block">No pude calcular los totales. Recargá la página para intentarlo de nuevo.</p>}
                {data.sortFallback && <p className="mt-1 text-[11px] text-muted-foreground">No pude ordenar por esa columna: se muestran por fecha. Recargá la página para intentarlo de nuevo.</p>}

                <ul className="space-y-2 md:hidden">
                  {rows.map((r) => (
                    <li key={r.id}>
                      <Link href={`/dashboard/ventas/${r.id}`} className="block rounded-xl border border-border p-3 hover:bg-muted/30">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-medium">{r.contactName}</p>
                            <p className="truncate text-xs text-muted-foreground">{r.product} · {formatDate(r.saleDate)}</p>
                          </div>
                          <StatusChip status={r.status} />
                        </div>
                        <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
                          <div><dt className="text-muted-foreground">Monto</dt><dd className="font-medium tabular-nums">{formatMoney(r.finalAmount)}</dd></div>
                          <div><dt className="text-muted-foreground">Cobrado</dt><dd className="font-medium tabular-nums text-emerald-700 dark:text-emerald-400">{formatMoney(r.paid)}</dd></div>
                          <div><dt className="text-muted-foreground">Pendiente</dt><dd className="font-medium tabular-nums">{formatMoney(r.pending)}</dd></div>
                        </dl>
                        {r.nextPayment && (
                          <p className="mt-1.5 text-xs">
                            <span className="text-muted-foreground">Próximo pago: </span>
                            <NextPaymentText payment={r.nextPayment} />
                          </p>
                        )}
                        <p className="mt-1.5 truncate text-[11px] text-muted-foreground">{r.attribution}</p>
                        {showOrigin && (
                          <div className="mt-1 flex items-center gap-1.5">
                            <ChannelChip channel={r.origin.channel} />
                            <span className="min-w-0 truncate text-[11px] text-muted-foreground">{r.origin.summary}</span>
                          </div>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>

                <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Paginación">
                  <span className="text-xs text-muted-foreground">{total} {total === 1 ? "venta" : "ventas"}</span>
                  <div className="flex items-center gap-2">
                    <button type="button" disabled={page <= 1} onClick={() => go({ page: page - 1 })} aria-label="Página anterior" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border hover:bg-accent disabled:opacity-40"><ChevronLeft className="h-4 w-4" aria-hidden /></button>
                    <span className="text-xs">Página {page} de {pages}</span>
                    <button type="button" disabled={page >= pages} onClick={() => go({ page: page + 1 })} aria-label="Página siguiente" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border hover:bg-accent disabled:opacity-40"><ChevronRight className="h-4 w-4" aria-hidden /></button>
                  </div>
                </nav>
              </>
            )}
          </>
        )}
      </div>

      {wizardOpen && <SaleWizard config={wizard} onClose={() => setWizardOpen(false)} />}
    </div>
  );
}

const DATE_LINK = "underline-offset-2 hover:underline";

/** Las celdas de cada columna de BAIOS y de cada módulo. El orden, la visibilidad y los anchos no se deciden acá. */
function buildColumns(moduleColumns: ModuleColumn[]): DataColumn<SalesListRowView>[] {
  const cells: Record<string, Pick<DataColumn<SalesListRowView>, "render" | "align" | "cellClassName" | "sortable">> = {
    // La fila entera abre la venta (`rowHref`); el contacto es texto: en una tabla nunca es un link (docs/tablas.md).
    date: { sortable: true, render: (r) => formatDate(r.saleDate) },
    contact: { render: (r) => <span className="font-medium">{r.contactName}</span> },
    product: { render: (r) => r.productName },
    variant: { render: (r) => r.variantName ?? "—", cellClassName: "text-muted-foreground" },
    amount: { align: "right", sortable: true, render: (r) => formatMoney(r.finalAmount) },
    paid: { align: "right", sortable: true, cellClassName: "text-emerald-700 dark:text-emerald-400", render: (r) => formatMoney(r.paid) },
    pending: {
      align: "right",
      sortable: true,
      render: (r) => (r.pending !== 0 || r.openPayments.length > 0 ? <PendingBreakdown amount={r.pending} payments={r.openPayments} formatDate={formatDate} /> : formatMoney(r.pending)),
    },
    next_payment: { sortable: true, render: (r) => (r.nextPayment ? <NextPaymentText payment={r.nextPayment} /> : <span className="text-muted-foreground">—</span>) },
    status: { render: (r) => <StatusChip status={r.status} /> },
    seller: {
      render: (r) =>
        r.vendedorId && r.vendedorName ? <PersonAvatar userId={r.vendedorId} name={r.vendedorName} role="Vendedor" size="sm" showName className="max-w-full" /> : "—",
    },
    attribution: {
      cellClassName: "text-xs text-muted-foreground",
      render: (r) => (
        <Tip asChild content={r.attribution}>
          <span>{r.attribution}</span>
        </Tip>
      ),
    },
    origin: {
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <ChannelChip channel={r.origin.channel} />
          <Tip asChild content={r.origin.summary}>
            <span className="min-w-0 truncate text-xs">{r.origin.channel === "direct" || r.origin.channel === null ? <span className="text-muted-foreground">{r.origin.summary}</span> : r.origin.summary}</span>
          </Tip>
        </div>
      ),
    },
  };
  const base = SALES_COLUMN_METAS.map((meta) => ({ ...meta, ...cells[meta.key] }) as DataColumn<SalesListRowView>);
  const modules = moduleColumns.map(
    (c): DataColumn<SalesListRowView> => ({
      ...moduleColumnMeta(c),
      cellClassName: "text-xs",
      render: (r) => {
        const cell = c.cells[r.id];
        return (
          <span className={cell?.tone ? MODULE_CELL_TONE_CLASS[cell.tone] : "text-muted-foreground"}>
            {cell?.href ? <Link href={cell.href} className={DATE_LINK}>{cell.label}</Link> : (cell?.label ?? "—")}
          </span>
        );
      },
    }),
  );
  return [...base, ...modules];
}

/** El pie de la tabla: la plata bruta de TODAS las ventas del filtro. */
function totalCells(totals: SalesTotals | null) {
  if (!totals) return undefined;
  const money = (value: number | null) => (value === null ? "—" : formatMoney(value));
  return {
    amount: money(totals.amount),
    paid: <span className="text-emerald-700 dark:text-emerald-400">{money(totals.paid)}</span>,
    pending: money(totals.pending),
  };
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium">{label}</span>
      {children}
    </label>
  );
}

/**
 * «Campaña contiene»: se aplica con Enter, al salir del campo o un rato despues
 * de dejar de escribir. Esta adentro del menu de filtros, que un clic afuera
 * cierra sin que el campo llegue a perder el foco; el temporizador no se cancela
 * al desmontar, asi lo escrito no se pierde.
 */
function CampaignInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Si lo aplicado cambia desde afuera (limpiar filtros), el campo lo sigue.
  if (value !== seen) {
    setSeen(value);
    setDraft(value);
  }
  function commit(next: string) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (next.trim() !== value) onCommit(next.trim());
  }
  return (
    <input
      className={selectClass}
      value={draft}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => commit(next), 800);
      }}
      onBlur={() => commit(draft)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit(draft);
        }
      }}
    />
  );
}

/** «12 dic 2026 · $500,00»: la fecha en rojo si el pago ya está vencido. */
function NextPaymentText({ payment }: { payment: OpenPayment }) {
  return (
    <>
      <Tip asChild content={payment.overdue ? "Vencido" : null}>
        <span className={payment.overdue ? "font-medium text-red-700 dark:text-red-400" : ""}>{payment.dueDate ? formatDate(payment.dueDate) : "Sin fecha"}</span>
      </Tip>
      <span className="text-muted-foreground"> · <span className="tabular-nums">{formatMoney(payment.amount)}</span></span>
    </>
  );
}

export function StatusChip({ status }: { status: string }) {
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${saleStatusClasses(status)}`}>{SALE_STATUS_LABELS[status as SaleStatus] ?? status}</span>;
}

function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(new Date(Date.UTC(y, m - 1, d)));
}

function EmptyState({ canManage, hasProducts, canManageCatalog, onNew }: { canManage: boolean; hasProducts: boolean; canManageCatalog: boolean; onNew: () => void }) {
  return (
    <div className="mx-auto mt-16 max-w-sm space-y-3 text-center">
      <p className="text-sm font-medium">Todavía no hay ventas</p>
      <p className="text-xs text-muted-foreground">Cuando cargues la primera, la vas a ver acá con su plan de pagos y su estado.</p>
      {!hasProducts ? (
        canManageCatalog ? (
          <Link href="/dashboard/settings/productos" className="inline-flex h-9 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground">Creá tu primer producto</Link>
        ) : (
          <p className="text-xs text-muted-foreground">Pedile a un admin que cargue un producto con su precio.</p>
        )
      ) : (
        canManage && (
          <button type="button" onClick={onNew} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground">
            <Plus className="h-4 w-4" aria-hidden /> Nueva venta
          </button>
        )
      )}
    </div>
  );
}
