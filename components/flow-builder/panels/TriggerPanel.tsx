"use client";

import { parseQualificationTrigger, type QualificationTriggerKind } from "@/lib/flow-engine/qualify-lead";
import { useEffect, useState, useMemo } from "react";
import { useActiveWorkspaceId } from "@/components/dashboard-chrome";
import { createClient } from "@/lib/supabase/client";
import { STATUS_ROLES, STATUS_ROLE_LABELS, isStatusRole, parseStatusSettings, statusName, type ContactStatusSettings, type StatusRole } from "@/lib/contacts/statuses";
import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TriggerType } from "@/lib/types/database";
import { CallCategoryFilter } from "@/components/calls/call-category-filter"; // @plantilla-quitar(llamadas)
import { OUTCOME_CATEGORIES } from "@/lib/calls/rubric"; // @plantilla-quitar(llamadas)
import { FormTriggerPanel } from "./FormTriggerPanel"; // @plantilla-quitar(formularios)
import { EodTriggerPanel } from "./EodTriggerPanel"; // @plantilla-quitar(formularios)
import { WebhookTriggerPanel } from "./WebhookTriggerPanel"; // @plantilla-quitar(webhooks)
import { TaskTriggerPanel } from "./TaskTriggerPanel"; // @plantilla-quitar(tareas)
import { WhatsappGroupTriggerPanel } from "./WhatsappGroupTriggerPanel";
import { ScheduledTriggerPanel } from "./ScheduledTriggerPanel";
import { DailyAgendaTriggerPanel } from "./DailyAgendaTriggerPanel";
import { CommentScopePicker } from "./CommentScopePicker";
import { SalesTriggerPanel } from "./SalesTriggerPanel"; // @plantilla-quitar(ventas)
import { ServiceTriggerPanel, isServiceTrigger } from "./ServiceTriggerPanel"; // @plantilla-quitar(servicios)
import { AffiliateTriggerPanel } from "./AffiliateTriggerPanel"; // @plantilla-quitar(ventas)
import { chosenType, triggerDisplayLabel, triggerEntry } from "@/lib/flow-engine/trigger-catalog";
import { ONCE_PER_CONTACT_DETAIL, ONCE_PER_CONTACT_TITLE, supportsOncePerContact } from "@/lib/flow-engine/once-per-contact";
import { WhatsappQueueSettings } from "./whatsapp-queue-settings";
import { TriggerOnlyIfSection } from "./trigger-only-if-section";
import { MultiPick } from "./multi-pick";
import { parseCrmValues, readCrmValues, readStatusChoice, writeCrmValues, writeStatusChoice } from "@/lib/flow-engine/crm-event-values";
import { BookingTriggerFilters } from "./BookingTriggerFilters";
import { useInboxChannelOptions, useTeamOptions } from "./use-trigger-options";
import { triggerOffersOnlyIf } from "@/lib/flow-engine/trigger-only-if-types";

interface Keyword {
  value: string;
  matchType: "exact" | "contains" | "startsWith";
}

interface TriggerPanelData {
  triggerType?: string;
  keywords?: Keyword[];
  payload?: string;
  alsoMatchInDms?: boolean;
  /** F6: acota el trigger de palabra clave a las respuestas a historias. */
  storyReply?: boolean;
  /** Solo si el mensaje vino de un anuncio (Extra L, F19). */
  fromAdOnly?: boolean;
  /** Solo si alguien menciono la cuenta en su historia (Extra L, F19). */
  storyMentionOnly?: boolean;
  /** F4: que evento del CRM se espera, y con que valor. */
  event?: string;
  value?: string;
  /** F5: ventana de inactividad. */
  amount?: number;
  unit?: "hours" | "days";
  /** Fase 3: el flow no arranca en conversaciones que atiende el agente de IA. */
  onlyIfAgentOff?: boolean;
  /** Quien ya tuvo una sesion de este flujo no vuelve a entrar (lo aplica `processContactEvent`). */
  oncePerContact?: boolean;
  [key: string]: unknown;
}

/** Triggers de mensaje directo: son los que compiten con el agente de IA. */
const MESSAGE_TRIGGER_TYPES = ["keyword", "postback", "quick_reply", "welcome", "default"];

interface TriggerPanelProps {
  data: Record<string, unknown>;
  onChange: (data: Record<string, unknown>) => void;
  /** El flujo que se edita (el «Solo si…» de un webhook le pide al servidor los campos comparables). */
  flowId?: string;
  /** El flujo tiene un paso que le manda algo a la persona (el webhook sugiere «una sola vez por contacto»). */
  sendsMessages?: boolean;
  /** Abre el selector de disparador ("Cambiar disparador"). */
  onChangeTrigger?: () => void;
}


/** Los nueve de agenda, para mostrar sus filtros. */
const BOOKING_TRIGGERS = [
  "booking_created",
  "booking_rescheduled",
  "booking_cancelled",
  "booking_updated",
  "booking_ended",
  "booking_status_changed",
  "booking_before_start",
  "booking_after_end",
  "booking_after_created",
];

