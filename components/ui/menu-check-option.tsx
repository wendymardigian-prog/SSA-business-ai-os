"use client";

import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Una opción de un menú de filtros de VARIAS opciones (`FilterMenu` en la barra): una casilla que se prende y se
 * apaga sin cerrar el menú, así se marcan varias de una pasada. Es la pareja de `MenuOption` (una sola opción, que
 * cierra al elegir). Es un `<button>`: el menú la recorre con las flechas igual que al resto (`lib/ui/menu-keys.ts`).
 */
export function MenuCheckOption({
  checked,
  onToggle,
  title,
  description,
  leading,
  trailing,
}: {
  checked: boolean;
  onToggle: () => void;
  title: string;
  /** Una línea de explicación debajo del nombre. */
  description?: string | null;
  leading?: ReactNode;
  /** Un dato chico a la derecha (cuántos hay). */
  trailing?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={checked}
      onClick={onToggle}
      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-accent focus:bg-accent focus:outline-none"
    >
      <span
        aria-hidden
        className={cn(
          "grid h-4 w-4 shrink-0 place-items-center rounded border",
          checked ? "border-primary bg-primary text-primary-foreground" : "border-input",
        )}
      >
        {checked && <Check className="h-3 w-3" />}
      </span>
      {leading}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        {description && <span className="block text-xs text-muted-foreground">{description}</span>}
      </span>
      {trailing !== undefined && <span className="text-xs tabular-nums text-muted-foreground">{trailing}</span>}
    </button>
  );
}
