"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, Download, GitBranch, ListOrdered, Loader2, MoreHorizontal, Pencil, Sparkles, Tags, Trash2, X } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { FilterMenu, MenuOption } from "@/components/ui/filter-menu";
import { MenuCheckOption } from "@/components/ui/menu-check-option";
import { CreateFlowButton } from "@/components/create-flow-button";
import { deleteFlowById, exportFlowById, ImportFlowButton } from "@/components/flow-actions";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Notice } from "@/components/agents/fields";
import { PortalMenu, PortalMenuItem, PortalMenuSeparator } from "@/components/ui/portal-menu";
import { ManageCategoriesDialog, type CategoryChange } from "@/components/ui/manage-categories-dialog";
import { deleteFlowCategory, duplicateFlow, renameFlowCategory } from "@/lib/actions/flows";
import { FlowDetailsDialog } from "./flow-details-dialog";
import { categoryKey } from "@/lib/flows/categories";
import {
  EMPTY_FLOW_QUERY,
  filterFlows,
  flowCounts,
  flowListQueryString,
  FLOW_ORIGIN_LABELS,
  FLOW_STATUS_LABELS,
  hasActiveFlowFilters,
  type FlowListQuery,
  type FlowListRow,
  type FlowOrigin,
} from "@/lib/flows/list";
import type { FlowStatus } from "@/lib/types/database";
import { cn } from "@/lib/utils";
import { multiFilterSummary } from "@/lib/ui/multi-filter";
import { Tip } from "@/components/ui/tooltip";
import { useReturnTo } from "@/components/ui/return-link";

const STATUS_CLASSES: Record<FlowStatus, string> = {
  draft: "bg-muted text-disabled-foreground",
  published: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400",
  archived: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
};

function formatDate(iso: string, timeZone: string) {
  return new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone });
}

/**
 * La lista de automatizaciones (auditoria de automatizaciones, oct 2026): buscador, filtros por categoría, estado y
 * origen, y cada tarjeta con su descripción, sus categorías y cómo arranca. Lo filtrado vive en la URL
 * (`?q=&estado=&origen=&categoria=`) y se escribe sin volver a pedir la página.
 */
