/**
 * Ítems del menú lateral, como datos puros (F13). Es la fuente única del orden
 * y los nombres; el sidebar les pone el ícono. Testeable sin React.
 *
 * Bloque N (requerimientos v2.0, seccion 4): el menu pasa de lista plana a
 * grupos con titulo. Dashboards y Bandeja quedan sueltos arriba.
 * `navSections` hace el agrupamiento real.
 *
 * Plano formularios-ui (D1-D4): las herramientas de uso menos diario van a la
 * seccion "Herramientas", que se colapsa (Automatizaciones, Agentes IA, Ajustes...). Conocimiento, Recursos e Integraciones salen del menu:
 * Conocimiento se abre desde Agentes IA (boton de la barra) y Recursos e
 * Integraciones son pestañas de Ajustes. Sus rutas siguen andando.
 *
 * Broadcasts, Sequences y Comentarios (antes Growth) NO estan aca: son sub-pestañas de Inbox
 * (components/comunicacion/section-tabs.tsx). Inbox es el hub de comunicacion,
 * y las tres son formas de mandar o provocar mensajes, no secciones aparte.
 * Channels tampoco: sale del menu (D3), pero la pantalla se conserva entera y
 * se llega desde el detalle de Zernio/Evolution en Integraciones.
 */
import { settingsEntryHref } from "@/lib/settings/tabs";

export type NavGroupId = "inicio" | "adquisicion" | "ventas" | "servicio" | "herramientas";

export interface NavGroupMeta {
  id: NavGroupId;
  /** null = sin titulo: son los items sueltos de arriba (`inicio`). */
  title: string | null;
  /**
   * El titulo es un boton que abre y cierra el grupo. Desde el 9/11/2026 lo son todos los que tienen
   * titulo, y cada uno puede tener una pantalla favorita (`user_preferences.nav_favorites`).
   */
  collapsible?: boolean;
}

/** El orden de los grupos, tal cual se renderizan. */
export const NAV_GROUPS: NavGroupMeta[] = [
  { id: "inicio", title: null },
  { id: "adquisicion", title: "Adquisición", collapsible: true },
  // Contactos, Agenda, Llamadas y Ventas (Etapa 5).  @plantilla-quitar(llamadas,ventas)
  // @plantilla-sin(llamadas,ventas): // Contactos y Agenda.
  { id: "ventas", title: "Ventas", collapsible: true },
  // Servicio al cliente (9/11/2026): lo que pasa despues de la venta (Clientes, Portal y Afiliados).  @plantilla-quitar(ventas)
  { id: "servicio", title: "Servicio al cliente", collapsible: true }, // @plantilla-quitar(ventas)
  { id: "herramientas", title: "Herramientas", collapsible: true },
];

/** Condiciones del menú que se calculan en el servidor (no son un permiso). */
export type NavFlag = "eod" | "settings" | "inbox" | "services";

export interface NavItemMeta {
  name: string;
  href: string;
  icon: string;
  group: NavGroupId;
  /**
   * Visible si la persona tiene ALGUNO de estos permisos. Owner y Admin los tienen
   * todos. Sin esta lista, el item se muestra a cualquier miembro (Recursos).
   * Ya no hay "solo para admins": cada item pide el permiso de lo que abre.
   */
  permissions?: string[];
  /**
   * Otras rutas que TAMBIEN dejan este item marcado como activo (N4), ademas
   * de su propio `href`. Lo resuelve `lib/nav/active.ts`: gana, entre todos
   * los items, el candidato (href o alsoActiveOn) mas largo que matchee.
   */
  alsoActiveOn?: string[];
  /**
   * Visible solo si la condición calculada en el servidor es verdadera, también para
   * Owner y Admin.
   * "Mi reporte del día" aparece si la persona está en la audiencia de  @plantilla-quitar(formularios)
   * algún reporte de fin de día publicado (`lib/eod/nav-flag.ts`).  @plantilla-quitar(formularios)
   */
  requires?: NavFlag;
}

/**
 * Pantallas que NO cuelgan del menu lateral: se abren desde el menu de usuario
 * del pie (Mi cuenta, 00273). En ellas ningun item del menu queda marcado, y
 * esta bien: es lo de la persona, no una seccion del negocio.
 */
export const PROFILE_MENU_ROUTES: readonly string[] = [
  "/dashboard/cuenta",
  "/dashboard/notificaciones", // La marca su propia fila del pie del menú («Notificaciones»), no un ítem del catálogo.
  "/dashboard/mis-links", // Servicios A1 (F103): se abre desde el menu de usuario. @plantilla-quitar(ventas)
];

