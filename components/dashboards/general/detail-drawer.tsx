"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { isDrawerKey, type DrawerData, type DrawerKey, type Tone } from "@/lib/dashboards/general/drawers";

/**
 * Los paneles de detalle del dashboard General.
 *
 * El panel abierto vive en la URL (`?detalle=<clave>`) y se cambia con la API
 * del navegador, sin volver a pedirle la página al servidor: los datos de
 * cada panel ya vinieron con la página. Así «atrás» lo cierra y un link lo
 * abre directo.
 */

const DrawerContext = createContext<{ open: (key: DrawerKey) => void } | null>(null);

const PARAM = "detalle";

function writeParam(key: DrawerKey | null) {
  const url = new URL(window.location.href);
  if (key) url.searchParams.set(PARAM, key);
  else url.searchParams.delete(PARAM);
  window.history.pushState(null, "", url.toString());
}

export function DrawerProvider({ drawers, kicker, children }: { drawers: Record<DrawerKey, DrawerData>; kicker: string; children: ReactNode }) {
  // Next sincroniza `useSearchParams` con `history.pushState`: la URL es el estado.
  const raw = useSearchParams().get(PARAM);
  const current: DrawerKey | null = isDrawerKey(raw) ? raw : null;
  const opener = useRef<HTMLElement | null>(null);

  const open = useCallback((key: DrawerKey) => {
    opener.current = document.activeElement as HTMLElement | null;
    writeParam(key);
  }, []);

  const close = useCallback(() => {
    writeParam(null);
    opener.current?.focus?.();
  }, []);

  return (
    <DrawerContext.Provider value={{ open }}>
      {children}
      {current && <DetailDrawer data={drawers[current]} kicker={kicker} onClose={close} />}
    </DrawerContext.Provider>
  );
}

/** Un número que abre su panel. */
export function DrawerButton({
  drawer,
  className,
  children,
  describedBy,
  label,
}: {
  drawer: DrawerKey;
  className?: string;
  children: ReactNode;
  describedBy?: string;
  label?: string;
}) {
  const ctx = useContext(DrawerContext);
  return (
    <button type="button" className={className} aria-describedby={describedBy} aria-label={label} onClick={() => ctx?.open(drawer)}>
      {children}
    </button>
  );
}

const TONE: Record<Exclude<Tone, null>, string> = {
  bad: "text-[var(--bad)]",
  warn: "text-[var(--warn)]",
  good: "text-[var(--good)]",
  muted: "text-muted-foreground",
};

function DetailDrawer({ data, kicker, onClose }: { data: DrawerData; kicker: string; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, data.key]);

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-zinc-900/30" onClick={onClose} aria-hidden />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="general-drawer-title"
        className="absolute inset-y-0 right-0 flex w-full flex-col overflow-hidden bg-card shadow-2xl sm:w-[min(46rem,92vw)] sm:rounded-l-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-border px-5 pb-4 pt-5 sm:px-6">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{kicker}</p>
            <h2 id="general-drawer-title" className="mt-1 text-xl font-semibold">
              {data.title}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-muted text-lg text-foreground hover:bg-muted/70 sm:h-9 sm:w-9"
          >
            ×
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-auto px-5 py-5 sm:px-6">
          <div className="flex flex-wrap gap-x-7 gap-y-4">
            {data.stats.map((st) => (
              <div key={st.label} className="min-w-[9rem]">
                <p className={`text-3xl font-semibold tabular-nums ${st.tone === "muted" ? "text-muted-foreground" : st.tone === "bad" ? TONE.bad : ""}`}>{st.value}</p>
                <p className="text-sm text-foreground/80">{st.label}</p>
                {st.sub && <p className={`text-xs ${st.subTone ? TONE[st.subTone] : "text-muted-foreground"}`}>{st.sub}</p>}
              </div>
            ))}
          </div>

          {data.note && <p className="rounded-[0.625rem] bg-muted px-3.5 py-3 text-[0.8125rem] leading-relaxed text-foreground/80">{data.note}</p>}

          {data.sections.map((sec) => (
            <section key={sec.title} className="space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold">{sec.title}</h3>
                {sec.sub && <span className="text-xs text-muted-foreground">{sec.sub}</span>}
              </div>
              {sec.rows.length === 0 ? (
                <p className="rounded-[0.625rem] border border-dashed border-border p-4 text-center text-sm text-muted-foreground">{sec.empty ?? "No hay nada para mostrar."}</p>
              ) : (
                <div className="max-h-[26rem] overflow-auto rounded-[0.625rem] border border-border" role="table" aria-label={sec.title}>
                  <div
                    role="row"
                    className="sticky top-0 grid gap-2.5 border-b border-border bg-card px-3 py-2 text-[0.6875rem] font-medium text-muted-foreground"
                    style={{ gridTemplateColumns: gridFor(sec.columns.length), minWidth: `${sec.columns.length * 7}rem` }}
                  >
                    {sec.columns.map((c) => (
                      <span key={c.label} role="columnheader" className={c.align === "right" ? "text-right" : undefined}>
                        {c.label}
                      </span>
                    ))}
                  </div>
                  {sec.rows.map((r, i) => {
                    const cells = r.cells.map((c, j) => (
                      <span key={j} role="cell" className={`${c.align === "right" ? "text-right tabular-nums" : ""} ${c.tone ? TONE[c.tone] : ""} ${j === 0 ? "font-medium" : ""} truncate`}>
                        {c.text}
                      </span>
                    ));
                    const cls = "grid gap-2.5 border-b border-border/60 px-3 py-2 text-[0.8125rem] last:border-b-0";
                    const style = { gridTemplateColumns: gridFor(sec.columns.length), minWidth: `${sec.columns.length * 7}rem` };
                    return r.href ? (
                      <Link key={i} href={r.href} role="row" className={`${cls} hover:bg-primary/5 focus-visible:bg-primary/5 focus-visible:outline-none`} style={style}>
                        {cells}
                      </Link>
                    ) : (
                      <div key={i} role="row" className={cls} style={style}>
                        {cells}
                      </div>
                    );
                  })}
                </div>
              )}
              {sec.more && <p className="text-xs text-muted-foreground">{sec.more}</p>}
            </section>
          ))}

          <footer className="space-y-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted-foreground">Se abre con estos filtros:</span>
              {data.filters.map((f) => (
                <span key={f} className="rounded-md bg-muted px-2 py-0.5 text-xs text-foreground/80">
                  {f}
                </span>
              ))}
            </div>
            {data.cta && (
              <Link
                href={data.cta.href}
                className="inline-flex h-11 items-center gap-2 rounded-[0.5625rem] bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 sm:h-10"
              >
                {data.cta.label} →
              </Link>
            )}
          </footer>
        </div>
      </aside>
    </div>
  );
}

/** La primera columna (la persona) más ancha que el resto. */
function gridFor(n: number): string {
  return `minmax(0,1.6fr) repeat(${Math.max(0, n - 1)}, minmax(0,1fr))`;
}
