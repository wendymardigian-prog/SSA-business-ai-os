"use client";

import { AlertTriangle, Info, Plus, Trash2 } from "lucide-react";
import { Field, inputClass } from "@/components/agents/fields";
import { cn } from "@/lib/utils";
import type { ContactConfig } from "@/lib/forms/contact-config";
import type { FormField } from "@/lib/forms/fields";
import type { LinkParam, PageResult, ParamValue } from "@/lib/forms/success";
import { RID_KEY, buildPageUrl, linkTemplateSegments } from "@/lib/forms/success-link";
import { defaultEventParams, endVariableLabel, sampleAnswers } from "@/lib/forms/end-editor";
import { PREVIEW_EVENT_BASE } from "@/lib/forms/preview-view";
import type { EndEventsState } from "./use-end-events";
import { EndVariableButton } from "./variable-button";

const tabClass = (on: boolean) =>
  cn("rounded-md px-3 py-1.5 text-xs font-medium transition-colors", on ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground");

/** «Llevar a otra página»: a un evento de la agenda o a una dirección, con parámetros `clave = valor`. */
export function PageEditor({
  value,
  onChange,
  fields,
  hasScore,
  contactConfig,
  events,
  disabled,
}: {
  value: PageResult;
  onChange: (next: PageResult) => void;
  fields: FormField[];
  hasScore?: boolean;
  contactConfig: ContactConfig | null;
  events: EndEventsState;
  disabled: boolean;
}) {
  const isEvent = value.dest === "event";
  const event = isEvent && value.eventTypeId ? events.byId?.get(value.eventTypeId) ?? null : null;
  const broken = isEvent && !!value.eventTypeId && !!events.byId && !event;

  function setDest(dest: "event" | "url") {
    if (dest === value.dest) return;
    if (dest === "event") onChange({ kind: "page", dest: "event", eventTypeId: "", params: defaultEventParams(fields, contactConfig, null) });
    else onChange({ kind: "page", dest: "url", url: "https://", params: value.params.filter((p) => p.key !== RID_KEY) });
  }

  function chooseEvent(id: string) {
    if (value.dest !== "event") return;
    const chosen = events.byId?.get(id) ?? null;
    // Las preguntas del evento que coinciden con este formulario se suman (lo que ya estaba no se toca).
    const have = new Set(value.params.map((p) => p.key));
    const extra = defaultEventParams(fields, contactConfig, chosen).filter((p) => !have.has(p.key));
    onChange({ ...value, eventTypeId: id, params: [...value.params, ...extra] });
  }

  const setParams = (params: LinkParam[]) => onChange({ ...value, params });
  const base = value.dest === "event" ? (event?.url ?? PREVIEW_EVENT_BASE) : value.url;
  const labelOf = (path: string) => endVariableLabel(path, fields);
  // Barato de calcular: se arma en cada dibujo (así siempre es lo que está en pantalla).
  const template = linkTemplateSegments(base, value.params, labelOf, { isEvent });
  const example = buildPageUrl(
    base,
    value.params,
    { formName: "Formulario", answers: sampleAnswers(fields), number: 1043, submissionId: "00000000-0000-0000-0000-000000000000", contact: { name: "Laura Gómez", email: "laura@ejemplo.com", phone: "+5491122334455" }, attribution: { utm_source: "meta" } },
    { isEvent, rid: "1043" },
  );
  const eventKeys = event?.questionKeys ?? [];

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1.5 text-xs font-semibold">A dónde</p>
        <div role="radiogroup" aria-label="A dónde lleva" className="inline-flex rounded-lg bg-muted p-0.5">
          <button type="button" role="radio" aria-checked={isEvent} disabled={disabled} onClick={() => setDest("event")} className={tabClass(isEvent)}>
            Un evento de la agenda
          </button>
          <button type="button" role="radio" aria-checked={!isEvent} disabled={disabled} onClick={() => setDest("url")} className={tabClass(!isEvent)}>
            Una dirección
          </button>
        </div>
      </div>

      {value.dest === "event" ? (
        <Field label="Evento" hint="La dirección del evento se pone sola. Si el evento se apaga o se borra, el camino queda «Destino roto» y se avisa.">
          {(id) => (
            <>
              <select id={id} className={inputClass} disabled={disabled || !events.events} value={value.eventTypeId} onChange={(e) => chooseEvent(e.target.value)}>
                <option value="">{events.events ? "Elegí un evento" : events.error ? "No se pudieron cargar los eventos" : "Cargando eventos…"}</option>
                {broken && <option value={value.eventTypeId}>Evento apagado o borrado</option>}
                {(events.events ?? []).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.label}
                  </option>
                ))}
              </select>
              {events.events && events.events.length === 0 && <p className="mt-1 text-xs text-muted-foreground">Todavía no hay eventos activos en la agenda.</p>}
              {broken && (
                <p className="mt-1.5 flex items-start gap-1.5 text-xs text-red-700 dark:text-red-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> Destino roto: el evento está apagado o se borró. Mientras tanto se ve el final de «Si no se cumple ninguno».
                </p>
              )}
            </>
          )}
        </Field>
      ) : (
        <Field label="Dirección" hint="Tiene que empezar con http:// o https://. Puede llevar variables.">
          {(id) => (
            <>
              <input id={id} className={`${inputClass} font-mono text-xs`} disabled={disabled} value={value.url} onChange={(e) => value.dest === "url" && onChange({ ...value, url: e.target.value })} />
              {!disabled && <EndVariableButton fields={fields} hasScore={hasScore} onInsert={(token) => value.dest === "url" && onChange({ ...value, url: `${value.url}${token}` })} />}
            </>
          )}
        </Field>
      )}

      <ParamsTable params={value.params} onChange={setParams} fields={fields} hasScore={hasScore} isEvent={isEvent} disabled={disabled} />
      {isEvent && (
        <p className="text-xs text-muted-foreground">
          La agenda rellena sola lo que llega con estas claves: <b>name</b>, <b>email</b>, <b>phone</b> y la clave de cada pregunta de su formulario
          {eventKeys.length > 0 ? (
            <>
              {" "}
              (aquí, {eventKeys.map((k, i) => (
                <span key={k}>
                  {i > 0 && ", "}
                  <b>{k}</b>
                </span>
              ))}
              )
            </>
          ) : null}
          . Cambiá la clave si querés que llegue a otra pregunta.
        </p>
      )}

      <div>
        <p className="mb-1 text-xs font-semibold">Así queda el link</p>
        <p className="break-all rounded-lg border border-border bg-muted/40 px-3 py-2 font-mono text-xs leading-relaxed">
          {template.map((seg, i) =>
            seg.variable ? (
              <b key={i} className="text-primary-ink">
                {seg.text}
              </b>
            ) : (
              <span key={i}>{seg.text}</span>
            ),
          )}
        </p>
        <p className="mb-1 mt-2 text-xs text-muted-foreground">Con una respuesta de ejemplo:</p>
        <p className="break-all rounded-lg border border-border bg-muted/40 px-3 py-2 font-mono text-xs leading-relaxed">{example ?? "La dirección todavía no es válida."}</p>
        <p className="mt-1 text-xs text-muted-foreground">Cada valor se codifica para el link. Si una respuesta está vacía, ese parámetro no se pone. Se abre en la misma pestaña.</p>
      </div>

      <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        Los datos del link (por ejemplo, el nombre, el email o el teléfono) quedan en el historial del navegador y en la analítica de la web de destino.
      </p>
    </div>
  );
}