export const NAV_ITEMS: NavItemMeta[] = [
  // El item lleva a `/dashboard/dashboards`, que redirige al dashboard por defecto
  // (Meta Ads si esta conectado, si no Chat: `lib/dashboards/default.ts`).
  // alsoActiveOn: el mismo prefijo, para que las pantallas de dashboards (chat, ads,
  // content, unified y sus detalles) dejen marcado este item (N4).
  { name: "Dashboards", href: "/dashboard/dashboards", icon: "LayoutGrid", permissions: ["dashboards.general.view", "dashboards.chat.view", "dashboards.content.view", "dashboards.agenda.view", "dashboards.ads.view", "dashboards.unified.view", "calls.view"], group: "inicio", alsoActiveOn: ["/dashboard/dashboards"] }, // @plantilla-quitar(llamadas)
  // @plantilla-sin(llamadas): { name: "Dashboards", href: "/dashboard/dashboards", icon: "LayoutGrid", permissions: ["dashboards.chat.view", "dashboards.content.view", "dashboards.agenda.view", "dashboards.ads.view", "dashboards.unified.view"], group: "inicio", alsoActiveOn: ["/dashboard/dashboards"] },
  // La cola de borradores y las sub-pestañas de la bandeja (broadcasts,
  // sequences, growth) son la misma seccion: dejan Bandeja marcada (N4).
  // La bandeja no tiene claves: aparece si el rol ve al menos una cuenta conectada (`canUseInbox`, 00249).
  { name: "Bandeja", href: "/dashboard/inbox", icon: "MessageSquare", requires: "inbox", group: "inicio", alsoActiveOn: ["/dashboard/drafts", "/dashboard/broadcasts", "/dashboard/sequences", "/dashboard/comentarios", "/dashboard/growth"] },
  // @plantilla-desde(formularios)
  // Reporte de fin de día (E10): completarlo no necesita permiso, alcanza con estar en
  // la audiencia de un EOD publicado. Por eso es una condición del servidor y no un permiso.
  { name: "Mi reporte del día", href: "/dashboard/eod", icon: "ListChecks", group: "inicio", requires: "eod" },
  // @plantilla-hasta(formularios)

  { name: "Contenido", href: "/dashboard/content", icon: "Clapperboard", permissions: ["content.view"], group: "adquisicion" },
  // Social: el perfil de cada red y sus publicaciones. Se ve con el permiso
  // `social.view` (F78): Owner y Admin lo tienen siempre, y un rol
  // personalizado se lo puede dar a un Member.
  { name: "Social", href: "/dashboard/social", icon: "Grid3x3", permissions: ["social.view"], group: "adquisicion" },
  // Anuncios: la tabla de campañas, conjuntos y anuncios, con el mismo permiso que el dashboard de Meta Ads.
  // Los detalles de cada fila siguen colgando de Dashboards, y ahi queda marcado ese item.
  { name: "Anuncios", href: "/dashboard/anuncios", icon: "Megaphone", permissions: ["dashboards.ads.view"], group: "adquisicion" },

  { name: "Contactos", href: "/dashboard/contacts", icon: "Users", permissions: ["contacts.view"], group: "ventas" },
  // Agenda (Etapa 4, F8): abre directo las agendas. La configuracion va
  // detras del engranaje de esa pantalla, no del menu.
  { name: "Agenda", href: "/dashboard/agenda", icon: "CalendarDays", permissions: ["scheduling.use", "bookings.view"], group: "ventas" },
  // @plantilla-desde(llamadas)
  // Llamadas (Fathom + analizador): menu propio (decision 151), debajo de
  // Agenda. Se ve con `calls.view`; un Member de sistema lo tiene (decision 152).
  { name: "Grabaciones", href: "/dashboard/llamadas", icon: "PhoneCall", permissions: ["calls.view"], group: "ventas" },
  // @plantilla-hasta(llamadas)
  // @plantilla-desde(ventas)
  // Ventas y pagos (Etapa 5, F8): abre la lista de ventas, SIN engranaje. Los
  // productos y las reglas de asignacion viven en Ajustes. Va despues de
  // Llamadas: ese lugar ya estaba fijado por su test.
  { name: "Ventas", href: "/dashboard/ventas", icon: "CircleDollarSign", permissions: ["sales.view"], group: "ventas", alsoActiveOn: ["/dashboard/ventas"] },
  // @plantilla-hasta(ventas)
  // @plantilla-desde(finanzas,comisiones)
  // Finanzas (Extra I): gastos, recurrentes, proveedores y el panel. Va al final del grupo para no mover el
  // orden de los demas items. Se ve con `expenses.view` O con `commissions.view` (cambio aprobado M9: el Member
  // de sistema ve sus propias comisiones); adentro, cada pestana pide su clave.
  { name: "Finanzas", href: "/dashboard/finanzas", icon: "Wallet", permissions: ["expenses.view", "commissions.view"], group: "ventas", alsoActiveOn: ["/dashboard/finanzas"] },
  // @plantilla-hasta(finanzas,comisiones)
  // @plantilla-desde(servicios)
  // Servicio al cliente (9/11/2026, antes en Ventas). Clientes (F26): solo con el modulo prendido en el negocio
  // (bandera `services` = workspaces.services_enabled).
  { name: "Clientes", href: "/dashboard/clientes", icon: "GraduationCap", permissions: ["services.view"], requires: "services", group: "servicio" },
  // Portal (F35, F43): los programas del portal y sus ajustes, con el modulo prendido.
  { name: "Portal", href: "/dashboard/portal", icon: "AppWindow", permissions: ["portal.view", "portal.sections", "portal.access_rules", "portal.settings", "portal.points"], requires: "services", group: "servicio" },
  // @plantilla-hasta(servicios)
  // Afiliados (Servicios A1, F105): no depende del modulo de Servicios, asi que la seccion aparece aunque este apagado.
  // Lo ve quien tiene el resumen o las reglas; «Mis links» (affiliates.use) va en el menu de usuario, no aca.
  { name: "Afiliados", href: "/dashboard/afiliados", icon: "Handshake", permissions: ["affiliates.view_all", "affiliates.settings"], group: "servicio" }, // @plantilla-quitar(ventas)

  // Herramientas (plano formularios-ui, D1). Orden fijo:
  // Tareas, Automatizaciones, Formularios, Diseñador IA, Agentes IA y Ajustes. Cada item pide el permiso de lo que abre.  @plantilla-quitar(tareas,formularios)
  // @plantilla-sin(tareas,formularios): // Automatizaciones, Diseñador IA, Agentes IA y Ajustes. Cada item pide el permiso de lo que abre.
  // @plantilla-desde(tareas)
  // Tareas (Extra A): el trabajo pendiente del equipo. Se ve con `tasks.view`: el Member de sistema lo tiene
  // (ve las que creo, tiene a cargo o sigue). Se mudo de los sueltos de arriba a Herramientas.
  { name: "Tareas", href: "/dashboard/tareas", icon: "ListTodo", permissions: ["tasks.view"], group: "herramientas" },
  // @plantilla-hasta(tareas)
  { name: "Automatizaciones", href: "/dashboard/flows", icon: "GitBranch", permissions: ["flows.view"], group: "herramientas" },
  // @plantilla-desde(formularios)
  // Formularios (personalizado, encuesta, contrato y fin de dia): se ve con `forms.view`.
  // El Member de sistema lo tiene (ve las respuestas de los contactos que ve);
  // crear y publicar lo decide `forms.manage`, no el menu.
  { name: "Formularios", href: "/dashboard/formularios", icon: "ClipboardList", permissions: ["forms.view"], group: "herramientas" },
  // @plantilla-hasta(formularios)
  // @plantilla-desde(disenador)
  // Diseñador IA: diseños, plantillas y sus generaciones. Se ve con `designer.view` (el Member de sistema lo
  // tiene: cambio aprobado M12). Las pantallas de edición y los ajustes viven debajo de esta ruta.
  { name: "Diseñador IA", href: "/dashboard/disenos", icon: "Sparkles", permissions: ["designer.view"], group: "herramientas" },
  // @plantilla-hasta(disenador)
  // Agentes IA: Conocimiento ya no es un item (D3): se abre con el boton "Conocimiento" de la
  // barra de esta pantalla (lib/nav/page-actions.ts), y mientras esta abierto queda marcado Agentes IA.
  { name: "Agentes IA", href: "/dashboard/agents", icon: "Bot", permissions: ["agents.view"], group: "herramientas", alsoActiveOn: ["/dashboard/knowledge", "/dashboard/asistente"] },
  // Ajustes (D4): Recursos e Integraciones son pestañas de Ajustes y ya no son items. Se ve para quien
  // tenga al menos una pestaña (`requires: "settings"`, lo calcula el layout con `visibleSettingsTabs`):
  // un Member entra directo a Recursos. En cualquier pestaña, y en /dashboard/channels (que cuelga de
  // Integraciones y no tiene item propio), queda marcado Ajustes.
  { name: "Ajustes", href: "/dashboard/settings", icon: "Settings", requires: "settings", group: "herramientas", alsoActiveOn: ["/dashboard/channels"] },
];

