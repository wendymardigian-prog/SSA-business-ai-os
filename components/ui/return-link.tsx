"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, type MouseEvent, type ReactNode } from "react";
import { RETURN_PARAM, currentPath, returnHref, safeInternalPath, withReturnTo } from "@/lib/ui/return-to";

const STORAGE_PREFIX = "ssa:return:";

/**
 * La flecha «Volver» de una ficha (8/12/2026). Vuelve a la dirección que trajo la ficha en `?volver=` (la lista con
 * sus filtros, o la pantalla de donde se abrió); sin eso, a `fallback`, la lista de siempre.
 *
 * Si la ficha cambia su propia dirección (una pestaña, un `?tab=`) y pierde el `?volver=`, la vuelta se recuerda en el
 * `sessionStorage` de esa pestaña del navegador y se usa al hacer clic. El link que se dibuja es siempre el mismo en el
 * servidor y en el navegador (no hay diferencias al hidratar).
 */
export function ReturnLink({
  fallback,
  className,
  children,
  "aria-label": ariaLabel,
  title,
}: {
  fallback: string;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
  title?: string;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const raw = params.get(RETURN_PARAM);
  const fromUrl = safeInternalPath(raw);
  const href = returnHref(raw, fallback);

  useEffect(() => {
    if (!fromUrl) return;
    try {
      window.sessionStorage.setItem(STORAGE_PREFIX + pathname, fromUrl);
    } catch {
      // Sin almacenamiento (navegación privada, bloqueado): la vuelta sigue en la URL.
    }
  }, [fromUrl, pathname]);

  function onClick(e: MouseEvent<HTMLAnchorElement>) {
    if (fromUrl || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    let stored: string | null = null;
    try {
      stored = safeInternalPath(window.sessionStorage.getItem(STORAGE_PREFIX + pathname));
    } catch {
      stored = null;
    }
    if (!stored) return;
    e.preventDefault();
    router.push(stored);
  }

  return (
    <Link href={href} onClick={onClick} className={className} aria-label={ariaLabel} title={title}>
      {children}
    </Link>
  );
}

/**
 * La dirección actual de la pantalla, para armar el link a una ficha con `withReturnTo`. La lee del navegador (los
 * filtros viven en la URL), así que sigue los cambios hechos con `router.push` y con `history.replaceState`.
 */
export function useReturnTo(): (href: string) => string {
  const pathname = usePathname();
  const params = useSearchParams();
  const here = currentPath(pathname, params);
  return (href: string) => withReturnTo(href, here);
}
