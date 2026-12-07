"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Bell, Check, CheckCheck, CheckCircle2, ListTodo, MessageCircle, Video, X, type LucideIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { TopbarTabs } from "@/components/ui/topbar-tabs";
import { LinkQuickFilterMenu, TopbarMoreMenu } from "@/components/ui/topbar-controls";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { NotificationsPager } from "@/components/notifications/notifications-pager";
import { AttendanceButtons } from "@/components/notifications/attendance-buttons"; // @plantilla-quitar(servicios)
import { MuteFormButton } from "@/components/notifications/mute-form-button"; // @plantilla-quitar(formularios)
import { useViewerTimezone } from "@/components/dashboard-chrome";
import { markAllNotificationsRead, markNotificationRead, markNotificationsRead, type NotificationItem, type NotificationsPageData } from "@/lib/actions/notifications";
import { notificationLinks, type NotificationRelated } from "@/lib/notifications/row-actions";
import { linkFor, relativeTime } from "@/lib/notifications/types";
import {
  NOTIFICATIONS_PAGE_SIZE,
  NOTIFICATION_VIEWS,
  NOTIFICATION_VIEW_LABELS,
  emptyViewText,
  notificationBusiness,
  notificationVisual,
  notificationsHref,
  shortAgo,
  unreadPillText,
  type NotificationHue,
  type NotificationIcon,
  type NotificationView,
} from "@/lib/notifications/page-view";
import { Tip } from "@/components/ui/tooltip";

/**
 * Notificaciones a pantalla completa (traída de RER-BAIOS, con el estilo de SSA).
 *
 * En la barra: «N sin leer», las pestañas «No leídas · Todas · Leídas» (siempre se entra por las no leídas), el
 * filtro por categoría (las secciones de Mi cuenta → Notificaciones), «Marcar esta página como leída» y, en el ⋯,
 * «Marcar todas como leídas» (con confirmación). Abajo, la lista a todo el ancho: punto de no leída, ícono por tipo,
 * título y texto, el negocio del cliente, la hora, el check para marcarla leída sin abrirla y, debajo, los botones
 * del aviso («Abrir …», Confirmar / Rechazar un pedido de asistencia, «No avisarme más» de un formulario). Páginas de
 * 50 con su paginación completa. Mismo alcance que la campana (lo propio y lo general, sin lo silenciado) y se
 * actualiza sola por Realtime, como la campana.
 */

const ICONS: Record<NotificationIcon, LucideIcon> = {
  meeting: Video,
  message: MessageCircle,
  task: ListTodo,
  alert: AlertTriangle,
  done: CheckCircle2,
  bell: Bell,
};

const HUES: Record<NotificationHue, string> = {
  blue: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  yellow: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  green: "bg-green-500/15 text-green-700 dark:text-green-400",
  neutral: "bg-muted text-disabled-foreground",
};