/**
 * Los items que ve una persona con estos permisos (F8).
 *
 * Es la regla del menu en un solo lugar, sin React: cada item pide ALGUNO de sus
 * `permissions` (Owner y Admin los tienen todos), y `requires` es una condicion que
 * calcula el servidor y vale tambien para ellos.
 */
export function visibleNavItems<T extends Pick<NavItemMeta, "permissions" | "requires">>(
  items: T[],
  viewer: { permissionKeys: string[]; flags?: Partial<Record<NavFlag, boolean>> },
): T[] {
  return items.filter((item) => {
    if (item.requires && viewer.flags?.[item.requires] !== true) return false;
    if (item.permissions) return item.permissions.some((key) => viewer.permissionKeys.includes(key));
    return true;
  });
}

export interface NavSection<T> {
  group: NavGroupId;
  title: string | null;
  /** El titulo es un boton que abre y cierra el grupo (plano formularios-ui F2; todas desde el 9/11/2026). */
  collapsible: boolean;
  items: T[];
  /**
   * Colapsado (N3), el titulo del grupo se esconde y en su lugar va una
   * linea fina. `true` para toda seccion salvo la primera que queda visible:
   * nunca hay una linea antes de la primera (arriba del todo no hace falta
   * separar de nada), ni una de mas si un grupo quedo vacio y no se
   * renderizo.
   */
  separatorBefore: boolean;
}