function ParamsTable({
  params,
  onChange,
  fields,
  hasScore,
  isEvent,
  disabled,
}: {
  params: LinkParam[];
  onChange: (next: LinkParam[]) => void;
  fields: FormField[];
  hasScore?: boolean;
  isEvent: boolean;
  disabled: boolean;
}) {
  const update = (index: number, next: LinkParam) => onChange(params.map((p, i) => (i === index ? next : p)));
  const rows = params.map((p, index) => ({ p, index })).filter(({ p }) => !(isEvent && p.key.trim() === RID_KEY));
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <p className="text-xs font-semibold">Parámetros del link</p>
        <span className="text-xs text-muted-foreground">clave = valor</span>
      </div>
      <div className="space-y-2">
        {rows.map(({ p, index }) => (
          <ParamRow key={index} param={p} onChange={(next) => update(index, next)} onRemove={() => onChange(params.filter((_, i) => i !== index))} fields={fields} hasScore={hasScore} disabled={disabled} />
        ))}
        {isEvent && (
          <div className="grid grid-cols-[7rem_0.75rem_1fr] items-center gap-1.5 opacity-90">
            <span className="flex h-8 items-center rounded-lg border border-border bg-muted px-2 font-mono text-xs">rid</span>
            <span className="text-center font-mono text-xs">=</span>
            <span className="text-xs text-muted-foreground">Número de respuesta. Lo pone el sistema para unir la reunión con esta respuesta y el mismo contacto.</span>
          </div>
        )}
      </div>
      {!disabled && params.length < 30 && (
        <button
          type="button"
          onClick={() => onChange([...params, { key: "", value: { kind: "var", path: "" } }])}
          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary-ink hover:underline"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden /> Sumar parámetro
        </button>
      )}
    </div>
  );
}

