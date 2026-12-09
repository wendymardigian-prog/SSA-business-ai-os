"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, Inbox } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { EmptyState, FilterBar, FilterSelect, Pagination, useUrlFilters } from "@/components/agents/filters";
import { noticeForDraftChange } from "@/lib/agent/drafts/queue-notices";
import { emptyQueueHint } from "@/lib/agent/drafts/destination";
import type { PendingDraftCounts } from "@/lib/agent/drafts/pending-count";
import {
  DRAFTS_PAGE_SIZE,
  QUIEN_ALL,
  QUIEN_MINE,
  QUIEN_UNASSIGNED,
  isDefaultQuienes,
  quienesParamValue,
  type DraftFilters,
  type DraftQueue,
} from "@/lib/agent/drafts/queue-query";
import { FilterMenu } from "@/components/ui/filter-menu";
import { MenuCheckOption } from "@/components/ui/menu-check-option";
import { multiFilterSummary } from "@/lib/ui/multi-filter";
import { csvParamValue } from "@/lib/url-params";
import { DraftQueueItem } from "./draft-card";
import { WindowLegend } from "./window-badge";

/**
 * La cola de borradores (Bloque 2c). El trabajo aca es procesar una cola, no
 * navegar conversaciones: por eso es una pantalla propia y no una pestana de
 * la bandeja.
 *
 * Por defecto muestra "los mios": dos personas no abren el mismo borrador si
 * cada una ve el suyo. El bloqueo optimista de las acciones cubre el resto.
 * Realtime sobre agent_drafts: una fila aparece cuando el agente deja un
 * borrador y desaparece cuando un colega lo toma.
 */