/**
 * Agrupa items YA FILTRADOS (por `visibleNavItems`) segun `NAV_GROUPS`.
 *
 * Un grupo sin ningun item visible no se devuelve: un titulo sin nada debajo
 * es un bug visual (N1). El orden es siempre el de `NAV_GROUPS`, nunca el de
 * aparicion en `items`.
 */
export function navSections<T extends Pick<NavItemMeta, "group">>(items: T[]): NavSection<T>[] {
  const visibles = NAV_GROUPS.map((g) => ({
    group: g.id,
    title: g.title,
    collapsible: g.collapsible === true,
    items: items.filter((item) => item.group === g.id),
  })).filter((section) => section.items.length > 0);

  return visibles.map((section, idx) => ({ ...section, separatorBefore: idx > 0 }));
}

/**
 * El tooltip de un item colapsado (N3): nombre y, si el grupo tiene titulo,
 * el grupo. Los sueltos (`inicio`) no agregan nada: ya se
 * distinguen por su posicion (arriba del todo).
 */
export function navItemTooltip(item: Pick<NavItemMeta, "name" | "group">): string {
  const group = NAV_GROUPS.find((g) => g.id === item.group);
  return group?.title ? `${item.name} · ${group.title}` : item.name;
}

/**
 * A donde lleva un item para esta persona. Casi siempre es su `href`; "Ajustes" lleva a la primera
 * pestaña que la persona ve (un Member no puede abrir General: entra por Recursos).
 */
export function navItemHref(item: Pick<NavItemMeta, "href" | "requires">, viewer: { permissionKeys: string[] }): string {
  return item.requires === "settings" ? settingsEntryHref((key) => viewer.permissionKeys.includes(key)) : item.href;
}

/** Las pantallas favoritas de cada seccion: grupo -> href de un item de ese grupo. */
export type NavFavorites = Partial<Record<NavGroupId, string>>;

/** Los grupos que se abren y cierran (y por eso pueden tener favorita), en orden. */
export const COLLAPSIBLE_GROUPS: NavGroupId[] = NAV_GROUPS.filter((g) => g.collapsible).map((g) => g.id);

/** El href es un item de ESE grupo (lista blanca: una favorita nunca es una URL libre). */
export function isFavoriteCandidate(group: string, href: unknown): href is string {
  if (typeof href !== "string") return false;
  if (!COLLAPSIBLE_GROUPS.includes(group as NavGroupId)) return false;
  return NAV_ITEMS.some((item) => item.group === group && item.href === href);
}

/** Lee lo guardado y descarta lo que no sea un grupo colapsable con un item suyo. Nunca lanza. */
export function parseNavFavorites(raw: unknown): NavFavorites {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: NavFavorites = {};
  for (const [group, href] of Object.entries(raw as Record<string, unknown>)) {
    if (isFavoriteCandidate(group, href)) out[group as NavGroupId] = href;
  }
  return out;
}

/**
 * A donde lleva el click en el titulo de una seccion: su favorita, si la persona la ve en esa seccion (y la
 * seccion queda abierta). Sin favorita (o con una que ya no ve), `null`: el titulo solo abre o cierra.
 * La flechita del encabezado nunca navega: solo abre o cierra (9/11/2026).
 */
export function sectionTitleTarget<T extends Pick<NavItemMeta, "href" | "requires">>(
  section: Pick<NavSection<T>, "group" | "collapsible" | "items">,
  favorites: NavFavorites,
  viewer: { permissionKeys: string[] },
): string | null {
  if (!section.collapsible) return null;
  const favorite = favorites[section.group];
  if (!favorite) return null;
  const item = section.items.find((i) => i.href === favorite);
  return item ? navItemHref(item, viewer) : null;
}
