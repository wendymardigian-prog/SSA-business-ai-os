"use client";

import { useEffect, useRef, useState } from "react";
import { loadEndEventOptions } from "@/lib/actions/forms/end-paths";
import type { EndEventOption } from "@/lib/forms/end-editor-types";
import type { EventInfo } from "@/lib/forms/success-paths";

export interface EndEventsState {
  /** `null` mientras carga o si no se pudo (entonces no se marca ningún evento como roto). */
  events: EndEventOption[] | null;
  error: string | null;
  /** Los eventos como los usa la vista previa (`url` de cada uno). */
  infos: ReadonlyMap<string, EventInfo> | undefined;
  byId: ReadonlyMap<string, EndEventOption> | null;
}

/** Los eventos que se pueden elegir como destino. Se piden una vez, solo si hacen falta (un camino o «Llevar a otra página»). */
export function useEndEvents(needed: boolean): EndEventsState {
  const [events, setEvents] = useState<EndEventOption[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(false);

  useEffect(() => {
    if (!needed || asked.current) return;
    asked.current = true;
    let alive = true;
    loadEndEventOptions()
      .then((result) => {
        if (!alive) return;
        if (result.ok) setEvents(result.events);
        else setError(result.error);
      })
      .catch(() => alive && setError("No pude cargar los eventos de la agenda."));
    return () => {
      alive = false;
    };
  }, [needed]);

  const byId = events ? new Map(events.map((e) => [e.id, e])) : null;
  const infos = events ? new Map(events.map((e) => [e.id, { id: e.id, name: e.name, url: e.url }])) : undefined;
  return { events, error, infos, byId };
}
