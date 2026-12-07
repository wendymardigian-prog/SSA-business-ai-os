"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, ChevronDown, Pin } from "lucide-react";
import { activeDashboard, type DashboardOption } from "@/lib/dashboards/available";
import { setDashboardFavorite } from "@/lib/actions/nav-favorites";
import { useDashboardChrome } from "@/components/dashboard-chrome";
import { setSharedDashboardFavorite, useDashboardFavorite } from "@/components/dashboard-favorite-store";
import { cn } from "@/lib/utils";

/**
 * El selector de dashboards, en la barra superior (F48, B2).
 *
 * Un menu desplegable y no una fila de pastillas: son cuatro destinos con
 * nombres largos, y en el celular la fila se iba de pantalla. Cada opcion
 * lleva una linea de que se ve ahi, porque "Unificado" no le dice nada a
 * nadie la primera vez.
 *
 * Siguen siendo links: se pueden abrir en otra pestaña y el navegador los
 * precarga. Lo que cambia es como se muestran.
 *
 * Teclado completo: Enter o Espacio abre, las flechas recorren, Home y End
 * van a los extremos, Esc cierra y devuelve el foco al boton.
 *
 * Cada opcion lleva una chincheta, como el menu lateral: fija ese dashboard como
 * el favorito de la persona, el que abre «Dashboards» (`lib/dashboards/favorite.ts`).
 * Con el teclado se llega con la flecha derecha y se vuelve con la izquierda.
 */

export function DashboardSwitcher({
  options,
  comingSoon = [],
}: {
  options: DashboardOption[];
  /** Los que se anuncian apagados (`comingSoonDashboards`). */
  comingSoon?: DashboardOption[];
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(0);

  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const pinRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // El favorito lo trae el layout; el store lo comparte entre las pantallas (cada una monta su selector).
  const chrome = useDashboardChrome();
  const favorite = useDashboardFavorite(chrome?.dashboardFavorite ?? null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const current = activeDashboard(pathname);
  const label = current?.label ?? "Dashboards";

  // Cerrar al hacer clic afuera. Sin esto el menu queda abierto mientras se
  // usa la pantalla de atras.
  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [open]);

  // El foco entra al menu al abrirlo: si no, tabular sigue por la pantalla
  // de atras y el menu queda flotando sin dueño.
  useEffect(() => {
    if (open) itemRefs.current[focused]?.focus();
  }, [open, focused]);

  if (options.length === 0) return null;

  const openAt = (index: number) => {
    setFocused(index);
    setOpen(true);
  };

  // Se marca al instante y vuelve atras si no se pudo guardar (como las favoritas del menu).
  const togglePin = (key: string) => {
    const previous = favorite;
    const next = favorite === key ? null : key;
    setSharedDashboardFavorite(next);
    setPinError(null);
    startTransition(async () => {
      try {
        const result = await setDashboardFavorite({ key: next, browserTimezone: browserTimezone() });
        if (result.ok) {
          setSharedDashboardFavorite(result.favorite);
        } else {
          setSharedDashboardFavorite(previous);
          setPinError(result.error);
        }
      } catch {
        setSharedDashboardFavorite(previous);
        setPinError("No pude guardar el favorito. Probá de nuevo.");
      }
    });
  };

  const close = (returnFocus = true) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  };

  const onButtonKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openAt(Math.max(0, options.findIndex((o) => o.key === current?.key)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      openAt(options.length - 1);
    }
  };

  const onMenuKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setFocused((i) => (i + 1) % options.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setFocused((i) => (i - 1 + options.length) % options.length);
    } else if (event.key === "ArrowRight") {
      // De la opcion a su chincheta.
      event.preventDefault();
      pinRefs.current[focused]?.focus();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      itemRefs.current[focused]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      setFocused(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setFocused(options.length - 1);
    } else if (event.key === "Tab") {
      // Tabular afuera cierra: el menu no atrapa a nadie.
      setOpen(false);
    }
  };

  return (
    <div className="relative ml-2 flex items-center gap-2">
      {/* Separa el titulo de la pagina de los controles del dashboard. */}
      <span className="hidden h-5 w-px bg-border sm:block" aria-hidden />
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? close(false) : openAt(Math.max(0, options.findIndex((o) => o.key === current?.key))))}
        onKeyDown={onButtonKeyDown}
        className="flex h-8 max-w-[45vw] items-center gap-2 rounded-lg border border-input bg-background px-3 text-[13px] font-medium transition-colors hover:border-disabled-foreground/60 sm:max-w-none"
      >
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: current?.color ?? "var(--primary)" }} aria-hidden />
        <span className="truncate">{label}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Dashboards"
          onKeyDown={onMenuKeyDown}
          // En el celular el boton esta a mitad de la barra, asi que un menu
          // anclado a el se sale de la pantalla: ahi se pega a los bordes.
          className="fixed inset-x-4 top-14 z-50 rounded-xl border border-border bg-popover p-1 shadow-lg sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-1 sm:w-[19rem]"
        >
          <p className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Dashboards
          </p>
          {options.map((option, index) => {
            const active = option.key === current?.key;
            const pinned = option.key === favorite;
            const pinLabel = pinned ? `Quitar ${option.label} como dashboard favorito` : `Fijar ${option.label} como dashboard favorito`;
            return (
              // La fila es un contenedor: la chincheta va al lado del link, nunca adentro (un boton dentro de un <a> no es valido).
              <div key={option.key} className="group/row relative rounded-lg hover:bg-accent focus-within:bg-accent">
                <Link
                  ref={(el) => {
                    itemRefs.current[index] = el;
                  }}
                  href={option.href}
                  role="menuitem"
                  aria-current={active ? "page" : undefined}
                  tabIndex={index === focused ? 0 : -1}
                  onClick={() => setOpen(false)}
                  onFocus={() => setFocused(index)}
                  className="flex items-start gap-2 rounded-lg py-2 pl-2.5 pr-10 focus:outline-none"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{option.label}</span>
                    <span className="block text-xs text-muted-foreground">{option.description}</span>
                  </span>
                  {active && <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
                </Link>
                <button
                  ref={(el) => {
                    pinRefs.current[index] = el;
                  }}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={pinned}
                  aria-label={pinLabel}
                  title={pinLabel}
                  tabIndex={-1}
                  onClick={() => togglePin(option.key)}
                  className={cn(
                    "absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-md transition-opacity hover:bg-background/70 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-edge",
                    pinned ? "text-foreground opacity-100" : "text-muted-foreground opacity-40 sm:opacity-0 sm:group-hover/row:opacity-100",
                  )}
                >
                  <Pin className={cn("h-3.5 w-3.5", pinned && "fill-current")} aria-hidden />
                </button>
              </div>
            );
          })}

          {pinError && (
            <p role="alert" className="px-2.5 py-1.5 text-xs text-destructive">
              {pinError}
            </p>
          )}

          {/* Lo que viene: se anuncia, apagado. Un dashboard que no se ve es un
              dashboard que nadie sabe que va a existir. */}
          {comingSoon.map((option) => (
            <button
              key={option.key}
              type="button"
              disabled
              aria-disabled
              className="flex w-full cursor-not-allowed items-start gap-2 rounded-lg px-2.5 py-2 text-left opacity-55"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{option.label}</span>
                <span className="block text-xs text-muted-foreground">{option.description}</span>
              </span>
              <span className="shrink-0 rounded-full border border-border bg-muted px-[7px] py-0.5 text-[11px] font-medium text-muted-foreground">
                Próximamente
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** La zona del navegador: hace falta solo si la persona todavia no tiene fila de preferencias. */
function browserTimezone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}