export function DraftsView({
  workspaceId,
  queue,
  filters,
  members,
  channels,
  isAdmin,
  draftChannels,
  agentId,
  counts,
  metrics,
}: {
  workspaceId: string;
  queue: DraftQueue;
  filters: DraftFilters;
  members: Array<{ userId: string; label: string }>;
  channels: Array<{ id: string; label: string }>;
  isAdmin: boolean;
  /** Cuantos canales tiene el agente en modo borrador (para el empty state). */
  draftChannels: number;
  agentId: string | null;
  /**
   * Los borradores esperando en el workspace (`countPendingDrafts`). Sirve para
   * que el vacio de "mios" pueda decir cuantos hay de otras personas en vez de
   * dar a entender que no hay ninguno (A.2).
   */
  counts?: PendingDraftCounts;
  /** La franja de medicion (se arma en el servidor). */
  metrics?: ReactNode;
}) {
  const router = useRouter();
  const { pending, setParam, setPage, clearAll } = useUrlFilters();
  const labels = new Map(members.map((m) => [m.userId, m.label]));
  const [autoNotice, setAutoNotice] = useState<string | null>(null);

  // Realtime: cualquier cambio en los borradores del workspace refresca la
  // consulta (la RLS filtra que eventos llegan). Con un pequeno retardo, para
  // que una rafaga de cambios sea un solo refresco.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    (async () => {
      // Sin sesion el canal se suscribiria como anonimo y no llegaria nada.
      await supabase.auth.getSession();
      if (cancelled) return;
      channel = supabase
        .channel(`agent-drafts-${workspaceId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "agent_drafts", filter: `workspace_id=eq.${workspaceId}` }, (payload) => {
          // Cuando un borrador se descarta solo (respondido por otro medio o a
          // mano), la fila desaparece: el aviso explica por qué (F6).
          const notice = noticeForDraftChange(payload as { eventType?: string; new?: { status?: string | null; discard_reason?: string | null } | null });
          if (notice) {
            setAutoNotice(notice);
            setTimeout(() => setAutoNotice(null), 6000);
          }
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => router.refresh(), 800);
        })
        .subscribe();
    })();
    return () => {
      cancelled = true;
      if (timer.current) clearTimeout(timer.current);
      if (channel) supabase.removeChannel(channel);
    };
  }, [workspaceId, router]);

  const activeCount =
    (isDefaultQuienes(filters.quienes) ? 0 : 1) +
    (filters.estado !== "pendientes" ? 1 : 0) +
    (filters.ventana ? 1 : 0) +
    (filters.canales.length ? 1 : 0) +
    (filters.contacto ? 1 : 0);

  // «Todos» es no elegir a nadie (la lista vacía): no es una opción más.
  const whoOptions = [
    { value: QUIEN_MINE, label: "Míos" },
    { value: QUIEN_UNASSIGNED, label: "Sin asignar" },
    ...members.map((m) => ({ value: m.userId, label: m.label })),
  ];

  const noDraftsAnywhere = !queue.anyDraft && draftChannels === 0;

  return (
    <div className="space-y-4">
      {metrics}

      {autoNotice && (
        <div
          role="status"
          className="rounded-lg border border-border bg-accent/40 px-3 py-2 text-sm text-muted-foreground"
        >
          {autoNotice}
        </div>
      )}

      <FilterBar activeCount={activeCount} onClear={() => clearAll([])} pending={pending}>
        <MultiCheckMenu
          label="De quién"
          options={whoOptions}
          selected={filters.quienes}
          active={!isDefaultQuienes(filters.quienes)}
          onChange={(v) => setParam("quien", quienesParamValue(v))}
        />
        <FilterSelect
          label="Estado"
          allLabel="pendientes"
          value={filters.estado === "pendientes" ? "" : filters.estado}
          onChange={(v) => setParam("estado", v)}
          options={[{ value: "todos", label: "Todos (historial)" }]}
        />
        {filters.estado === "pendientes" && (
          <>
            <FilterSelect
              label="Ventana"
              allLabel="todas"
              value={filters.ventana}
              onChange={(v) => setParam("ventana", v)}
              options={[
                { value: "por-vencer", label: `Por vencer (${queue.aboutToExpire})` },
                { value: "cerradas", label: "Solo no enviables" },
              ]}
            />
            {queue.aboutToExpire > 0 && filters.ventana !== "por-vencer" && (
              <button
                type="button"
                onClick={() => setParam("ventana", "por-vencer")}
                className="rounded-full bg-orange-100 px-2.5 py-1 text-xs font-medium text-orange-800 hover:bg-orange-200 dark:bg-orange-950/50 dark:text-orange-200"
              >
                {queue.aboutToExpire} por vencer
              </button>
            )}
          </>
        )}
        {channels.length > 1 && (
          <MultiCheckMenu
            label="Canal"
            options={channels.map((c) => ({ value: c.id, label: c.label }))}
            selected={filters.canales}
            active={filters.canales.length > 0}
            onChange={(v) => setParam("canal", csvParamValue(v) ?? "")}
          />
        )}
        {filters.contacto && (
          <button type="button" onClick={() => setParam("contacto", "")} className="rounded-full border border-primary-edge px-2.5 py-1 text-xs">
            Un contacto ✕
          </button>
        )}
      </FilterBar>

      {filters.estado === "pendientes" && <WindowLegend />}

      {queue.rows.length === 0 ? (
        noDraftsAnywhere ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-16 text-center">
            <FileText className="h-10 w-10 text-muted-foreground" aria-hidden />
            <p className="mt-3 text-sm font-medium">Ningún canal deja borradores todavía</p>
            <p className="mt-1 max-w-md text-xs text-muted-foreground">
              Cuando un canal está en modo borrador, el agente redacta las respuestas y las deja acá para que alguien las apruebe antes de que salgan.
            </p>
            {isAdmin && agentId && (
              <Link
                href={`/dashboard/agents/${agentId}?tab=channels`}
                className="mt-3 rounded-lg border border-input px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent"
              >
                Configurar los canales del agente
              </Link>
            )}
          </div>
        ) : activeCount > 0 ? (
          <EmptyState
            icon={<Inbox className="h-10 w-10" />}
            title="No hay borradores esperando"
            text=""
            filtered
            onClear={() => clearAll([])}
          />
        ) : (
          <MineEmpty counts={counts} onSeeAll={(quien) => setParam("quien", quien)} />
        )
      ) : (
        // Sin overflow-hidden en el telefono: cortaria la barra de botones
        // pegada al pie de cada tarjeta (sticky no funciona adentro de un
        // contenedor que recorta).
        <div className="rounded-xl border border-border queue:overflow-hidden">
          <div className="hidden grid-cols-[minmax(150px,0.9fr)_minmax(0,1.1fr)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(200px,1fr)] gap-3 border-b border-border bg-muted/40 px-4 py-2 text-[11px] font-medium uppercase text-muted-foreground queue:grid">
            <span>Contacto</span>
            <span>Lo que escribió</span>
            <span>Respuesta propuesta</span>
            <span>Lo que hizo el agente</span>
            <span>Decisión</span>
          </div>
          <ul className="divide-y divide-border">
            {queue.rows.map((row) => (
              <DraftQueueItem
                key={row.id}
                draft={row}
                ownerLabel={row.ownerId ? (labels.get(row.ownerId) ?? "otra persona") : null}
                onDone={() => router.refresh()}
              />
            ))}
          </ul>
        </div>
      )}

      <Pagination page={filters.page} total={queue.total} pageSize={DRAFTS_PAGE_SIZE} onPage={setPage} />
    </div>
  );
}

/**
 * Un filtro de varias opciones en la barra (no adentro de un menú «Filtros»): su propio menú con casillas que se
 * prenden y se apagan sin cerrarlo. Sin nada elegido, «Todos».
 */
function MultiCheckMenu({
  label,
  options,
  selected,
  active,
  onChange,
}: {
  label: string;
  options: Array<{ value: string; label: string }>;
  selected: readonly string[];
  active: boolean;
  onChange: (values: string[]) => void;
}) {
  const labelOf = (v: string) => options.find((o) => o.value === v)?.label ?? v;
  const taken = new Set(selected);
  return (
    <FilterMenu label={label} value={multiFilterSummary(selected, labelOf)} active={active} align="left" menuClassName="w-64 p-1.5">
      <div role="group" aria-label={label} className="max-h-72 overflow-auto">
        {options.map((o) => (
          <MenuCheckOption
            key={o.value}
            checked={taken.has(o.value)}
            title={o.label}
            onToggle={() => onChange(taken.has(o.value) ? selected.filter((v) => v !== o.value) : [...selected, o.value])}
          />
        ))}
      </div>
    </FilterMenu>
  );
}

/**
 * El vacio de la vista por defecto ("mios").
 *
 * Con borradores de otras personas esperando, decir solo "no hay borradores"
 * es enganoso: el numero del menu los cuenta. Por eso dice cuantos son y
 * ofrece verlos (A.2).
 */
function MineEmpty({ counts, onSeeAll }: { counts?: PendingDraftCounts; onSeeAll: (quien: string) => void }) {
  const hint = emptyQueueHint(counts);
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-16 text-center">
      <Inbox className="h-10 w-10 text-muted-foreground" aria-hidden />
      <p className="mt-3 text-sm font-medium">No hay borradores esperando</p>
      <p className="mt-1 max-w-md text-xs text-muted-foreground">{hint.text}</p>
      <button
        type="button"
        onClick={() => onSeeAll(hint.action?.quien ?? QUIEN_ALL)}
        className="mt-3 rounded-lg border border-input px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent"
      >
        {hint.action?.label ?? "Ver los de todos"}
      </button>
    </div>
  );
}