// @plantilla-desde(ventas)
/** Los seis de Ventas: se ofrecen como atajos aparte y llevan su propio panel de filtros. */
const SALES_TRIGGERS = ["sale_created", "sale_status_changed", "payment_created", "payment_status_changed", "payment_before_due", "payment_after_due"];
// @plantilla-hasta(ventas)

// @plantilla-desde(llamadas)
/** Los dos de Llamadas, para mostrar sus filtros. */
const CALL_TRIGGERS = ["call_analyzed", "call_linked"];
// @plantilla-hasta(llamadas)

// @plantilla-desde(formularios)
/** Los tres de Formularios, para mostrar sus filtros. */
const FORM_TRIGGERS = ["form_submitted", "survey_answered", "contract_signed", "form_abandoned"];
// @plantilla-hasta(formularios)

// @plantilla-desde(llamadas)
const QUALIFICATIONS = [
  { value: "calificado", label: "Calificado" },
  { value: "con_reservas", label: "Con reservas" },
  { value: "no_calificado", label: "No calificado" },
];
// @plantilla-hasta(llamadas)

const RELATIVE_TRIGGERS = ["booking_before_start", "booking_after_end", "booking_after_created"];

/** Cuanto antes o cuanto despues (F44). */
const OFFSETS = [
  { minutes: 10, label: "10 minutos" },
  { minutes: 15, label: "15 minutos" },
  { minutes: 30, label: "30 minutos" },
  { minutes: 60, label: "1 hora" },
  { minutes: 120, label: "2 horas" },
  { minutes: 240, label: "4 horas" },
  { minutes: 1440, label: "1 día" },
  { minutes: 2880, label: "2 días" },
  { minutes: 10080, label: "1 semana" },
];

const ORIGINS = [
  { value: "public_page", label: "Link público" },
  { value: "embed", label: "Embed" },
  { value: "manual", label: "A mano" },
  { value: "agent", label: "Agente de IA" },
  { value: "api", label: "API" },
];

const BY_WHOM = [
  { value: "invitee", label: "El invitado" },
  { value: "host", label: "El equipo" },
  { value: "system", label: "El sistema" },
];

/** Los eventos del CRM que pueden disparar un flow (F4). */
const CRM_EVENTS: Array<{ value: string; label: string; valueLabel: string; valuePlaceholder: string }> = [
  { value: "tag_added", label: "Se agregó una etiqueta", valueLabel: "Solo estas etiquetas", valuePlaceholder: "interesado, vip" },
  { value: "tag_removed", label: "Se quitó una etiqueta", valueLabel: "Solo estas etiquetas", valuePlaceholder: "interesado, vip" },
  { value: "field_changed", label: "Cambió un campo personalizado", valueLabel: "Solo estos campos", valuePlaceholder: "presupuesto" },
  { value: "assignment_changed", label: "Se asignó setter o vendedor", valueLabel: "Solo este rol", valuePlaceholder: "vendedor" },
  { value: "do_not_contact", label: 'Se marcó "no contactar"', valueLabel: "Solo por estos motivos", valuePlaceholder: "" },
  // Pipeline (00245): el valor lo arma su propio selector (rol, o rol:estado).
  { value: "status_changed", label: "Cambió el estado del contacto", valueLabel: "Qué estado", valuePlaceholder: "" },
  // Calificación (00329): el valor lo arma su propio selector (sube, baja, llega a N…).
  { value: "qualification_changed", label: "Cambió la calificación", valueLabel: "Qué cambio", valuePlaceholder: "" },
];

const matchTypes: Array<{ value: "exact" | "contains" | "startsWith"; label: string }> = [
  { value: "exact", label: "Exacta" },
  { value: "contains", label: "Contiene" },
  { value: "startsWith", label: "Empieza con" },
];

