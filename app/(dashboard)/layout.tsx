import { getWorkspace } from "@/lib/workspace";
import { brandColorCss, safeBrandColor } from "@/lib/brand";
import { canUseInbox } from "@/lib/inbox/channel-access";
import { getPermissionContext } from "@/lib/auth/guards";
import { countUnreadNotifications } from "@/lib/actions/notifications";
import { countPendingDrafts } from "@/lib/actions/agent-drafts";
import { getSavedViewerTimezone, resolveViewerTimezone } from "@/lib/user-timezone";
import { getDashboardFavorite, getNavFavorites } from "@/lib/nav/favorites";
import { Sidebar } from "@/components/sidebar";
import { DashboardChromeProvider } from "@/components/dashboard-chrome";
import { TimezoneBootstrap } from "@/components/timezone-bootstrap";
import { Suspense } from "react";
import { NavProgress } from "@/components/ui/nav-progress";
import { AssistantDock } from "@/components/assistant/assistant-dock"; // @plantilla-quitar(disenador)
import { eodNavFlag } from "@/lib/eod/nav-flag"; // @plantilla-quitar(formularios)
import { visibleSettingsTabs } from "@/lib/settings/tabs";
import { getMyProfile } from "@/lib/account/profile";
import { getWorkspaceMembers } from "@/lib/workspace-members";
import { MemberAvatarsProvider } from "@/components/account/member-avatars";
import { isModuleEnabled } from "@/lib/services/module"; // @plantilla-quitar(servicios)

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { workspace, user, role, supabase } = await getWorkspace();

  // El conteo se calcula en el servidor para que la campana no arranque en cero
  // y salte a su valor real un instante despues.
  const [{ data: memberships }, unreadNotifications, draftCounts, permissionContext, savedTimezone, hasEod, myProfile, members, navFavorites, dashboardFavorite] = await Promise.all([
    supabase
      .from("workspace_members")
      .select("role, workspaces(id, name, slug, brand_name, brand_logo_path, brand_color)")
      .eq("user_id", user.id),
    countUnreadNotifications(),
    countPendingDrafts(),
    // El menu filtra por permiso (Etapa 4, F8): Owner y Admin tienen todos,
    // asi que para ellos es lo mismo de siempre.
    getPermissionContext(),
    // cache() evita pegarle dos veces a la base: resolveViewerTimezone (abajo)
    // vuelve a llamar a la misma funcion y reusa este resultado.
    getSavedViewerTimezone(),
    // "Mi reporte del día": si la persona está en la audiencia de algún EOD publicado (caché de 60 s). // @plantilla-quitar(formularios)
    eodNavFlag(workspace.id, user.id), // @plantilla-quitar(formularios)
    // @plantilla-sin(formularios): Promise.resolve(false),
    // La foto del menu de usuario (Mi cuenta, 00273).
    getMyProfile(),
    // Las fotos del equipo, para los circulos de cada persona en todo el panel (solo id → URL viaja al navegador).
    getWorkspaceMembers(workspace.id),
    // La pantalla favorita de cada seccion del menu (00357). Nunca lanza: sin ella, {}.
    getNavFavorites(),
    // El dashboard favorito (la chincheta del selector de Dashboards): misma lectura, gracias a cache().
    getDashboardFavorite(),
  ]);
  const memberAvatars: Record<string, string> = {};
  for (const m of members) if (m.avatarUrl) memberAvatars[m.userId] = m.avatarUrl;
  // La propia sale de la sesion (recien subida, antes de que la lista se vuelva a pedir).
  if (myProfile.avatarUrl) memberAvatars[user.id] = myProfile.avatarUrl;
  const profileUser = { ...user, avatarUrl: myProfile.avatarUrl };
  // "Ajustes" se ve para quien tenga al menos una pestaña (plano formularios-ui, D4): Recursos e
  // Integraciones ya no son items del menu, se llega por ahi.
  const navFlags = {
    eod: hasEod,
    settings: visibleSettingsTabs(permissionContext.can).length > 0,
    inbox: canUseInbox(permissionContext.permissions),
    services: isModuleEnabled(workspace as { services_enabled?: boolean | null }), // @plantilla-quitar(servicios)
  };
  const permissionKeys = permissionContext.permissions.keys;
  const viewerTimezone = await resolveViewerTimezone(workspace.timezone);

  // Solo si el negocio tiene color propio: si no, queda el de la instalacion, como siempre.
  const ownColor = safeBrandColor(workspace.brand_color);
  const workspaceColorCss = ownColor ? brandColorCss(ownColor) : null;

  const workspaces = (memberships ?? [])
    .map((m) => ({
      ...(m.workspaces as { id: string; name: string; slug: string; brand_name: string | null; brand_logo_path: string | null; brand_color: string | null }),
      role: m.role,
    }))
    .filter((w) => w.id);

  // En el telefono el menu lateral se esconde y su lugar lo toma la barra
  // superior de cada pantalla (F7): el boton del menu y la campana viven ahi.
  // El layout ya no dibuja una barra propia, asi que no hay dos.
  //
  // h-dvh y no h-screen: en el telefono la barra del navegador aparece y
  // desaparece, y con h-screen el pie de la pantalla queda tapado.
  return (
    <DashboardChromeProvider
      value={{ workspace, user: profileUser, workspaces, role, permissionKeys, navFlags, navFavorites, dashboardFavorite, unreadNotifications, draftCounts, viewerTimezone }}
    >
      <MemberAvatarsProvider avatars={memberAvatars}>
      <TimezoneBootstrap hasSaved={savedTimezone !== null} />
      {/* La barra de carga del panel (lib/ui/nav-progress.ts). En Suspense: lee la búsqueda de la URL. */}
      <Suspense fallback={null}>
        <NavProgress />
      </Suspense>
      {/* El color de ESTE negocio (00266) pisa el de la instalacion que pone app/layout.tsx: va despues, con los mismos selectores. */}
      {workspaceColorCss && <style dangerouslySetInnerHTML={{ __html: workspaceColorCss }} />}
      <div className="flex h-dvh">
        <Sidebar
          workspace={workspace}
          user={profileUser}
          role={role}
          permissionKeys={permissionKeys}
          workspaces={workspaces}
          unreadNotifications={unreadNotifications}
          draftCounts={draftCounts}
          navFlags={navFlags}
          navFavorites={navFavorites}
        />
        {/*
          `relative` no es decoracion. Los textos solo para lectores de
          pantalla (`sr-only`) son `position: absolute`; sin un ancestro
          posicionado se ubican respecto de la pagina entera, en el lugar
          donde caerian dentro del contenido largo, y estiran el documento:
          la pagina completa scrollea y deja un espacio vacio abajo. Con
          `relative` quedan adentro de <main>, que ya recorta lo que se sale.
        */}
        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{children}</main>
        {/* @plantilla-desde(disenador) */}
        {/* El asistente del equipo: botón flotante y, abierto, panel acoplado a la derecha. Solo con «Usar el asistente». */}
        {permissionContext.can("assistant.use") && <AssistantDock />}
        {/* @plantilla-hasta(disenador) */}
      </div>
      </MemberAvatarsProvider>
    </DashboardChromeProvider>
  );
}