export function FlowsList({
  rows,
  initialQuery,
  canEdit,
  canManageQueue = false,
  hasChannels,
  timeZone,
}: {
  rows: FlowListRow[];
  initialQuery: FlowListQuery;
  canEdit: boolean;
  /** Ve la cola de WhatsApp (`channels.manage`). */
  canManageQueue?: boolean;
  hasChannels: boolean;
  timeZone: string;
}) {
  const router = useRouter();
  // El editor abierto desde acá vuelve a la lista con la búsqueda y los filtros puestos (`?volver=`).
  const withReturn = useReturnTo();
  const [query, setQueryState] = useState<FlowListQuery>(initialQuery);
  const [editing, setEditing] = useState<FlowListRow | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<FlowListRow | null>(null);
  const [managingCategories, setManagingCategories] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function setQuery(patch: Partial<FlowListQuery>) {
    const next = { ...query, ...patch };
    setQueryState(next);
    const qs = flowListQueryString(next);
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }

  const counts = useMemo(() => flowCounts(rows), [rows]);
  const visible = useMemo(() => filterFlows(rows, query), [rows, query]);
  const filtered = hasActiveFlowFilters(query);
  const selectedKeys = new Set(query.categories.map(categoryKey));

  /** Prende o apaga un valor de un filtro de varias opciones (estado, origen). */
  function toggled<T>(list: readonly T[], value: T): T[] {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  }

  function toggleCategory(name: string) {
    const key = categoryKey(name);
    setQuery({ categories: selectedKeys.has(key) ? query.categories.filter((c) => categoryKey(c) !== key) : [...query.categories, name] });
  }

  /** Las acciones del menu ⋯: un aviso arriba de la lista y la lista al dia. */
  function run(action: () => Promise<boolean | { ok: boolean; error?: string }>, success: string, failure: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      const ok = typeof result === "boolean" ? result : result.ok;
      if (ok) {
        setMessage({ tone: "success", text: success });
        router.refresh();
      } else {
        setMessage({ tone: "error", text: (typeof result === "object" && result.error) || failure });
      }
    });
  }

  /** Despues de renombrar o quitar una categoria: el filtro puesto la sigue (o la suelta). */
  function onCategoryChanged(change: CategoryChange) {
    const key = categoryKey(change.kind === "rename" ? change.from : change.name);
    if (selectedKeys.has(key)) {
      const rest = query.categories.filter((c) => categoryKey(c) !== key);
      setQuery({ categories: change.kind === "rename" && !rest.some((c) => categoryKey(c) === categoryKey(change.to)) ? [...rest, change.to] : rest });
    }
    setMessage({ tone: "success", text: change.kind === "rename" ? `Categoría renombrada a «${change.to}»` : `Categoría «${change.name}» quitada` });
    router.refresh();
  }

  const filters = (
    <>
      <ExpandableSearch value={query.q} onCommit={(q) => setQuery({ q })} label="Buscar automatizaciones" />
      <FilterMenu
        label="Categoría"
        value={query.categories.length === 0 ? "Todas" : query.categories.length === 1 ? query.categories[0] : `${query.categories.length} elegidas`}
        active={query.categories.length > 0}
        icon={<Tags className="h-3.5 w-3.5" />}
        align="right"
        menuClassName="topbar:w-[260px]"
      >
        <MenuOption checked={query.categories.length === 0} onSelect={() => setQuery({ categories: [] })} title="Todas las categorías" trailing={rows.length} />
        {counts.categories.length === 0 ? (
          <p className="px-2.5 py-2 text-xs text-muted-foreground">Todavía ninguna automatización tiene categorías. Se ponen desde el menú ⋯ de cada automatización.</p>
        ) : (
          counts.categories.map((c) => <MenuOption key={c.name} checked={selectedKeys.has(categoryKey(c.name))} onSelect={() => toggleCategory(c.name)} title={c.name} trailing={c.count} />)
        )}
        {canEdit && counts.categories.length > 0 && (
          <>
            <div role="separator" className="my-1 h-px bg-border" />
            <MenuOption checked={false} onSelect={() => setManagingCategories(true)} leading={<Pencil className="h-3.5 w-3.5 text-muted-foreground" />} title="Editar categorías…" />
          </>
        )}
      </FilterMenu>
      {/* Estado y origen admiten varios a la vez («cualquiera de estos»): el menú queda abierto mientras se marcan. */}
      <FilterMenu label="Estado" value={multiFilterSummary(query.statuses, (s) => FLOW_STATUS_LABELS[s as FlowStatus])} active={query.statuses.length > 0} align="right" menuClassName="topbar:w-[220px]">
        <MenuOption checked={query.statuses.length === 0} onSelect={() => setQuery({ statuses: [] })} title="Todos" trailing={counts.status.all} />
        {(["published", "draft", "archived"] as FlowStatus[]).map((s) => (
          <MenuCheckOption key={s} checked={query.statuses.includes(s)} onToggle={() => setQuery({ statuses: toggled(query.statuses, s) })} title={FLOW_STATUS_LABELS[s]} trailing={counts.status[s]} />
        ))}
      </FilterMenu>
      <FilterMenu label="Origen" value={multiFilterSummary(query.origins, (o) => FLOW_ORIGIN_LABELS[o as FlowOrigin])} active={query.origins.length > 0} align="right" menuClassName="topbar:w-[280px]">
        <MenuOption checked={query.origins.length === 0} onSelect={() => setQuery({ origins: [] })} title="Todos los orígenes" trailing={counts.origin.all} />
        {(Object.keys(FLOW_ORIGIN_LABELS) as FlowOrigin[]).map((o) => (
          <MenuCheckOption key={o} checked={query.origins.includes(o)} onToggle={() => setQuery({ origins: toggled(query.origins, o) })} title={FLOW_ORIGIN_LABELS[o]} trailing={counts.origin[o]} />
        ))}
      </FilterMenu>
    </>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        route="/dashboard/flows"
        filters={rows.length > 0 ? filters : undefined}
        right={
          canEdit || canManageQueue ? (
            <div className="flex items-center gap-2">
              {canManageQueue && (
                <Tip asChild content="Cola de mensajes de WhatsApp">
                  <Link
                    href="/dashboard/flows/cola"
                    aria-label="Cola de mensajes"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-[13px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    <ListOrdered className="h-4 w-4" />
                    <span className="hidden 2xl:inline">Cola</span>
                  </Link>
                </Tip>
              )}
              {canEdit && (
                <>
                  <ImportFlowButton compact />
                  <Tip asChild content="Plantillas">
                    <Link
                      href="/dashboard/flows/templates"
                      aria-label="Plantillas"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-[13px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span className="hidden 2xl:inline">Plantillas</span>
                    </Link>
                  </Tip>
                  <CreateFlowButton />
                </>
              )}
            </div>
          ) : null
        }
      />

      <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-6">
        {!hasChannels && (
          <div className="mb-4 flex flex-col gap-3 rounded-xl border border-dashed border-border bg-card p-5 sm:flex-row sm:items-center">
            <div className="flex-1">
              <p className="text-sm font-medium">Conectá un canal para empezar</p>
              {/* @plantilla-desde(formularios) */}
              <p className="text-xs text-muted-foreground">Sin Instagram o WhatsApp conectado, las automatizaciones no pueden mandar ni recibir mensajes (las de agenda, formularios y email sí funcionan).</p>
              {/* @plantilla-hasta(formularios) */}
              {/* @plantilla-sin(formularios): <p className="text-xs text-muted-foreground">Sin Instagram o WhatsApp conectado, las automatizaciones no pueden mandar ni recibir mensajes (las de agenda y email sí funcionan).</p> */}
            </div>
            <Link href="/dashboard/channels" className="rounded-lg bg-primary px-4 py-2 text-center text-sm font-medium text-primary-foreground hover:opacity-90">
              Conectar
            </Link>
          </div>
        )}

        {rows.length === 0 ? (
          <div className="mt-8 rounded-xl border border-dashed border-border p-12 text-center">
            <GitBranch className="mx-auto h-10 w-10 text-muted-foreground" />
            <h2 className="mt-4 text-lg font-semibold">Todavía no hay automatizaciones</h2>
            <p className="mt-2 text-sm text-muted-foreground">Creá la primera para responder sola, recordar reuniones o avisarle al equipo.</p>
            {canEdit && (
              <div className="mt-4 flex justify-center">
                <CreateFlowButton />
              </div>
            )}
          </div>
        ) : (
          <>
            {message && (
              <div role="status" className="mb-3">
                <Notice tone={message.tone}>{message.text}</Notice>
              </div>
            )}
            <div className="mb-3 flex min-h-[26px] flex-wrap items-center gap-2 text-[12.5px] text-muted-foreground" aria-live="polite">
              <span>{filtered ? `${visible.length} de ${rows.length} automatizaciones` : rows.length === 1 ? "1 automatización" : `${rows.length} automatizaciones`}</span>
              {query.categories.map((c) => (
                <span key={c} className="inline-flex items-center gap-1 rounded-full border border-border bg-card py-0.5 pl-2.5 pr-1 text-[12px] text-foreground">
                  {c}
                  <button type="button" onClick={() => toggleCategory(c)} aria-label={`Quitar el filtro ${c}`} className="grid h-4 w-4 place-items-center rounded-full text-muted-foreground hover:bg-accent">
                    <X className="h-3 w-3" aria-hidden />
                  </button>
                </span>
              ))}
              {filtered && (
                <button type="button" onClick={() => setQuery(EMPTY_FLOW_QUERY)} className="font-medium text-primary-ink hover:underline">
                  Limpiar filtros
                </button>
              )}
            </div>

            {visible.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-10 text-center">
                <p className="text-sm font-medium">Ninguna automatización coincide con estos filtros.</p>
                <button type="button" onClick={() => setQuery(EMPTY_FLOW_QUERY)} className="mt-2 text-sm font-medium text-primary-ink hover:underline">
                  Ver todas
                </button>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {visible.map((flow) => (
                  <div key={flow.id} className="group relative flex flex-col rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary-edge/50">
                    <Link href={withReturn(`/dashboard/flows/${flow.id}`)} className="absolute inset-0 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-edge" aria-label={`Abrir ${flow.name}`} />
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium", STATUS_CLASSES[flow.status])}>{FLOW_STATUS_LABELS[flow.status]}</span>
                        {flow.hasDraft && <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">{flow.draftBy ? `Cambios sin publicar de ${flow.draftBy}` : "Cambios sin publicar"}</span>}
                        {flow.origin !== "manual" && <span className="inline-flex rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{FLOW_ORIGIN_LABELS[flow.origin]}</span>}
                      </div>
                      {canEdit && (
                        <div className="relative z-10 shrink-0">
                          <PortalMenu
                            label={`Acciones de ${flow.name}`}
                            title="Más acciones"
                            align="end"
                            width={224}
                            disabled={pending}
                            trigger={<MoreHorizontal className="h-4 w-4" aria-hidden />}
                            triggerClassName="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                          >
                            <PortalMenuItem onSelect={() => setEditing(flow)}>
                              <Tags className="h-4 w-4 text-muted-foreground" aria-hidden />
                              Detalles y categorías…
                            </PortalMenuItem>
                            <PortalMenuItem onSelect={() => run(() => duplicateFlow(flow.id), "Duplicada como borrador", "No se pudo duplicar. Probá de nuevo.")}>
                              <Copy className="h-4 w-4 text-muted-foreground" aria-hidden />
                              Duplicar
                            </PortalMenuItem>
                            <PortalMenuItem onSelect={() => run(() => exportFlowById(flow.id), "Exportada: se bajó el archivo .flow.json", "No se pudo exportar. Probá de nuevo.")}>
                              <Download className="h-4 w-4 text-muted-foreground" aria-hidden />
                              Exportar
                            </PortalMenuItem>
                            <PortalMenuSeparator />
                            <PortalMenuItem onSelect={() => setConfirmDelete(flow)} className="text-bad">
                              <Trash2 className="h-4 w-4" aria-hidden />
                              Eliminar
                            </PortalMenuItem>
                          </PortalMenu>
                        </div>
                      )}
                    </div>
                    <h3 className="mt-2 break-words font-medium transition-colors group-hover:text-primary-ink">{flow.name}</h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {flow.triggerLabel} · {flow.stepCount === 1 ? "1 paso" : `${flow.stepCount} pasos`}
                    </p>
                    {flow.description ? (
                      <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{flow.description}</p>
                    ) : (
                      canEdit && <p className="mt-3 text-xs italic text-muted-foreground">Sin descripción</p>
                    )}
                    {flow.categories.length > 0 && (
                      <div className="relative z-10 mt-3 flex flex-wrap gap-1.5">
                        {flow.categories.map((c) => (
                          <Tip key={c} asChild content={`Filtrar por «${c}»`}>
                            <button
                              type="button"
                              onClick={() => toggleCategory(c)}
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[11px] font-medium",
                                selectedKeys.has(categoryKey(c)) ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary-ink hover:bg-primary/20",
                              )}
                            >
                              {c}
                            </button>
                          </Tip>
                        ))}
                      </div>
                    )}
                    {flow.blockedNote && (
                      <p className="mt-3 rounded-md border border-amber-300/60 bg-amber-50 px-2 py-1.5 text-[11px] font-medium text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">{flow.blockedNote}</p>
                    )}
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4 text-xs text-muted-foreground">
                      <span>Actualizada el {formatDate(flow.updatedAt, timeZone)}</span>
                      <Link href={`/dashboard/flows/${flow.id}/ejecuciones`} className="relative z-10 font-medium text-primary-ink hover:underline">
                        Ejecuciones
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {pending && (
        <p className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground shadow" role="status">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Un momento…
        </p>
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        title="Eliminar automatización"
        message={`«${confirmDelete?.name ?? ""}» se borra con sus disparadores, versiones e historial de ejecuciones. No se puede deshacer.`}
        confirmLabel="Eliminar"
        destructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          const flow = confirmDelete;
          setConfirmDelete(null);
          if (flow) run(() => deleteFlowById(flow.id), `«${flow.name}» eliminada`, "No se pudo borrar. Probá de nuevo.");
        }}
      />

      {managingCategories && (
        <ManageCategoriesDialog
          items={counts.categories}
          noun={["automatización", "automatizaciones"]}
          onRename={renameFlowCategory}
          onDelete={deleteFlowCategory}
          onChanged={onCategoryChanged}
          onClose={() => setManagingCategories(false)}
        />
      )}

      {editing && (
        <FlowDetailsDialog
          open
          flowId={editing.id}
          initial={{ name: editing.name, description: editing.description, categories: editing.categories }}
          onClose={() => setEditing(null)}
          onSaved={() => router.refresh()}
        />
      )}
    </div>
  );
}