export function TriggerPanel({ data: rawData, onChange, flowId, sendsMessages, onChangeTrigger }: TriggerPanelProps) {
  const data = rawData as TriggerPanelData;
  // `null` = todavia no se eligio (asi nace una automatizacion). Un nodo viejo sin la clave es palabra clave.
  const triggerType = chosenType(data) ?? "";
  const entry = triggerEntry(triggerType);
  // Con `data.keywords || []` el array es nuevo en cada render, asi que los
  // useCallback que dependen de el se rehacian siempre (tres warnings del
  // linter). El useMemo lo estabiliza mientras la lista no cambie.
  const keywords = useMemo(() => data.keywords ?? [], [data.keywords]);
  const [newKeyword, setNewKeyword] = useState("");
  const [newMatchType, setNewMatchType] = useState<"exact" | "contains" | "startsWith">("contains");

  // Funciones comunes: el React Compiler ya las memoiza (con useCallback a mano el compilador se salteaba el panel).
  const addKeyword = () => {
    const trimmed = newKeyword.trim();
    if (!trimmed) return;
    const updated: Keyword[] = [...keywords, { value: trimmed, matchType: newMatchType }];
    onChange({ ...data, keywords: updated });
    setNewKeyword("");
  };

  const removeKeyword = (index: number) => {
    onChange({ ...data, keywords: keywords.filter((_, i) => i !== index) });
  };

  const updateKeywordMatchType = (index: number, matchType: "exact" | "contains" | "startsWith") => {
    onChange({ ...data, keywords: keywords.map((k, i) => (i === index ? { ...k, matchType } : k)) });
  };

  const showKeywords = triggerType === "keyword" || triggerType === "comment_keyword";
  const showPayload = triggerType === "postback" || triggerType === "quick_reply";
  const selectedEvent = CRM_EVENTS.find((e) => e.value === data.event) ?? CRM_EVENTS[0];

  return (
    <div className="space-y-5">
      {/* El disparador elegido. Se elige (y se cambia) en el selector, no en una lista larga dentro del panel. */}
      <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/20">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Disparador</p>
        <p className="mt-1 text-sm font-semibold text-foreground">{triggerDisplayLabel(data)}</p>
        {entry ? <p className="mt-0.5 text-xs text-muted-foreground">{entry.description}</p> : <p className="mt-0.5 text-xs text-muted-foreground">Todavía no elegiste cómo arranca esta automatización.</p>}
        {onChangeTrigger && (
          <button
            type="button"
            onClick={onChangeTrigger}
            className="mt-3 inline-flex items-center rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
          >
            {triggerType ? "Cambiar disparador" : "Elegir disparador"}
          </button>
        )}
      </div>

      {/* @plantilla-desde(ventas) */}
      {SALES_TRIGGERS.includes(triggerType) && <SalesTriggerPanel triggerType={triggerType} data={data} onChange={onChange} />}
      {triggerType.startsWith("affiliate_") && <AffiliateTriggerPanel data={data} onChange={onChange} />}
      {/* @plantilla-hasta(ventas) */}
      {/* @plantilla-desde(servicios) */}
      {isServiceTrigger(triggerType) && <ServiceTriggerPanel triggerType={triggerType} data={data as Record<string, unknown>} onChange={onChange as (d: Record<string, unknown>) => void} />}
      {/* @plantilla-hasta(servicios) */}

      {/* Keywords Section */}
      {showKeywords && (
        <div>
          <label className="mb-2 block text-xs font-semibold text-foreground">
            Palabras clave
          </label>

          {/* Existing keywords */}
          {keywords.length > 0 && (
            <div className="mb-3 space-y-2">
              {keywords.map((keyword, index) => (
                <div
                  key={index}
                  className="flex items-center gap-2 rounded-lg border border-border bg-card p-2"
                >
                  <span className="flex-1 truncate text-sm text-foreground">
                    {keyword.value}
                  </span>
                  <select
                    value={keyword.matchType}
                    onChange={(e) =>
                      updateKeywordMatchType(index, e.target.value as "exact" | "contains" | "startsWith")
                    }
                    className="rounded border border-border bg-muted px-2 py-1 text-xs text-foreground"
                  >
                    {matchTypes.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => removeKeyword(index)}
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-muted-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Add new keyword */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newKeyword}
              onChange={(e) => setNewKeyword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addKeyword();
                }
              }}
              placeholder="Escribí una palabra o frase…"
              className="flex-1 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-disabled-foreground focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
            <select
              value={newMatchType}
              onChange={(e) => setNewMatchType(e.target.value as "exact" | "contains" | "startsWith")}
              className="rounded-lg border border-border bg-card px-2 py-2 text-xs text-foreground focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              {matchTypes.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={addKeyword}
              disabled={!newKeyword.trim()}
              className="rounded-lg bg-emerald-500 p-2 text-white transition-colors hover:bg-emerald-600 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          {keywords.length === 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Agregá las palabras que disparan esta automatización. Enter o + para sumar cada una. No importan las mayúsculas ni las tildes.
            </p>
          )}

          {/* Comment keywords only: publish also writes a `keyword` trigger row so
              the same flow answers people who DM the keyword instead of commenting. */}
          {triggerType === "comment_keyword" && (
            <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-card p-3">
              <input
                type="checkbox"
                checked={data.alsoMatchInDms === true}
                onChange={(e) => onChange({ ...data, alsoMatchInDms: e.target.checked })}
                disabled={keywords.length === 0}
                className="mt-0.5 h-4 w-4 rounded border-input text-emerald-500 focus:ring-emerald-500 disabled:opacity-40"
              />
              <div>
                <p className="text-sm font-medium text-foreground">También por mensaje directo</p>
                <p className="text-xs text-muted-foreground">
                  {keywords.length === 0
                    ? "Agregá al menos una palabra para usar esto."
                    : "La automatización también corre cuando alguien manda la palabra por mensaje directo, no solo en un comentario."}
                </p>
                {data.alsoMatchInDms === true && (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Un mensaje directo no tiene un comentario detrás: la respuesta pública y las variables del comentario
                    ({"{{comment_text}}"}, {"{{post_id}}"}) quedan vacías en esa corrida.
                  </p>
                )}
              </div>
            </label>
          )}
        </div>
      )}

      {/* F6: filtro de respuesta a historia */}
      {triggerType === "keyword" && (
        <div className="rounded-lg border border-border bg-card p-3">
          <label className="flex items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={Boolean(data.storyReply)}
              onChange={(e) => onChange({ ...data, storyReply: e.target.checked })}
              className="mt-0.5 h-3.5 w-3.5 rounded border-input text-emerald-500 focus:ring-emerald-500"
            />
            <span>
              <span className="font-medium text-foreground">
                Solo respuestas a historias
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                La automatización corre únicamente cuando la palabra llega respondiendo una
                historia de Instagram. Un mensaje común con la misma palabra no la
                dispara.
              </span>
            </span>
          </label>
        </div>
      )}

      {/* Extra L (F19): origen del mensaje. Dos filtros mas, del mismo estilo que el de historias. */}
      {triggerType === "keyword" && (
        <div className="space-y-3 rounded-lg border border-border bg-card p-3">
          <label className="flex items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={Boolean(data.fromAdOnly)}
              onChange={(e) => onChange({ ...data, fromAdOnly: e.target.checked })}
              className="mt-0.5 h-3.5 w-3.5 rounded border-input text-emerald-500 focus:ring-emerald-500"
            />
            <span>
              <span className="font-medium text-foreground">Solo si vino de un anuncio</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Corre únicamente cuando el mensaje llega desde un anuncio (el primer mensaje después del clic). Dentro de la
                automatización podés usar {"{{message_origin.ad_title}}"} y {"{{message_origin.ad_id}}"}.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={Boolean(data.storyMentionOnly)}
              onChange={(e) => onChange({ ...data, storyMentionOnly: e.target.checked })}
              className="mt-0.5 h-3.5 w-3.5 rounded border-input text-emerald-500 focus:ring-emerald-500"
            />
            <span>
              <span className="font-medium text-foreground">Solo menciones en historias</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Corre únicamente cuando alguien menciona tu cuenta en SU historia de Instagram. Sin palabras clave cargadas, la mención sola alcanza.
              </span>
            </span>
          </label>
        </div>
      )}

      {/* F4: evento del CRM */}
      {triggerType === "crm_event" && (
        <div className="space-y-3">
          <div>
            <label className="mb-2 block text-xs font-semibold text-foreground">
              Qué tiene que pasar
            </label>
            <select
              value={data.event ?? CRM_EVENTS[0].value}
              onChange={(e) => onChange({ ...data, event: e.target.value, value: "", values: null })}
              className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              {CRM_EVENTS.map((e) => (
                <option key={e.value} value={e.value}>
                  {e.label}
                </option>
              ))}
            </select>
          </div>

          {data.event === "status_changed" ? (
            <StatusChangedPicker flowId={flowId} values={readCrmValues(data)} onChange={(values) => onChange({ ...data, ...writeCrmValues(values) })} />
          ) : data.event === "qualification_changed" ? (
            <QualificationChangedPicker value={readCrmValues(data)[0] ?? ""} onChange={(value) => onChange({ ...data, value, values: null })} />
          ) : data.event === "assignment_changed" ? (
            <div>
              <label htmlFor="trg-assignment-role" className="mb-2 block text-xs font-semibold text-foreground">Solo este rol</label>
              <select
                id="trg-assignment-role"
                value={(() => {
                  const v = readCrmValues(data)[0] ?? "";
                  return v === "closer" ? "vendedor" : v;
                })()}
                onChange={(e) => onChange({ ...data, ...writeCrmValues([e.target.value]) })}
                className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="">Setter o vendedor</option>
                <option value="setter">Setter</option>
                <option value="vendedor">Vendedor (closer)</option>
              </select>
            </div>
          ) : (
          <CrmValuesInput
            key={String(data.event ?? "")}
            label={selectedEvent.valueLabel}
            placeholder={selectedEvent.valuePlaceholder}
            values={readCrmValues(data)}
            onChange={(values) => onChange({ ...data, ...writeCrmValues(values) })}
          />
          )}
        </div>
      )}

      {/* Etapa 4: filtros de los triggers de agenda (F43, F44) */}
      {BOOKING_TRIGGERS.includes(triggerType) && (
        <div className="space-y-3">
          {RELATIVE_TRIGGERS.includes(triggerType) && (
            <div>
              <label className="mb-2 block text-xs font-semibold text-foreground">
                {triggerType === "booking_before_start" ? "Cuánto antes de la reunión" : "Cuánto después"}
              </label>
              <select
                value={String(data.offset_minutes ?? 1440)}
                onChange={(e) => onChange({ ...data, offset_minutes: Number(e.target.value) })}
                className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                {OFFSETS.map((o) => (
                  <option key={o.minutes} value={o.minutes}>
                    {o.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Si la reunión se mueve, el aviso se reprograma solo.
              </p>
            </div>
          )}

          <div>
            <label className="mb-2 block text-xs font-semibold text-foreground">Solo estos origenes</label>
            <div className="flex flex-wrap gap-2">
              {ORIGINS.map((o) => {
                const list = (data.origins as string[] | undefined) ?? [];
                const on = list.includes(o.value);
                return (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      onChange({ ...data, origins: on ? list.filter((v) => v !== o.value) : [...list, o.value] })
                    }
                    className={
                      on
                        ? "rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs text-emerald-600 dark:text-emerald-300"
                        : "rounded-lg border border-border px-2.5 py-1 text-xs text-muted-foreground hover:bg-muted"
                    }
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">Sin elegir ninguno, vale para todos.</p>
          </div>

          {(triggerType === "booking_cancelled" || triggerType === "booking_rescheduled") && (
            <div>
              <label className="mb-2 block text-xs font-semibold text-foreground">Solo si lo hizo</label>
              <div className="flex flex-wrap gap-2">
                {BY_WHOM.map((o) => {
                  const list = (data.by_whom as string[] | undefined) ?? [];
                  const on = list.includes(o.value);
                  return (
                    <button
                      key={o.value}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        onChange({ ...data, by_whom: on ? list.filter((v) => v !== o.value) : [...list, o.value] })
                      }
                      className={
                        on
                          ? "rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs text-emerald-600 dark:text-emerald-300"
                          : "rounded-lg border border-border px-2.5 py-1 text-xs text-muted-foreground hover:bg-muted"
                      }
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <BookingTriggerFilters triggerType={triggerType} data={data} onChange={onChange} />
        </div>
      )}

      {/* @plantilla-desde(llamadas) */}
      {/* Llamadas (F32): filtros de call_analyzed y call_linked */}
      {CALL_TRIGGERS.includes(triggerType) && (
        <div className="space-y-3">
          <CallCategoryFilter data={data} onChange={onChange} />
          {([
            ...(triggerType === "call_analyzed"
              ? ([
                  ["outcomes", "Solo estos resultados", OUTCOME_CATEGORIES.map((o) => ({ value: o, label: o.replace(/_/g, " ") }))],
                  ["qualifications", "Solo estos leads", QUALIFICATIONS],
                ] as const)
              : []),
          ] as const).map(([key, title, options]) => {
            const list = (data[key] as string[] | undefined) ?? [];
            return (
              <div key={key}>
                <label className="mb-2 block text-xs font-semibold text-foreground">{title}</label>
                <div className="flex flex-wrap gap-2">
                  {options.map((o) => {
                    const on = list.includes(o.value);
                    return (
                      <button
                        key={o.value}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onChange({ ...data, [key]: on ? list.filter((v) => v !== o.value) : [...list, o.value] })}
                        className={
                          on
                            ? "rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs text-emerald-600 dark:text-emerald-300"
                            : "rounded-lg border border-border px-2.5 py-1 text-xs text-muted-foreground hover:bg-muted"
                        }
                      >
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {triggerType === "call_analyzed" && (
            <div className="grid grid-cols-2 gap-3">
              {([
                ["lead_score_min", "Puntaje del lead desde"],
                ["lead_score_max", "Puntaje del lead hasta"],
                ["closer_score_min", "Puntaje del closer desde"],
                ["closer_score_max", "Puntaje del closer hasta"],
              ] as const).map(([key, label]) => (
                <div key={key}>
                  <label htmlFor={`call-${key}`} className="mb-1 block text-xs font-semibold text-foreground">{label}</label>
                  <input
                    id={`call-${key}`}
                    type="number"
                    min={0}
                    max={100}
                    value={typeof data[key] === "number" ? (data[key] as number) : ""}
                    onChange={(e) => onChange({ ...data, [key]: e.target.value === "" ? null : Math.min(100, Math.max(0, Number(e.target.value))) })}
                    className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              ))}
            </div>
          )}
          <CloserPick value={Array.isArray(data.closer_ids) ? (data.closer_ids as string[]) : []} onChange={(closer_ids) => onChange({ ...data, closer_ids: closer_ids.length ? closer_ids : undefined })} />
          <p className="text-[11px] text-muted-foreground">
            Sin elegir nada, vale para cualquier llamada. Solo dispara si la llamada tiene contacto. Las variables {"{{call.title}}"}, {"{{call.date}}"}, {"{{call.outcome}}"}, {"{{call.next_step}}"}, {"{{call.closer_name}}"}, {"{{call.closer_score}}"} y {"{{call.lead_score}}"} quedan disponibles para los mensajes.
          </p>
        </div>
      )}
      {/* @plantilla-hasta(llamadas) */}

      {/* @plantilla-desde(formularios) */}
      {/* Formularios (F19): formularios, puntaje y condiciones sobre las respuestas */}
      {FORM_TRIGGERS.includes(triggerType) && <FormTriggerPanel triggerType={triggerType} data={data} onChange={onChange} />}
      {triggerType === "eod_submitted" && <EodTriggerPanel data={data} onChange={onChange} />}
      {/* @plantilla-hasta(formularios) */}

      {/* @plantilla-desde(tareas) */}
      {/* Tareas (F25): proyectos y origenes */}
      {(triggerType === "task_completed" || triggerType === "task_overdue") && <TaskTriggerPanel triggerType={triggerType} data={data} onChange={onChange} />}
      {/* @plantilla-hasta(tareas) */}

      {/* @plantilla-desde(webhooks) */}
      {triggerType === "webhook_received" && <WebhookTriggerPanel flowId={flowId} data={data} onChange={onChange} sendsMessages={sendsMessages} />}
      {/* @plantilla-hasta(webhooks) */}

      {/* Grupos de WhatsApp: en qué grupos, a qué mensaje o encuesta, con qué emoji u opción */}
      {(triggerType === "whatsapp_group_joined" || triggerType === "whatsapp_group_reaction" || triggerType === "whatsapp_group_poll_vote") && (
        <WhatsappGroupTriggerPanel triggerType={triggerType} data={data as Record<string, unknown>} onChange={onChange as (d: Record<string, unknown>) => void} />
      )}

      {/* «En una fecha y hora»: una vez o repetido, en la hora del negocio */}
      {triggerType === "scheduled_time" && <ScheduledTriggerPanel data={data as Record<string, unknown>} onChange={onChange as (d: Record<string, unknown>) => void} />}

      {/* «Agenda del día de cada persona»: a una hora, una vez por cada persona con reuniones */}
      {triggerType === "daily_agenda" && <DailyAgendaTriggerPanel data={data as Record<string, unknown>} onChange={onChange as (d: Record<string, unknown>) => void} />}

      {/* Cola de WhatsApp (00420): prioridad, caducidad y límite por hora de los WhatsApp que van por la cola. */}
      {triggerType && (
        <WhatsappQueueSettings
          value={(data as { whatsappQueue?: unknown }).whatsappQueue}
          onChange={(whatsappQueue) => onChange({ ...data, whatsappQueue })}
          flowId={flowId}
          triggerType={triggerType}
        />
      )}

      {supportsOncePerContact(triggerType) && (
        <div className="space-y-1">
          <label className="flex items-start gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={data.oncePerContact === true}
              onChange={(e) => onChange({ ...data, oncePerContact: e.target.checked ? true : undefined })}
              className="mt-0.5 size-4 shrink-0"
            />
            <span>{ONCE_PER_CONTACT_TITLE}</span>
          </label>
          <p className="text-xs text-muted-foreground">{ONCE_PER_CONTACT_DETAIL}</p>
        </div>
      )}

      {/* F5: ventana de inactividad */}
      {triggerType === "inactivity" && (
        <div>
          <label className="mb-2 block text-xs font-semibold text-foreground">
            Cuánto esperar sin respuesta
          </label>
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              value={data.amount ?? 24}
              onChange={(e) =>
                onChange({ ...data, amount: parseInt(e.target.value) || 1 })
              }
              className="w-24 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
            <select
              value={data.unit ?? "hours"}
              onChange={(e) =>
                onChange({ ...data, unit: e.target.value as "hours" | "days" })
              }
              className="flex-1 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              <option value="hours">horas</option>
              <option value="days">días</option>
            </select>
          </div>
          <InactivityChannelPick value={typeof data.channelId === "string" ? data.channelId : ""} onChange={(channelId) => onChange({ ...data, channelId: channelId || undefined })} />
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            Se cuenta desde la ultima vez que el lead interactuo. Dispara una
            sola vez por conversación y por ventana, aunque el chequeo corra
            cada quince minutos.
          </p>
          <p className="mt-2 rounded-md bg-muted px-2.5 py-2 text-[11px] text-muted-foreground">
            Solo aplica a canales donde se puede saber si el lead contestó:
            Instagram hoy, WhatsApp cuando se conecte el número.
          </p>
        </div>
      )}

      {/* Email recibido: el filtro por asunto que el motor ya leia y el panel no mostraba. */}
      {triggerType === "email_received" && (
        <div>
          <label htmlFor="trg-subject" className="mb-2 block text-xs font-semibold text-foreground">
            Solo si el asunto contiene
          </label>
          <input
            id="trg-subject"
            type="text"
            value={typeof data.subjectContains === "string" ? data.subjectContains : ""}
            onChange={(e) => onChange({ ...data, subjectContains: e.target.value })}
            placeholder="Por ejemplo: presupuesto"
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-disabled-foreground focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          <p className="mt-1.5 text-xs text-muted-foreground">Vacío: corre con cualquier correo que entre. No distingue mayúsculas.</p>
        </div>
      )}

      {/* Comentarios: en qué cuenta y en qué publicaciones (antes solo desde la pestaña Growth). */}
      {triggerType === "comment_keyword" && (
        <CommentScopePicker
          flowId={flowId}
          channelId={typeof data.channelId === "string" && data.channelId ? data.channelId : null}
          postIds={Array.isArray(data.postIds) ? (data.postIds as unknown[]).filter((p): p is string => typeof p === "string") : []}
          onChange={(patch) => {
            const next: Record<string, unknown> = { ...data };
            if ("channelId" in patch) {
              if (patch.channelId) next.channelId = patch.channelId;
              else delete next.channelId;
            }
            if (patch.postIds) {
              if (patch.postIds.length > 0) next.postIds = patch.postIds;
              else delete next.postIds;
            }
            onChange(next);
          }}
        />
      )}

      {/* Comentarios: la respuesta pública que el motor ya mandaba y el panel no mostraba. */}
      {triggerType === "comment_keyword" && (
        <div>
          <label htmlFor="trg-reply" className="mb-2 block text-xs font-semibold text-foreground">
            Respuesta pública al comentario (opcional)
          </label>
          <textarea
            id="trg-reply"
            rows={2}
            value={typeof data.replyText === "string" ? data.replyText : ""}
            onChange={(e) => onChange({ ...data, replyText: e.target.value })}
            placeholder="¡Te escribimos por privado! 💬"
            className="w-full resize-none rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-disabled-foreground focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          <p className="mt-1.5 text-xs text-muted-foreground">
            Se contesta debajo del comentario, a la vista de todos, después del mensaje privado. Si el privado no sale (por ejemplo, otra app ya le contestó), no se publica.
          </p>
        </div>
      )}

      {/* Fase 3: convivencia con el agente de IA */}
      {(MESSAGE_TRIGGER_TYPES.includes(triggerType) || (triggerType === "comment_keyword" && data.alsoMatchInDms)) && (
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-card p-3">
          <input
            type="checkbox"
            checked={data.onlyIfAgentOff === true}
            onChange={(e) => onChange({ ...data, onlyIfAgentOff: e.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-input text-emerald-500 focus:ring-emerald-500"
          />
          <span>
            <span className="block text-sm font-medium text-foreground">Solo si el agente de IA está apagado</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {triggerType === "default"
                ? "Recomendado: sin esto, esta automatización responde todos los mensajes y el agente nunca contesta."
                : "La automatización no arranca en las conversaciones que está atendiendo el agente."}
            </span>
          </span>
        </label>
      )}

      {/* Payload Section */}
      {showPayload && (
        <div>
          <label className="mb-2 block text-xs font-semibold text-foreground">
            Valor del botón (payload)
          </label>
          <input
            type="text"
            value={data.payload || ""}
            onChange={(e) => onChange({ ...data, payload: e.target.value })}
            placeholder="Por ejemplo: QUIERO_INFO"
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-disabled-foreground focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          <p className="mt-1.5 text-xs text-muted-foreground">
            El valor que tiene que traer {triggerType === "postback" ? "el botón que toca el lead" : "la respuesta rápida que toca el lead"}. Solo Instagram: en WhatsApp las opciones llegan como lista numerada.
          </p>
        </div>
      )}

      {/* «Solo si…» genérico: los disparadores que pasan por la cola de eventos (el webhook tiene el suyo). */}
      {triggerOffersOnlyIf(triggerType) && <TriggerOnlyIfSection flowId={flowId} data={data} onChange={onChange} />}
    </div>
  );
}

/** Llamadas: quién grabó la reunión (el closer). Vacío = cualquiera. */
function CloserPick({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const team = useTeamOptions();
  if (team === null) return <p className="text-[11px] text-destructive">No pude cargar el equipo.</p>;
  return <MultiPick label="Quién grabó la reunión" value={value} options={team ?? []} loaded={team !== undefined} onChange={onChange} />;
}

/** Inactividad: en qué cuenta. Vacío = todas. */
function InactivityChannelPick({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const channels = useInboxChannelOptions();
  return (
    <div className="mt-3">
      <label htmlFor="trg-inactivity-channel" className="mb-1.5 block text-xs font-semibold text-foreground">En qué cuenta</label>
      <select
        id="trg-inactivity-channel"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
      >
        <option value="">{channels === undefined ? "Cargando…" : "Todas las cuentas"}</option>
        {(channels ?? []).map((c) => (
          <option key={c.value} value={c.value}>{c.label}</option>
        ))}
        {value && channels && !channels.some((c) => c.value === value) && <option value={value}>(cuenta que ya no está conectada)</option>}
      </select>
    </div>
  );
}

/**
 * "Cambió la calificación" (00329): qué cambio dispara el flujo. Guarda "", "up", "down",
 * "eq:N", "gte:N" o "lt:N" (`parseQualificationTrigger`, lib/flow-engine/qualify-lead.ts).
 */
function QualificationChangedPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { kind, level } = parseQualificationTrigger(value);
  const selectClass =
    "w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500";
  const needsLevel = kind === "eq" || kind === "gte" || kind === "lt";
  const encode = (k: QualificationTriggerKind, n: number | null) =>
    k === "any" ? "" : k === "up" || k === "down" ? k : `${k}:${n ?? (k === "lt" ? 3 : 4)}`;
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="qualification-trigger-kind" className="mb-2 block text-xs font-semibold text-foreground">
          Qué cambio
        </label>
        <select
          id="qualification-trigger-kind"
          value={kind}
          onChange={(e) => onChange(encode(e.target.value as QualificationTriggerKind, level))}
          className={selectClass}
        >
          <option value="any">Cualquier cambio</option>
          <option value="up">Cuando sube</option>
          <option value="down">Cuando baja</option>
          <option value="gte">Cuando llega a un nivel o más</option>
          <option value="eq">Cuando queda en un nivel</option>
          <option value="lt">Cuando baja de un nivel</option>
        </select>
      </div>
      {needsLevel && (
        <div>
          <label htmlFor="qualification-trigger-level" className="mb-2 block text-xs font-semibold text-foreground">
            Nivel
          </label>
          <select
            id="qualification-trigger-level"
            value={String(level ?? "")}
            onChange={(e) => onChange(encode(kind, Number(e.target.value)))}
            className={selectClass}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {kind === "gte"
              ? "Dispara una vez al cruzar ese nivel: si ya estaba arriba y sigue subiendo, no vuelve a disparar."
              : "Los nombres de cada nivel se eligen en Ajustes → Estados."}
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * "Cambió el estado del contacto" (pipeline, 00245): qué rol y, opcionalmente,
 * a qué estado. Guarda `setter`, `closer`, `setter:<clave>` o vacío (cualquiera).
 * Las listas se leen del workspace (cualquier miembro lo ve).
 */
function StatusChangedPicker({ flowId, values, onChange }: { flowId?: string; values: string[]; onChange: (values: string[]) => void }) {
  const [settings, setSettings] = useState<ContactStatusSettings | null>(null);
  const workspaceId = useActiveWorkspaceId();
  useEffect(() => {
    let alive = true;
    const supabase = createClient();
    // El workspace del flujo (con la RLS de quien edita); sin flujo, el activo (una persona puede estar en dos).
    const load = flowId
      ? supabase.from("flows").select("workspaces(contact_status_settings)").eq("id", flowId).maybeSingle()
          .then(({ data }) => (data as { workspaces?: { contact_status_settings?: unknown } | null } | null)?.workspaces?.contact_status_settings)
      : workspaceId
        ? supabase.from("workspaces").select("contact_status_settings").eq("id", workspaceId).maybeSingle()
            .then(({ data }) => (data as { contact_status_settings?: unknown } | null)?.contact_status_settings)
        : Promise.resolve(null);
    void load.then((raw) => {
      if (alive) setSettings(parseStatusSettings(raw));
    });
    return () => {
      alive = false;
    };
  }, [flowId, workspaceId]);

  const choice = readStatusChoice(values);
  const role: StatusRole | "" = isStatusRole(choice.role) ? choice.role : "";
  const options = role && settings ? settings[role] : [];
  const selectClass =
    "w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500";

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="status-trigger-role" className="mb-2 block text-xs font-semibold text-foreground">
          Que estado
        </label>
        <select id="status-trigger-role" value={role} onChange={(e) => onChange(writeStatusChoice(e.target.value, []))} className={selectClass}>
          <option value="">Cualquiera (setter o vendedor)</option>
          {STATUS_ROLES.map((r) => (
            <option key={r} value={r}>
              Estado de {STATUS_ROLE_LABELS[r].toLowerCase()}
            </option>
          ))}
        </select>
      </div>
      {role && (
        <div>
          <MultiPick
            label="Cuando pasa a"
            value={choice.statuses}
            options={options.map((st) => ({ value: st.key, label: statusName(options, st.key) }))}
            loaded={settings !== null}
            onChange={(statuses) => onChange(writeStatusChoice(role, statuses))}
            hint="Sin elegir nada, con cualquier estado. Con varios, alcanza con que pase a uno."
          />
        </div>
      )}
    </div>
  );
}

/**
 * Los valores de un «Evento del CRM» (etiquetas, campos, motivos): varios, separados por coma. Sin nada, dispara con
 * cualquier valor; con varios, alcanza con que coincida uno.
 */
function CrmValuesInput({ label, placeholder, values, onChange }: { label: string; placeholder: string; values: string[]; onChange: (values: string[]) => void }) {
  const [raw, setRaw] = useState(values.join(", "));
  return (
    <div>
      <label htmlFor="crm-event-values" className="mb-2 block text-xs font-semibold text-foreground">
        {label}
      </label>
      <input
        id="crm-event-values"
        type="text"
        value={raw}
        onChange={(e) => {
          setRaw(e.target.value);
          onChange(parseCrmValues(e.target.value));
        }}
        placeholder={placeholder || "Cualquiera"}
        className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-disabled-foreground focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
      />
      {values.length > 1 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {values.map((v) => (
            <span key={v} className="rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-600 dark:text-emerald-300">
              {v}
            </span>
          ))}
        </div>
      )}
      <p className="mt-1 text-[11px] text-muted-foreground">Varios, separados por coma: alcanza con que coincida uno. Vacío, dispara con cualquier valor.</p>
    </div>
  );
}