export function NotificationsPage({
  workspaceId,
  view,
  category,
  categories,
  data,
  related,
}: {
  workspaceId: string;
  view: NotificationView;
  /** La categoría elegida (`?categoria=`), o null = todas. */
  category: string | null;
  /** Las categorías que esta persona puede elegir. */
  categories: readonly { key: string; title: string }[];
  data: NotificationsPageData;
  /** Lo que hace falta para los botones de cada aviso (por id). */
  related: Record<string, NotificationRelated>;
}) {
  const router = useRouter();
  const viewerTimezone = useViewerTimezone();
  const [pending, startTransition] = useTransition();
  // Leídas en esta pantalla mientras el servidor confirma: la fila cambia ya.
  const [readNow, setReadNow] = useState<Set<string>>(() => new Set());
  const [allRead, setAllRead] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  // El resultado de la última acción de un aviso (confirmar asistencia, no avisarme más…).
  const [notice, setNotice] = useState<{ ok: boolean; text: string; href?: string } | null>(null);

  // Con datos nuevos del servidor, lo optimista ya no hace falta (se reinicia al dibujar, sin efecto).
  const [seenData, setSeenData] = useState(data);
  if (seenData !== data) {
    setSeenData(data);
    setReadNow(new Set());
    setAllRead(false);
  }

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`notifications-page-${workspaceId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `workspace_id=eq.${workspaceId}` }, () => router.refresh())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [workspaceId, router]);

  const page = data.page;
  const hrefFor = (p: number) => notificationsHref(view, p, category);
  const isRead = (n: NotificationItem) => allRead || readNow.has(n.id) || !!n.readAt;
  const readHere = data.items.filter((n) => !n.readAt && readNow.has(n.id)).length;
  const unread = allRead ? 0 : Math.max(0, data.counts.unread - readHere);
  const pill = unreadPillText(unread);
  const unreadOnPage = data.items.filter((n) => !isRead(n));

  function markRead(n: NotificationItem) {
    if (isRead(n)) return;
    setReadNow((prev) => new Set(prev).add(n.id));
    startTransition(async () => {
      await markNotificationRead(n.id);
      router.refresh();
    });
  }

  function open(n: NotificationItem) {
    const href = linkFor(n.entityType, n.entityId, n.metadata);
    markRead(n);
    if (href) router.push(href);
  }

  function markPage() {
    const ids = unreadOnPage.map((n) => n.id);
    if (ids.length === 0) return;
    setReadNow((prev) => new Set([...prev, ...ids]));
    startTransition(async () => {
      const result = await markNotificationsRead(ids);
      if (!result.ok) {
        setReadNow((prev) => new Set([...prev].filter((id) => !ids.includes(id))));
        setNotice({ ok: false, text: result.error });
      }
      router.refresh();
    });
  }

  function markAll() {
    setConfirmAll(false);
    setAllRead(true);
    startTransition(async () => {
      const result = await markAllNotificationsRead(category);
      // Si falló, se vuelve a la verdad del servidor en vez de mentir en cero.
      if (!result.ok) {
        setAllRead(false);
        setNotice({ ok: false, text: result.error });
      }
      router.refresh();
    });
  }

  /** Lo que devuelve un botón del aviso: el mensaje arriba de la lista y, si salió bien, el aviso queda leído. */
  function actionDone(n: NotificationItem, result: { ok: boolean; text: string; href?: string }) {
    setNotice(result);
    if (result.ok) markRead(n);
    router.refresh();
  }

  // Solo «No leídas» lleva número: es lo pendiente (las otras dos son historial). Cambiar de pestaña conserva la categoría.
  const tabs = NOTIFICATION_VIEWS.map((v) => ({
    key: v,
    label: NOTIFICATION_VIEW_LABELS[v],
    href: notificationsHref(v, 1, category),
    count: v === "no-leidas" ? unread : null,
    countLabel: v === "no-leidas" ? "sin leer" : undefined,
  }));
  const empty = emptyViewText(view);
  const categoryOptions = [
    { key: "todas", label: "Todas las categorías", href: notificationsHref(view, 1, null) },
    ...categories.map((c) => ({ key: c.key, label: c.title, href: notificationsHref(view, 1, c.key) })),
  ];
  const categoryTitle = categories.find((c) => c.key === category)?.title ?? null;

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        route="/dashboard/notificaciones"
        left={pill ? <span className="hidden whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground sm:inline-flex">{pill}</span> : null}
        tabs={<TopbarTabs label="Qué avisos ver" active={view} tabs={tabs} />}
        quickFilter={<LinkQuickFilterMenu label="Categoría" value={category ?? "todas"} options={categoryOptions} allKey="todas" />}
        more={
          <TopbarMoreMenu
            actions={[
              {
                key: "mark-all",
                label: categoryTitle ? `Marcar todas las de «${categoryTitle}» como leídas` : "Marcar todas como leídas",
                icon: <CheckCheck className="h-4 w-4" aria-hidden />,
                onSelect: () => setConfirmAll(true),
                disabled: unread === 0,
              },
            ]}
          />
        }
        primary={
          <Tip content="Marcar como leídas las de esta página">
            <button
              type="button"
              onClick={markPage}
              disabled={pending || unreadOnPage.length === 0}
              aria-label="Marcar esta página como leída"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-background px-3 text-sm font-medium transition-colors hover:bg-accent disabled:opacity-50 max-topbar:h-10"
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Marcar esta página como leída</span>
            </button>
          </Tip>
        }
      />

      <ConfirmDialog
        open={confirmAll}
        title="Marcar todas como leídas"
        message={
          categoryTitle
            ? `¿Marcar como leídas ${unread === 1 ? "la notificación sin leer" : `las ${unread} notificaciones sin leer`} de «${categoryTitle}»?`
            : `¿Marcar como leídas ${unread === 1 ? "la notificación sin leer" : `las ${unread} notificaciones sin leer`}?`
        }
        confirmLabel="Marcar todas"
        cancelLabel="Cancelar"
        onConfirm={markAll}
        onCancel={() => setConfirmAll(false)}
      />

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="space-y-4 px-4 py-4 md:px-8 md:py-6">
          {notice && (
            <div
              role="status"
              className={cn(
                "flex items-start gap-3 rounded-lg border px-3 py-2 text-sm",
                notice.ok ? "border-green-500/30 bg-green-500/10 text-green-800 dark:text-green-300" : "border-red-500/30 bg-red-500/10 text-red-800 dark:text-red-300",
              )}
            >
              <p className="min-w-0 flex-1">
                {notice.text}
                {notice.href && (
                  <>
                    {" "}
                    <Link href={notice.href} className="font-medium underline underline-offset-2">
                      Ver el ajuste del formulario
                    </Link>
                  </>
                )}
              </p>
              <button type="button" onClick={() => setNotice(null)} aria-label="Cerrar el mensaje" className="shrink-0 rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          )}

          <section aria-label={NOTIFICATION_VIEW_LABELS[view]} className="overflow-hidden rounded-xl border border-border bg-card">
            {data.items.length === 0 ? (
              <div className="px-4 py-16 text-center">
                <Bell className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium">{categoryTitle ? `Nada en «${categoryTitle}»` : empty.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">{empty.body}</p>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {data.items.map((n) => {
                  const read = isRead(n);
                  const { icon, hue } = notificationVisual(n.entityType, n.type);
                  const Icon = ICONS[icon];
                  const business = notificationBusiness(n.metadata);
                  const href = linkFor(n.entityType, n.entityId, n.metadata);
                  const rel = related[n.id];
                  const links = notificationLinks(n, rel);
                  const hasActions = links.length > 0 || !!rel?.attendance || !!rel?.muteFormId;
                  return (
                    <li key={n.id} className={cn("flex items-start gap-2 pr-2 transition-colors hover:bg-accent/60 md:pr-4", !read && "bg-primary/5")}>
                      <div className="min-w-0 flex-1">
                        <Tip asChild content={href ? null : "Este aviso no lleva a ninguna pantalla"}>
                          <button
                            type="button"
                            onClick={() => open(n)}
                            className="flex min-h-14 w-full min-w-0 items-center gap-3 py-2.5 pl-3 text-left md:pl-4"
                            aria-label={`${n.title}${read ? "" : " (sin leer)"}`}
                          >
                            <span aria-hidden="true" className={cn("h-1.5 w-1.5 shrink-0 rounded-full", read ? "bg-transparent" : "bg-red-500")} />
                            <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", HUES[hue])} aria-hidden="true">
                              <Icon className="h-4 w-4" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className={cn("block text-sm sm:truncate", read ? "font-medium text-foreground" : "font-semibold")}>{n.title}</span>
                              {n.body && <span className="block line-clamp-2 text-xs text-muted-foreground sm:line-clamp-1">{n.body}</span>}
                            </span>
                            <span className="shrink-0 text-right text-xs leading-5 text-muted-foreground">
                              {business && <span className="hidden max-w-40 truncate sm:block">{business}</span>}
                              <Tip asChild content={relativeTime(n.createdAt)}>
                                <span className="block tabular-nums" suppressHydrationWarning>
                                  {shortAgo(n.createdAt, new Date(), viewerTimezone)}
                                </span>
                              </Tip>
                            </span>
                          </button>
                        </Tip>
                        {hasActions && (
                          <div className="flex flex-wrap items-center gap-1.5 pb-2.5 pl-3 sm:pl-[4.625rem] md:pl-[4.875rem]">
                            {/* @plantilla-desde(servicios) */}
                            {rel?.attendance && <AttendanceButtons taskId={rel.attendance.taskId} onDone={(r) => actionDone(n, r)} />}
                            {/* @plantilla-hasta(servicios) */}
                            {links.map((l) => (
                              <Link
                                key={l.key}
                                href={l.href}
                                onClick={() => markRead(n)}
                                className="inline-flex h-8 items-center rounded-md border border-border bg-background px-2.5 text-xs font-medium hover:bg-accent max-md:h-10"
                              >
                                {l.label}
                              </Link>
                            ))}
                            {/* @plantilla-desde(formularios) */}
                            {rel?.muteFormId && <MuteFormButton formId={rel.muteFormId} onDone={(r) => actionDone(n, r)} />}
                            {/* @plantilla-hasta(formularios) */}
                          </div>
                        )}
                      </div>
                      {/* Sin asChild: ya leída, el botón queda apagado y no recibe el puntero. */}
                      <Tip content={read ? "Ya está leída" : "Marcar como leída"} className="flex shrink-0 self-start pt-2.5 md:pt-3.5">
                        <button
                          type="button"
                          onClick={() => markRead(n)}
                          disabled={read}
                          aria-label={read ? "Ya está leída" : `Marcar como leída: ${n.title}`}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-30 md:h-9 md:w-9"
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </Tip>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <NotificationsPager total={data.total} page={page} size={NOTIFICATIONS_PAGE_SIZE} hrefFor={hrefFor} />
        </div>
      </div>
    </div>
  );
}
