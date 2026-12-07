"use client";

import { useEffect, useState } from "react";
import { Bot, Cog, User, Webhook } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  actorName,
  approverName,
  buildHistoryQuery,
  describeChanges,
  effectiveActorType,
  runHistoryQuery,
  CALL_ACTION_LABELS, // @plantilla-quitar(llamadas)
  COMMISSION_ACTION_LABELS, // @plantilla-quitar(comisiones)
  FINANCE_ACTION_LABELS, // @plantilla-quitar(finanzas)
  FORM_ACTION_LABELS,
  SALE_ACTION_LABELS,
  TASK_ACTION_LABELS, // @plantilla-quitar(tareas)
  type HistoryRow,
} from "@/lib/audit-history";
import type { AuditActorType } from "@/lib/types/database";
import { Tip } from "@/components/ui/tooltip";

/**
 * El historial de una entidad (F1). Lo usan varias pantallas: por eso es
 * generico.
 *
 * Lee con el cliente del usuario: la RLS decide que se ve. Una persona nunca
 * ve de mas por usar este componente.
 */

const ACTOR_ICON: Record<AuditActorType, typeof User> = { user: User, agent: Bot, system: Cog, webhook: Webhook };
const ACTOR_NOUN: Record<AuditActorType, string> = { user: "persona", agent: "agente de IA", system: "sistema", webhook: "proveedor externo" };

const GENERIC_ACTIONS: Record<string, string> = {
  create: "creó",
  update: "editó",
  delete: "eliminó",
  restore: "restauró",
  link: "vinculó",
  summary: "actualizó el resumen",
  ...CALL_ACTION_LABELS, // @plantilla-quitar(llamadas)
  ...FORM_ACTION_LABELS,
  ...COMMISSION_ACTION_LABELS, // @plantilla-quitar(comisiones)
  ...FINANCE_ACTION_LABELS, // @plantilla-quitar(finanzas)
  ...SALE_ACTION_LABELS,
  ...TASK_ACTION_LABELS, // @plantilla-quitar(tareas)
  "svc.upgrade_interest": "tocó la invitación para pasarse", // @plantilla-quitar(servicios)
  "svc.config_saved": "guardó la configuración del servicio y el portal", // @plantilla-quitar(servicios)
  "svc.config_copied": "copió la configuración del servicio y el portal", // @plantilla-quitar(servicios)
  "community.posted": "publicó en la comunidad", // @plantilla-quitar(servicios)
  "community.replied": "respondió en la comunidad", // @plantilla-quitar(servicios)
  "community.edited": "editó una publicación de la comunidad", // @plantilla-quitar(servicios)
  "program.item_updated": "editó una clase o actividad del programa", // @plantilla-quitar(servicios)
  "program.item_status": "cambió el estado de una clase o actividad", // @plantilla-quitar(servicios)
  "live_session.date_saved": "guardó una fecha de una clase en vivo", // @plantilla-quitar(servicios)
  "product.links_saved": "guardó los links del producto",
};

/** Una acción sin etiqueta no se muestra con su clave interna (en inglés): se dice que hubo un cambio. */
function actionText(action: string): string {
  return GENERIC_ACTIONS[action] ?? "hizo un cambio";
}

function formatWhen(value: string, timeZone?: string): string {
  return new Date(value).toLocaleString("es-AR", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", ...(timeZone ? { timeZone } : {}),
  });
}

export interface HistorialProps {
  entityType: string;
  entityId: string;
  /** Nombres de los miembros y de los agentes (los carga el servidor: auth.users no se lee por RLS). */
  names?: { users?: Record<string, string>; agents?: Record<string, string> };
  /** Zona del usuario (IANA). */
  timeZone?: string;
  pageSize?: number;
  /** Solo esta acción (por ejemplo `variant.price_changed`). */
  action?: string;
}

export function Historial({ entityType, entityId, names, timeZone, pageSize, action }: HistorialProps) {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [loadingMore, setLoadingMore] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  // La primera pagina se pide al montar (y al reintentar). Para otra entidad,
  // el que lo usa le pone `key` y se monta de nuevo (el estado vuelve a "loading").
  useEffect(() => {
    let alive = true;
    (async () => {
      const spec = buildHistoryQuery({ entityType, entityId, cursor: null, pageSize, action });
      const result = await runHistoryQuery(createClient() as never, spec);
      if (!alive) return;
      if (!result.ok) return setState("error");
      setRows(result.page.rows);
      setCursor(result.page.nextCursor);
      setState("ready");
    })();
    return () => {
      alive = false;
    };
  }, [entityType, entityId, pageSize, action, reloadKey]);

  async function loadMore() {
    if (!cursor) return;
    setLoadingMore(true);
    const spec = buildHistoryQuery({ entityType, entityId, cursor, pageSize, action });
    const result = await runHistoryQuery(createClient() as never, spec);
    setLoadingMore(false);
    if (!result.ok) return setState("error");
    setRows((prev) => [...prev, ...result.page.rows]);
    setCursor(result.page.nextCursor);
  }

  if (state === "loading") {
    return <div className="space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-10 animate-pulse rounded-md bg-muted" />)}</div>;
  }
  if (state === "error") {
    return (
      <div role="alert" className="flex items-center justify-between gap-3 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
        <span>No pude leer el historial.</span>
        <button type="button" className="underline" onClick={() => { setState("loading"); setReloadKey((k) => k + 1); }}>Reintentar</button>
      </div>
    );
  }
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">Todavía no hay cambios.</p>;
  }

  return (
    <div>
      <ol className="space-y-3">
        {rows.map((row) => {
          const type = effectiveActorType(row);
          const Icon = ACTOR_ICON[type];
          const lines = describeChanges(entityType, row.changes, names?.users);
          return (
            <li key={row.id} className="flex gap-3">
              <Tip asChild content={ACTOR_NOUN[type]}>
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  <span className="sr-only">{ACTOR_NOUN[type]}</span>
                </span>
              </Tip>
              <div className="min-w-0 flex-1 text-sm">
                <p>
                  <span className="font-medium">{actorName(row, names)}</span> {actionText(row.action)}
                  {approverName(row, names) && <span className="text-muted-foreground"> · aprobado por {approverName(row, names)}</span>}
                  <span className="ml-2 text-xs text-muted-foreground">{formatWhen(row.performed_at, timeZone)}</span>
                </p>
                {lines.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                    {lines.map((l) => (
                      <li key={l.field} className="break-words">
                        <span className="font-medium">{l.label}:</span> {l.before} → {l.after}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {cursor && (
        <button
          type="button"
          disabled={loadingMore}
          onClick={() => void loadMore()}
          className="mt-3 text-sm text-primary-ink underline disabled:opacity-50"
        >
          {loadingMore ? "Cargando…" : "Ver más"}
        </button>
      )}
    </div>
  );
}
