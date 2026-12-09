"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, Columns3, List } from "lucide-react";
import type { ContentView } from "@/lib/content/filters";
import { platformLabel } from "@/lib/platforms";
import { ViewToggle } from "@/components/ui/view-toggle";
import { FilterMenu, MenuOption } from "@/components/ui/filter-menu";
import { MenuCheckOption } from "@/components/ui/menu-check-option";
import { csvParamValue } from "@/lib/url-params";

/**
 * Kanban / Calendario / Lista, en la barra superior (F7, F21).
 *
 * La vista vive en la URL y no en el estado del componente: asi se comparte
 * con un link, el boton "atras" hace lo que se espera, y la pagina la lee en
 * el servidor para traer solo lo que esa vista necesita.
 */

const VIEWS: Array<{ value: ContentView; label: string; Icon: typeof Columns3 }> = [
  { value: "kanban", label: "Kanban", Icon: Columns3 },
  { value: "calendar", label: "Calendario", Icon: CalendarDays },
  { value: "list", label: "Lista", Icon: List },
];

export function ContentViewSwitcher({ current }: { current: ContentView }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function go(view: ContentView) {
    const next = new URLSearchParams(params.toString());
    if (view === "kanban") next.delete("vista");
    else next.set("vista", view);
    const query = next.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  }

  return <ViewToggle value={current} onChange={go} options={VIEWS.map(({ value, label, Icon }) => ({ value, label, icon: Icon }))} />;
}

/** Contar piezas o publicaciones. Solo tiene sentido en el calendario. */
export function CountModeSwitcher({ current }: { current: "pieces" | "publications" }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function go(mode: "pieces" | "publications") {
    const next = new URLSearchParams(params.toString());
    if (mode === "pieces") next.delete("contar");
    else next.set("contar", mode);
    router.push(`${pathname}?${next.toString()}`);
  }

  return (
    <label className="flex items-center gap-1.5 text-sm">
      <span className="hidden text-muted-foreground lg:inline">Contar:</span>
      <select
        value={current}
        onChange={(e) => go(e.target.value as "pieces" | "publications")}
        className="h-8 rounded-lg border border-border bg-background px-2 text-sm"
        aria-label="Que se cuenta en el resumen"
      >
        <option value="pieces">Piezas</option>
        <option value="publications">Publicaciones</option>
      </select>
    </label>
  );
}

/**
 * Filtro de Red, en la barra superior (F98).
 *
 * Vale para las tres vistas: el tablero muestra las ideas y piezas que
 * apuntan a esas redes, el calendario sus fechas y la lista sus filas. Vive en
 * la URL (`?red=a,b`) igual que la vista. Se eligen varias a la vez
 * («cualquiera de estas»): el menu queda abierto mientras se marcan.
 */
export function PlatformFilter({ current, platforms }: { current: string[]; platforms: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  if (platforms.length === 0 && current.length === 0) return null;

  function go(selected: string[]) {
    const next = new URLSearchParams(params.toString());
    const value = csvParamValue(selected);
    if (value) next.set("red", value);
    else next.delete("red");
    // Un drawer abierto sigue abierto: el filtro cambia lo de atras, no lo que se esta mirando.
    const query = next.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  }

  // Una red elegida que ya no esta en la lista se sigue viendo para poder quitarla.
  const options = [...new Set([...platforms, ...current])];
  const toggle = (p: string) => go(current.includes(p) ? current.filter((x) => x !== p) : [...current, p]);

  return (
    <FilterMenu
      label="Red"
      value={current.length === 0 ? "Todas" : current.length <= 2 ? current.map(platformLabel).join(", ") : `${current.length} elegidas`}
      active={current.length > 0}
      menuClassName="topbar:w-[220px]"
    >
      <MenuOption checked={current.length === 0} onSelect={() => go([])} title="Todas" />
      {options.map((p) => (
        <MenuCheckOption key={p} checked={current.includes(p)} onToggle={() => toggle(p)} title={platformLabel(p)} />
      ))}
    </FilterMenu>
  );
}
