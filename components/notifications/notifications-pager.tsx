"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { paginationInfo } from "@/lib/notifications/page-view";

/**
 * La paginación de abajo de Notificaciones: «51–100 de 2108», primera / anterior / siguiente / última y un campo
 * para escribir la página (se aplica con Enter o al salir del campo). Cada página es un link (`hrefFor`), así el
 * «atrás» del navegador y abrir en otra pestaña funcionan como en cualquier lista.
 */
export function NotificationsPager({ total, page, size, hrefFor }: { total: number; page: number; size: number; hrefFor: (page: number) => string }) {
  const router = useRouter();
  const info = paginationInfo(total, page, size);
  const [draft, setDraft] = useState(String(info.page));
  const [seenPage, setSeenPage] = useState(info.page);
  if (seenPage !== info.page) {
    setSeenPage(info.page);
    setDraft(String(info.page));
  }

  if (total === 0) return null;

  function go() {
    const n = Math.floor(Number(draft));
    if (!Number.isFinite(n)) return setDraft(String(info.page));
    const target = Math.min(Math.max(1, n), info.pages);
    setDraft(String(target));
    if (target !== info.page) router.push(hrefFor(target));
  }

  const first = info.page <= 1;
  const last = info.page >= info.pages;

  return (
    <nav aria-label="Páginas" className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="tabular-nums text-muted-foreground">
        {info.from}–{info.to} de {total}
      </p>
      <div className="flex items-center gap-1">
        <PagerLink href={hrefFor(1)} disabled={first} label="Primera página">
          <ChevronsLeft className="h-4 w-4" aria-hidden />
        </PagerLink>
        <PagerLink href={hrefFor(info.page - 1)} disabled={first} label="Página anterior">
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </PagerLink>
        <label className="flex items-center gap-1.5 px-1 text-muted-foreground">
          <span>Página</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={info.pages}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={go}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                go();
              }
            }}
            aria-label={`Página, de 1 a ${info.pages}`}
            className="h-8 w-14 rounded-md border border-input bg-background px-2 text-center tabular-nums text-foreground max-md:h-10"
          />
          <span className="tabular-nums">de {info.pages}</span>
        </label>
        <PagerLink href={hrefFor(info.page + 1)} disabled={last} label="Página siguiente">
          <ChevronRight className="h-4 w-4" aria-hidden />
        </PagerLink>
        <PagerLink href={hrefFor(info.pages)} disabled={last} label="Última página">
          <ChevronsRight className="h-4 w-4" aria-hidden />
        </PagerLink>
      </div>
    </nav>
  );
}

function PagerLink({ href, disabled, label, children }: { href: string; disabled: boolean; label: string; children: React.ReactNode }) {
  const cls = "flex h-8 w-8 items-center justify-center rounded-lg border border-border max-md:h-10 max-md:w-10";
  if (disabled) {
    return (
      <span aria-disabled="true" aria-label={label} className={cn(cls, "opacity-40")}>
        {children}
      </span>
    );
  }
  return (
    <Link href={href} aria-label={label} title={label} className={cn(cls, "hover:bg-accent")}>
      {children}
    </Link>
  );
}
