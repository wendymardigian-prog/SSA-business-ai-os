import { getPermissionContext } from "@/lib/auth/guards";
import { listNotificationsPage } from "@/lib/actions/notifications";
import { parseNotificationCategory, parseNotificationPage, parseNotificationView } from "@/lib/notifications/page-view";
import { sectionsFor } from "@/lib/notifications/preferences";
import { loadNotificationRelated } from "@/lib/notifications/related";
import { NotificationsPage } from "@/components/notifications/notifications-page";

/**
 * Notificaciones a pantalla completa. Como la campana, es de cada persona: no pide ningún permiso y muestra lo
 * mismo que ella (lo propio y lo general, sin lo silenciado en Mi cuenta → Notificaciones; la RLS decide el resto).
 * La categoría (`?categoria=`) es una de las secciones que esta persona ve en Mi cuenta; los botones de cada aviso
 * se cargan solo para la página visible, con su sesión.
 */
export default async function NotificacionesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, ctx] = await Promise.all([searchParams, getPermissionContext()]);
  const isAdmin = ctx.role === "owner" || ctx.role === "admin";
  const categories = sectionsFor({ isAdmin, can: ctx.can }).map((s) => ({ key: s.key, title: s.title }));
  const view = parseNotificationView(params.vista);
  const category = parseNotificationCategory(params.categoria, categories.map((c) => c.key));
  const data = await listNotificationsPage(view, parseNotificationPage(params.pagina), category);
  const related = await loadNotificationRelated(ctx.supabase, ctx.workspace.id, data.items, {
    canMarkAttendance: ctx.can("attendance.manage"),
    canManageForms: ctx.can("forms.manage"),
  });
  return <NotificationsPage workspaceId={ctx.workspace.id} view={view} category={category} categories={categories} data={data} related={related} />;
}