function ParamRow({
  param,
  onChange,
  onRemove,
  fields,
  hasScore,
  disabled,
}: {
  param: LinkParam;
  onChange: (next: LinkParam) => void;
  onRemove: () => void;
  fields: FormField[];
  hasScore?: boolean;
  disabled: boolean;
}) {
  const setValue = (value: ParamValue) => onChange({ ...param, value });
  return (
    <div className="rounded-lg border border-border p-2">
      <div className="grid grid-cols-[7rem_0.75rem_1fr_auto] items-center gap-1.5">
        <input
          aria-label="Clave del parámetro"
          className={`${inputClass} !px-2 !py-1.5 font-mono text-xs`}
          disabled={disabled}
          maxLength={40}
          placeholder="clave"
          value={param.key}
          onChange={(e) => onChange({ ...param, key: e.target.value })}
        />
        <span className="text-center font-mono text-xs">=</span>
        <select
          aria-label={`Qué valor lleva ${param.key || "el parámetro"}`}
          className={`${inputClass} !px-2 !py-1.5 text-xs`}
          disabled={disabled}
          value={param.value.kind}
          onChange={(e) => setValue(e.target.value === "text" ? { kind: "text", text: "" } : { kind: "var", path: "" })}
        >
          <option value="var">Una variable</option>
          <option value="text">Texto fijo</option>
        </select>
        <button type="button" aria-label={`Quitar el parámetro ${param.key || ""}`.trim()} disabled={disabled} onClick={onRemove} className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground">
          <Trash2 className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
      <div className="mt-1.5 pl-[8.25rem]">
        {param.value.kind === "text" ? (
          <input
            aria-label={`Texto fijo de ${param.key || "el parámetro"}`}
            className={`${inputClass} !px-2 !py-1.5 text-xs`}
            disabled={disabled}
            maxLength={500}
            placeholder="p. ej. landing-bh"
            value={param.value.text}
            onChange={(e) => setValue({ kind: "text", text: e.target.value })}
          />
        ) : (
          <>
            <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs", param.value.path ? "bg-primary/10 text-primary-ink" : "bg-muted text-muted-foreground")}>
              {param.value.path ? endVariableLabel(param.value.path, fields) : "Sin elegir"}
            </span>
            {!disabled && <EndVariableButton fields={fields} hasScore={hasScore} hint="Elegí el valor del parámetro." onInsert={(_token, path) => setValue({ kind: "var", path })} />}
          </>
        )}
      </div>
    </div>
  );
}
