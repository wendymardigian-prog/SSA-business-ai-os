import type { ManualChapter } from "@/lib/manual/parse";
import { searchManual } from "@/lib/manual/search";
import { NAV_ITEMS, visibleNavItems, type NavFlag } from "@/lib/nav/items";
import { SETTINGS_TABS, visibleSettingsTabs } from "@/lib/settings/tabs";

/**
 * La ayuda del conector MCP (docs/mcp.md, «Centro de ayuda»). PURO: recibe el manual ya leído, la dirección de la app y
 * lo que la persona puede ver; la herramienta solo lo compone. Lo usa también el modo «solo ayuda» (quien no tiene
 * «Usar el MCP»): nada de acá lee datos del negocio.
 */

export interface HelpScreen {
  nombre: string;
  ruta: string;
  link: string;
  seccion: string;
}

/** Mi cuenta no está en el menú lateral (se abre desde el pie) pero cualquiera la tiene. */
const ACCOUNT_SCREENS: Array<{ nombre: string; ruta: string }> = [
  { nombre: "Mi cuenta: perfil", ruta: "/dashboard/cuenta" },
  { nombre: "Mi cuenta: notificaciones", ruta: "/dashboard/cuenta?tab=notificaciones" },
  { nombre: "Mi cuenta: conexiones (Claude, Google, Fathom)", ruta: "/dashboard/cuenta?tab=conexiones" },
];

export function screenLink(baseUrl: string, ruta: string): string {
  return `${baseUrl.replace(/\/+$/, "")}${ruta.startsWith("/") ? ruta : `/${ruta}`}`;
}

/**
 * Las pantallas que la persona puede abrir, con su link directo. Sale de las MISMAS reglas que el menú lateral
 * (`visibleNavItems`) y las pestañas de Ajustes (`visibleSettingsTabs`): nunca lista una pantalla que su rol no ve.
 */
export function visibleScreens(input: {
  baseUrl: string;
  can: (key: string) => boolean;
  permissionKeys: string[];
  flags: Partial<Record<NavFlag, boolean>>;
}): HelpScreen[] {
  const out: HelpScreen[] = [];
  const settingsTabs = visibleSettingsTabs(input.can);
  const flags = { ...input.flags, settings: settingsTabs.length > 0 };
  for (const item of visibleNavItems(NAV_ITEMS, { permissionKeys: input.permissionKeys, flags })) {
    // Ajustes se abre por la primera pestaña que la persona ve (un Member no abre General).
    if (item.href === "/dashboard/settings") continue;
    out.push({ nombre: item.name, ruta: item.href, link: screenLink(input.baseUrl, item.href), seccion: "Menú" });
  }
  for (const tab of settingsTabs) {
    out.push({ nombre: `Ajustes: ${tab.name}`, ruta: tab.href, link: screenLink(input.baseUrl, tab.href), seccion: "Ajustes" });
  }
  for (const s of ACCOUNT_SCREENS) out.push({ ...s, link: screenLink(input.baseUrl, s.ruta), seccion: "Mi cuenta" });
  return out;
}

/** Filtra pantallas por palabras (sin tildes ni mayúsculas) en el nombre o la ruta. */
export function filterScreens(screens: HelpScreen[], buscar: string | null | undefined): HelpScreen[] {
  const norm = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const words = norm(buscar ?? "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return screens;
  return screens.filter((s) => {
    const hay = norm(`${s.nombre} ${s.ruta}`);
    return words.some((w) => hay.includes(w));
  });
}

/** El nombre visible de una ruta del manual (el del menú o de Ajustes), o la ruta si no está en ninguno. */
function screenName(ruta: string): string {
  return NAV_ITEMS.find((i) => i.href === ruta)?.name ?? SETTINGS_TABS.find((t) => t.href === ruta)?.name ?? ruta;
}

function chapterScreens(chapter: ManualChapter | undefined, baseUrl: string): Array<{ nombre: string; link: string }> {
  return (chapter?.pantallas ?? []).map((ruta) => ({ nombre: screenName(ruta), link: screenLink(baseUrl, ruta) }));
}

export type HelpAnswer =
  | {
      kind: "index";
      motivo: "indice" | "sin_coincidencias";
      capitulos: Array<{ capitulo: string; titulo: string; resumen: string; pantallas: Array<{ nombre: string; link: string }> }>;
    }
  | {
      kind: "sections";
      secciones: Array<{ capitulo: string; titulo: string; seccion: string; texto: string }>;
      pantallas: Array<{ capitulo: string; nombre: string; link: string }>;
      recortado: boolean;
    };

/**
 * Buscar en el manual y las guías. Sin consulta ni capítulo: el índice. Con capítulo: ese capítulo. Con consulta: las
 * secciones que más coinciden. Si nada coincide, el índice (nunca una respuesta vacía). Cada resultado trae el link a
 * las pantallas que explica su capítulo, para abrirlas o mostrárselas a la persona.
 */
export function answerHelp(chapters: readonly ManualChapter[], baseUrl: string, input: { consulta?: string | null; capitulo?: string | null }): HelpAnswer {
  const bySlug = new Map(chapters.map((c) => [c.slug, c]));
  const result = searchManual(chapters, input);
  if (result.kind === "index") {
    return {
      kind: "index",
      motivo: result.reason === "empty" ? "indice" : "sin_coincidencias",
      capitulos: result.index.map((e) => ({ ...e, pantallas: chapterScreens(bySlug.get(e.capitulo), baseUrl) })),
    };
  }
  const seen = new Set<string>();
  const pantallas: Array<{ capitulo: string; nombre: string; link: string }> = [];
  for (const hit of result.hits) {
    if (seen.has(hit.capitulo)) continue;
    seen.add(hit.capitulo);
    for (const p of chapterScreens(bySlug.get(hit.capitulo), baseUrl)) pantallas.push({ capitulo: hit.capitulo, ...p });
  }
  return { kind: "sections", secciones: result.hits, pantallas, recortado: result.truncated };
}
