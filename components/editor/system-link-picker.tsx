"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, FileText, Link2, Loader2, Search } from "lucide-react";
import { loadSystemLinkTargets } from "@/lib/actions/system-links";
import { eventLinkHref, formKindLabel, formLinkHref, formLinkLabel, type EventPrefillField, type SystemLinkTargets } from "@/lib/editor/system-links";

/**
 * «Elegir del sistema»: un formulario o contrato publicado (su link PERSONAL) o una agenda (su link para reservar), para
 * poner como destino de un enlace sin escribir `{{form_link…}}` a mano. Reglas en `lib/editor/system-links.ts`.
 *
 * La lista se pide la primera vez que se abre y se reusa en la página (abrirlo de nuevo no vuelve a esperar).
 */

let cached: Promise<{ ok: true; targets: SystemLinkTargets } | { ok: false; error: string }> | null = null;

function loadOnce() {
  if (!cached) {
    cached = loadSystemLinkTargets().then((result) => {
      if (!result.ok) cached = null; // un fallo se puede reintentar
      return result;
    });
  }
  return cached;
}

/** Lo ya cargado (para mostrar el nombre del destino de un enlace existente), sin pedir nada. */
let lastTargets: SystemLinkTargets | null = null;
export function knownSystemLinkTargets(): SystemLinkTargets | null {
  return lastTargets;
}

/** Pide la lista (una sola vez por página) sin abrir el selector: para reconocer un link público pegado a mano. */
export async function ensureSystemLinkTargets(): Promise<SystemLinkTargets | null> {
  const result = await loadOnce();
  if (!result.ok) return null;
  lastTargets = result.targets;
  return result.targets;
}

/**
 * La lista de formularios, contratos y agendas para NOMBRAR los links que ya están en un mensaje (con el nombre de hoy,
 * no el código del link). Se pide solo si `enabled`, una sola vez por página; mientras tanto (o si falla), null.
 */
export function useSystemLinkTargets(enabled: boolean): SystemLinkTargets | null {
  const [targets, setTargets] = useState<SystemLinkTargets | null>(() => lastTargets);
  useEffect(() => {
    if (!enabled || targets) return;
    let alive = true;
    void ensureSystemLinkTargets().then((loaded) => {
      if (alive && loaded) setTargets(loaded);
    });
    return () => {
      alive = false;
    };
  }, [enabled, targets]);
  return targets;
}

export interface SystemLinkPick {
  /** El destino del enlace. */
  href: string;
  /** El texto a usar si no había nada seleccionado. */
  text: string;
  /** Cómo se describe (para avisos). */
  label: string;
}

export function SystemLinkPicker({
  eventFields = [],
  onPick,
  onClose,
}: {
  /** Qué datos de la persona viajan en el link de una agenda (vacío: el link público). */
  eventFields?: readonly EventPrefillField[];
  onPick: (pick: SystemLinkPick) => void;
  onClose: () => void;
}) {
  const [state, setState] = useState<{ status: "loading" } | { status: "error"; error: string } | { status: "ready"; targets: SystemLinkTargets }>({ status: "loading" });
  const [query, setQuery] = useState("");

  useEffect(() => {
    let alive = true;
    void loadOnce().then((result) => {
      if (!alive) return;
      if (result.ok) {
        lastTargets = result.targets;
        setState({ status: "ready", targets: result.targets });
      } else setState({ status: "error", error: result.error });
    });
    return () => {
      alive = false;
    };
  }, []);

  const filtered = useMemo(() => {
    if (state.status !== "ready") return null;
    const q = query.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const match = (text: string) => !q || text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(q);
    return {
      forms: state.targets.forms.filter((f) => match(f.name)),
      events: state.targets.events.filter((e) => match(e.label)),
    };
  }, [state, query]);

  const empty = state.status === "ready" && state.targets.forms.length === 0 && state.targets.events.length === 0;

  return (
    <div className="w-full space-y-2 rounded-md border border-border bg-card p-2" role="dialog" aria-label="Elegir del sistema">
      <div className="flex items-center gap-1.5">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                onClose();
              }
            }}
            aria-label="Buscar un formulario o una agenda"
            placeholder="Buscar un formulario, contrato o agenda"
            className="h-8 w-full rounded-md border border-input bg-background pl-7 pr-2 text-xs"
          />
        </div>
        <button type="button" onClick={onClose} className="h-8 rounded-md px-2 text-xs text-muted-foreground hover:bg-accent">
          Cerrar
        </button>
      </div>

      {state.status === "loading" && (
        <p className="flex items-center gap-2 px-1 py-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Cargando tus formularios y agendas…
        </p>
      )}
      {state.status === "error" && <p className="px-1 py-2 text-xs text-destructive">{state.error}</p>}
      {empty && <p className="px-1 py-2 text-xs text-muted-foreground">Todavía no tenés formularios publicados ni agendas. Cuando los tengas, aparecen acá.</p>}

      {filtered && !empty && (
        <div className="max-h-64 space-y-2 overflow-y-auto">
          {filtered.forms.length > 0 && (
            <div>
              <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Formularios y contratos · link personal</p>
              <ul className="space-y-0.5">
                {filtered.forms.map((f) => (
                  <li key={f.slug}>
                    <button
                      type="button"
                      onClick={() => onPick({ href: formLinkHref(f.slug), text: f.name, label: formLinkLabel(f) })}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent"
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{f.name}</span>
                      <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{formKindLabel(f.type)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {filtered.events.length > 0 && (
            <div>
              <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Agendas{eventFields.length > 0 ? " · con sus datos cargados" : ""}
              </p>
              <ul className="space-y-0.5">
                {filtered.events.map((e) => (
                  <li key={e.url}>
                    <button
                      type="button"
                      onClick={() => onPick({ href: eventLinkHref(e.url, eventFields), text: e.label, label: `Agenda «${e.label}»` })}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent"
                    >
                      <CalendarDays className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="min-w-0 truncate">{e.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {filtered.forms.length === 0 && filtered.events.length === 0 && <p className="px-1 py-2 text-xs text-muted-foreground">Nada coincide con «{query.trim()}».</p>}
        </div>
      )}
      <p className="px-1 text-[11px] text-muted-foreground">
        Un formulario o contrato va con el <b>link personal</b> de cada persona: ya sabe quién es y, si la automatización lo trae, su servicio y su venta.
      </p>
    </div>
  );
}

/**
 * Para un campo de texto (un mensaje de WhatsApp): un botón que abre el selector y pega el link donde está el cursor.
 * El link de una agenda va sin datos: un mensaje no adapta las variables a la URL.
 */
export function InsertSystemLinkButton({ onInsert, disabled }: { onInsert: (text: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        disabled={disabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
      >
        <Link2 className="h-3.5 w-3.5" aria-hidden /> Link del sistema
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-72 max-w-[calc(100vw-2rem)] shadow-lg">
          <SystemLinkPicker
            onClose={() => setOpen(false)}
            onPick={(pick) => {
              onInsert(pick.href);
              setOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
