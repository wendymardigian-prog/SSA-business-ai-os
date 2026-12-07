"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, MessageSquare, X } from "lucide-react";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { WorkspaceSwitcher, type WorkspaceItem } from "@/components/workspace-switcher";
import { NavLinks, type NavFlags } from "@/components/sidebar";
import type { NavFavorites } from "@/lib/nav/items";
import { ProfileMenu, type ProfileUser } from "@/components/profile-menu";
import { useDraftCounts, visibleDraftCount } from "@/components/drafts/use-draft-counts";
import { draftsQueueHref } from "@/lib/agent/drafts/destination";
import type { PendingDraftCounts } from "@/lib/agent/drafts/pending-count";
import type { Database } from "@/lib/types/database";
import { Tip } from "@/components/ui/tooltip";

type Workspace = Database["public"]["Tables"]["workspaces"]["Row"];

/**
 * Lo que la barra superior necesita saber del workspace (F7).
 *
 * Antes en el celular habia DOS barras: la del layout (nombre del workspace,
 * menu y campana) y la de la pagina (titulo). Ahora hay una sola, la de la
 * pagina, y para poder dibujar el menu y la campana necesita estos datos. El
 * layout los deja en un contexto en vez de pasarlos pagina por pagina: son 22
 * pantallas y ninguna los usa para otra cosa.
 */
export interface DashboardChrome {
  workspace: Workspace;
  user: ProfileUser;
  workspaces: WorkspaceItem[];
  role: string;
  /** Claves del rol resuelto (Etapa 4): el menu filtra por permiso. */
  permissionKeys?: string[];
  /** Condiciones del menú calculadas en el servidor. */
  navFlags?: NavFlags;
  /** La pantalla favorita de cada seccion del menu (00357). */
  navFavorites?: NavFavorites;
  /** La key del dashboard favorito de quien mira (`lib/dashboards/favorite.ts`), o null. */
  dashboardFavorite?: string | null;
  unreadNotifications: number;
  draftCounts?: PendingDraftCounts;
  /**
   * La zona horaria de QUIEN MIRA (no la del negocio): ya resuelta por el
   * servidor (lib/user-timezone.ts), con el respaldo a `workspace.timezone`
   * aplicado. Todo lo que muestra, filtra o agrupa fechas para esta persona
   * usa esta zona, nunca `workspace.timezone` directo.
   */
  viewerTimezone: string;
}

const ChromeContext = createContext<DashboardChrome | null>(null);

export function DashboardChromeProvider({
  value,
  children,
}: {
  value: DashboardChrome;
  children: ReactNode;
}) {
  return <ChromeContext.Provider value={value}>{children}</ChromeContext.Provider>;
}

/**
 * Los datos del workspace para la barra.
 *
 * Devuelve null fuera del layout del dashboard (por ejemplo en un test o en una
 * pantalla suelta): la barra se dibuja igual, sin menu ni campana.
 */
export function useDashboardChrome(): DashboardChrome | null {
  return useContext(ChromeContext);
}

/**
 * El workspace ACTIVO (el del selector). Una persona puede estar en dos
 * negocios y la RLS le deja leer los dos: toda consulta del navegador que
 * liste filas de un negocio filtra por este id. Null fuera del layout del
 * dashboard.
 */
export function useActiveWorkspaceId(): string | null {
  return useDashboardChrome()?.workspace.id ?? null;
}

/**
 * La zona horaria de quien mira. Fuera del layout del dashboard (un test, una
 * pantalla suelta) cae a UTC: nunca null, para que quien la usa no tenga que
 * manejar ese caso en cada pantalla.
 */
export function useViewerTimezone(): string {
  return useDashboardChrome()?.viewerTimezone ?? "UTC";
}

/**
 * El boton de menu del celular, con su cajon.
 *
 * Vivia en MobileTopBar. Ahora vive adentro de la barra de la pagina, que es
 * la unica que queda.
 */
export function MobileMenuButton({ chrome }: { chrome: DashboardChrome }) {
  const pathname = usePathname();
  // El menu queda abierto solo en la pantalla donde se abrio: cambiar de
  // pantalla (tambien con "atras") lo cierra sin un efecto.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const setOpen = (next: boolean) => setOpenAt(next ? pathname : null);
  const drafts = useDraftCounts(chrome.workspace.id, chrome.draftCounts, "mobile-drafts");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenAt(null);
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir el menú"
        aria-expanded={open}
        className="-ml-1 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg hover:bg-accent md:hidden"
      >
        <Menu className="h-5 w-5" aria-hidden />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <button type="button" aria-label="Cerrar el menú" onClick={() => setOpen(false)} className="absolute inset-0 bg-black/40" />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-sidebar shadow-xl">
            <div className="flex items-center gap-1 border-b border-sidebar-border px-2 py-2">
              <div className="min-w-0 flex-1">
                <WorkspaceSwitcher current={chrome.workspace} workspaces={chrome.workspaces} />
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Cerrar el menú"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-sidebar-foreground hover:bg-sidebar-accent"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            {/* flex flex-col: para que el bloque del fondo del menu (Integraciones, Ajustes) se empuje con mt-auto tambien aca. */}
            <nav className="flex flex-1 flex-col space-y-1 overflow-y-auto p-3">
              <NavLinks role={chrome.role} permissionKeys={chrome.permissionKeys} navFlags={chrome.navFlags} navFavorites={chrome.navFavorites} drafts={drafts} onNavigate={() => setOpen(false)} />
            </nav>
            <div className="border-t border-sidebar-border p-3">
              <ProfileMenu user={chrome.user} showMyLinks={(chrome.permissionKeys ?? []).includes("affiliates.use")} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * La campana y los borradores (un globo de chat con su numero), del lado derecho de la barra.
 *
 * Solo en el celular: en la computadora los dos viven al pie del menu lateral,
 * donde los dejo el rediseño del menu.
 */
export function MobileChromeActions({ chrome }: { chrome: DashboardChrome }) {
  const drafts = useDraftCounts(chrome.workspace.id, chrome.draftCounts, "mobile-drafts-actions");
  const waiting = visibleDraftCount(drafts);

  return (
    <div className="flex items-center gap-1 md:hidden">
      {waiting > 0 && (
        <Tip asChild content="Borradores esperando">
          <Link
            href={draftsQueueHref(drafts)}
            aria-label={`${waiting} ${waiting === 1 ? "borrador esperando" : "borradores esperando"}. Ir a la cola`}
            className="relative flex min-h-11 min-w-11 items-center justify-center rounded-lg p-2 text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          >
            {/* Un globo de chat con el numero arriba, como la campana: un numero
                suelto en la barra no decia de que era. */}
            <MessageSquare className="h-4 w-4 shrink-0" aria-hidden />
            <span
              aria-hidden
              className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground"
            >
              {waiting > 99 ? "99+" : waiting}
            </span>
          </Link>
        </Tip>
      )}
      <NotificationBell workspaceId={chrome.workspace.id} initialUnread={chrome.unreadNotifications} />
    </div>
  );
}
