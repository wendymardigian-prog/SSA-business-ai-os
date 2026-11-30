"use client";

import Link from "next/link";
import { AlertTriangle, ChevronDown, ChevronRight, Trash2 } from "lucide-react";
import { NetworkBadge } from "../network-badge";
import { FormatFiles } from "./format-files";
import { CoverPicker } from "./cover-picker";
import { hasVideoCover } from "@/lib/content/reel-cover";
import { liveMedia } from "@/lib/content/media";
import {
  TIKTOK_MODES,
  TIKTOK_MODE_LABELS,
  TIKTOK_PRIVACY,
  TIKTOK_PRIVACY_LABELS,
  THREADS_REPLY_CONTROL,
  YOUTUBE_VISIBILITY,
  YOUTUBE_VISIBILITY_LABELS,
  missingRequiredOptions,
} from "@/lib/content/network-options";

const THREADS_REPLY_CONTROL_LABELS: Record<(typeof THREADS_REPLY_CONTROL)[number], string> = {
  everyone: "Cualquiera",
  accounts_you_follow: "Solo a quienes sigo",
  mentioned_only: "Solo a quien mencione",
};
import { createAutomationHref, checkCta, type AutomationRule, type CtaType } from "@/lib/content/keywords";
import { datetimeInputToIso, isoToDatetimeInput, timeZoneLabel } from "@/lib/dates";
import { getFormat } from "@/lib/content/network-format";
import {
  collaboratorsToText,
  formatAllowsCollaborators,
  textToCollaborators,
  type NetworkAccountView,
} from "@/lib/content/network-accounts";
import type { NetworkEntry } from "@/lib/content/redistribution";
import type { NetworkSummary } from "@/lib/content/editor";
import type { NetworkValidation } from "@/lib/content/validation";
import type { MediaEntry } from "@/lib/content/media";
import { networkAuto, networkCardView, publisherLine, systemPublishes } from "@/lib/content/network-card";
import { lacksFiles, NO_FILES_TO_SCHEDULE, visibleValidation } from "@/lib/content/network-files";
import { networkStateOf, type NetworkPublication } from "@/lib/content/network-state";
import type { ContentPostStatus } from "@/lib/types/database";
import { useState } from "react";
import { PUBLISHER_LABELS as ACCOUNT_PUBLISHER_LABELS } from "@/lib/social/accounts-schema";
import { InfoTooltip, Tip } from "@/components/ui/tooltip";
import { aspectIssues } from "@/lib/content/format-aspect";
import { idOf } from "@/lib/content/media-library";
import { captionView } from "@/lib/content/network-caption";
import { publishNowBlock, publishNowOffered } from "@/lib/content/network-card";
import { platformLabel } from "@/lib/platforms";

/**
 * La fila de una red en el editor (C8).
 *
 * Antes tenía fecha, caption propio y —solo en YouTube— el título. Todo lo
 * demás estaba en el modelo de datos y no se podía tocar: el CTA, la palabra
 * clave, el publicador, la media propia, y las opciones que cada red EXIGE
 * (por eso TikTok no publicaba y YouTube salía siempre en privado).
 *
 * Cerrada dice lo que hace falta para decidir si abrirla: la red, la fecha,
 * el estado y qué tiene de propio.
 */

/**
 * Lo que el post le pide a la gente. NO se publica: sirve para revisar que haya
 * una automatizacion que responda esa palabra y, al publicar, conectar el post
 * con ella (`settled.ts`). "link" no hace nada: solo se muestra si ya estaba.
 */
const CTA_LABELS: Record<CtaType, string> = {
  none: "Nada",
  comment: "Que comente una palabra",
  dm: "Que te escriba por mensaje directo una palabra",
  link: "Que vaya a un link",
};

const CTA_HELP =
  "No se publica ni aparece en el post. Le avisa al sistema que este post pide comentar o escribir una palabra: así revisa que haya una automatización que responda esa palabra y, cuando el post sale, lo conecta con ella.";

const STATE_TONES: Record<string, string> = {
  no_date: "text-muted-foreground",
  tentative: "text-muted-foreground",
  scheduled: "text-blue-600 dark:text-blue-400",
  publishing: "text-blue-600 dark:text-blue-400",
  published: "text-emerald-600 dark:text-emerald-400",
  failed: "text-red-600 dark:text-red-400",
};

/** Colores del estado nuevo (Contenido v4, C3): el borde izquierdo de la tarjeta. */
const BORDER_BY_STATE: Record<string, string> = {
  sched: "border-l-4 border-l-blue-500",
  pub: "border-l-4 border-l-emerald-500",
  fail: "border-l-4 border-l-red-500",
};

const PILL_BY_STATE: Record<string, string> = {
  none: "bg-muted text-disabled-foreground",
  tent: "border border-dashed border-border text-muted-foreground",
  sched: "bg-blue-600 text-white",
  pub: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  fail: "bg-red-500/15 text-red-700 dark:text-red-400",
};

const field = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm";

export interface NetworkRowProps {
  postId: string;
  network: NetworkEntry;
  summary: NetworkSummary;
  validation: NetworkValidation;
  publicationStatus: string | null;
  /** La publicacion de esta red, para el estado de 5 valores (Contenido v4, C3). */
  publication: NetworkPublication | undefined;
  /** Si la red tiene cuenta activa CON publicador (C1, C2). */
  connected: boolean;
  /** El estado de la pieza: decide si "el sistema la publica" se puede elegir. */
  postStatus: ContentPostStatus;
  open: boolean;
  editable: boolean;
  canPublish: boolean;
  pending: boolean;
  timeZone: string;
  automations: AutomationRule[];
  channelId: string | null;
  /** Los publicadores disponibles para esa red. */
  /** Los publicadores USABLES de la cuenta (C10: solo para decidir si se muestra la linea). */
  publishers: string[];
  /** El publicador real que usa esa cuenta (F13). */
  defaultPublisher: string | null;
  /** La biblioteca de archivos de la pieza (F92). */
  library: MediaEntry[];
  /**
   * La cuenta principal de la red (varias cuentas por red, 00236). Con `options`, el editor ofrece "Cuenta principal";
   * sin ellas (una sola cuenta) no muestra nada nuevo.
   */
  accountView?: NetworkAccountView;
  /** La fecha de esta red es la general de la pieza: se avisa, y cambiarla da una propia. */
  usesGeneralDate?: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<NetworkEntry>) => void;
  onRemove: () => void;
  onSchedule: () => void;
  onUnschedule: () => void;
  /** "La subo yo" / "El sistema la publica" (C2). */
  onSetAuto: (auto: boolean) => void;
  /** Marcar como publicado a mano, con la fecha y el link (C3). */
  onMarkPublished: (input: { publishedAt: string | null; url: string | null }) => void;
  onUnmarkPublished: () => void;
  /** El caption base de la pieza: lo que usa la red si no tiene uno propio. */
  baseCaption?: string;
  /** Lleva la pantalla al caption base y lo marca. */
  onShowBaseCaption?: () => void;
  /** Por archivo de la biblioteca, las redes que lo usan. */
  usage?: Record<string, string[]>;
  /** Publica esta red en este momento (ya confirmado). */
  onPublishNow?: () => void;
}

export function NetworkRow(props: NetworkRowProps) {
  const { network, summary, open, editable, canPublish } = props;
  const options = (network.options ?? {}) as Record<string, unknown>;
  const setOption = (key: string, value: unknown) =>
    props.onChange({ options: { ...options, [key]: value } });

  const cta = network.cta ?? { type: "none" as CtaType, keyword: null };
  const check = checkCta(cta, {
    platform: network.platform,
    channelId: props.channelId,
    rules: props.automations,
  });

  const faltan = missingRequiredOptions(network.platform, options);
  const ownMedia = Array.isArray(network.files) || (network.media !== null && network.media !== undefined);

  // El estado de 5 valores (Contenido v4, C3): lo que decide el chip "a mano",
  // la pastilla, el borde y si se puede programar o marcar como publicado.
  const state = networkStateOf({
    plannedAt: network.planned_at ?? null,
    publication: props.publication,
    connected: props.connected,
  });
  const publisherInfo = publisherLine({
    available: props.publishers,
    current: props.defaultPublisher,
    labels: ACCOUNT_PUBLISHER_LABELS,
  });

  const card = networkCardView({
    connected: props.connected,
    canPublish,
    postStatus: props.postStatus,
    state,
    auto: networkAuto(network, props.publication),
  });

  // Los archivos solo son obligatorios si la publica el SISTEMA: una red que
  // "la subo yo" lleva su fecha tentativa sin ellos. El servidor sigue
  // exigiendo todo al programar; esto es lo que se le muestra a la persona.
  const system = systemPublishes({ network, publication: props.publication, connected: props.connected });
  // Una vez en la cola o publicada, la cuenta no se cambia desde aca.
  const accountLocked = ["scheduled", "uploading", "publishing", "published"].includes(props.publicationStatus ?? "");
  const filesMissing = lacksFiles(props.validation);
  const validation = visibleValidation(props.validation, system);

  // Lo de la proporcion ya se ve al lado de cada archivo (format-files.tsx):
  // no se repite en la lista de avisos de abajo.
  const selectedEntries = (network.files ?? [])
    .map((id) => props.library.find((m) => idOf(m) === id))
    .filter((m): m is MediaEntry => Boolean(m));
  const aspect = aspectIssues(network.platform, network.format, selectedEntries);
  const shownAspect = new Set([...aspect.errors, ...aspect.warnings]);

  const name = platformLabel(network.platform);
  const [when, setWhen] = useState<"date" | "now">("date");
  const nowOffered = publishNowOffered(state);
  const nowMode = when === "now" && nowOffered;
  const nowReason = publishNowBlock({
    card,
    filesMissing,
    canSchedule: props.validation.ok && faltan.length === 0,
  });

  const [writing, setWriting] = useState(false);
  const caption = captionView({ caption: network.caption, baseCaption: props.baseCaption ?? "", writing });

  const [ctaOpen, setCtaOpen] = useState(cta.type !== "none");
  const ctaTypes = (Object.keys(CTA_LABELS) as CtaType[]).filter((t) => t !== "link" || cta.type === "link");

  return (
    <li className={`rounded-lg border border-border ${BORDER_BY_STATE[state.id] ?? ""}`}>
      <button
        type="button"
        onClick={props.onToggle}
        aria-expanded={open}
        className="flex w-full items-start gap-2 p-3 text-left hover:bg-accent/40"
      >
        {open ? (
          <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        ) : (
          <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        )}

        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <NetworkBadge platform={network.platform} />
            {card.manualChip && (
              <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                a mano
              </span>
            )}
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${PILL_BY_STATE[state.id] ?? "bg-muted text-muted-foreground"}`}
            >
              {state.label}
            </span>
            {summary.state.includes("·") && (
              <span className={`text-xs ${STATE_TONES[summary.stateKind] ?? "text-muted-foreground"}`}>
                {summary.state.split("·").slice(1).join("·").trim()}
              </span>
            )}
          </span>

          <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            {network.caption !== null && network.caption !== undefined && (
              <Mark>Caption propio</Mark>
            )}
            {network.format ? (
              <Mark>
                {getFormat(network.platform, network.format)?.label ?? network.format}
                {Array.isArray(network.files) && ` · ${network.files.length} archivo${network.files.length === 1 ? "" : "s"}`}
              </Mark>
            ) : (
              ownMedia && <Mark>Variante</Mark>
            )}
            {cta.keyword && <Mark>⚡ {cta.keyword}</Mark>}
            {validation.errors.length > 0 && (
              <Tip asChild content="Hay errores">
                <span role="img" aria-label="Hay errores" className="text-red-600 dark:text-red-400">
                  ●
                </span>
              </Tip>
            )}
            {!network.caption && !ownMedia && !cta.keyword && <span>{summary.uses}</span>}
          </span>
        </span>

        {summary.hasIssues && (
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-label="Hay avisos" />
        )}
      </button>

      {open && (
        <div className="space-y-3 border-t border-border p-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium">Cuándo se publica en {name}</span>
              {nowOffered && props.onPublishNow && (
                <div role="radiogroup" aria-label={`Cuándo se publica en ${name}`} className="inline-flex rounded-lg border border-border p-0.5">
                  {(
                    [
                      ["date", "En una fecha"],
                      ["now", "Ahora"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={when === value}
                      onClick={() => setWhen(value)}
                      className={`rounded-md px-2.5 py-1 text-xs ${
                        when === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Field
              label={`Fecha y hora · tu hora (${timeZoneLabel(props.timeZone)})`}
              hint={
                nowMode
                  ? "Con «Ahora» la fecha no se usa: sale en cuanto confirmes."
                  : props.usesGeneralDate
                    ? "Es la fecha general de la pieza. Si la cambiás acá, esta red pasa a tener la suya."
                    : "Cada red tiene la suya."
              }
            >
              <input
                type="datetime-local"
                value={isoToDatetimeInput(network.planned_at ?? null, props.timeZone)}
                onChange={(e) =>
                  props.onChange({ planned_at: datetimeInputToIso(e.target.value, props.timeZone) })
                }
                disabled={nowMode || (!editable && !canPublish)}
                className={field}
              />
            </Field>
            {nowMode && (
              <div className="space-y-1">
                <button
                  type="button"
                  disabled={props.pending || Boolean(nowReason)}
                  onClick={() => {
                    const ok = window.confirm(
                      `¿Publicar ahora en ${name}? Sale en este momento y no se puede deshacer desde acá.`,
                    );
                    if (ok) props.onPublishNow?.();
                  }}
                  className="inline-flex h-9 w-full items-center justify-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50 sm:w-auto"
                >
                  Publicar ahora en {name}
                </button>
                {nowReason && <p className="text-[11px] text-muted-foreground">{nowReason}</p>}
              </div>
            )}
          </div>

          {/* "Publicar por" ya no es de la pieza (C10): es de la cuenta, en
              Integraciones (F13). Solo se avisa cuando hay mas de un camino
              posible; con uno solo no hay nada que decidir. */}
          {publisherInfo && (
            <p className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
              Se publica con <b className="text-foreground">{publisherInfo}</b> ·{" "}
              <Link href="/dashboard/settings/integrations" className="underline underline-offset-2">
                cambiar en Integraciones
              </Link>
            </p>
          )}

          {caption.mode === "base" ? (
            <div className="space-y-1">
              <span className="text-xs font-medium">Caption en {name}</span>
              <div className="rounded-lg border border-dashed border-border px-3 py-2 text-xs">
                <p className="text-muted-foreground">
                  {caption.basePreview ? (
                    <>
                      Usa el caption base: <span className="text-foreground">“{caption.basePreview}”</span>
                    </>
                  ) : (
                    "Usa el caption base, que todavía está vacío."
                  )}
                </p>
                <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                  {props.onShowBaseCaption && (
                    <button
                      type="button"
                      onClick={props.onShowBaseCaption}
                      className="text-primary-ink underline underline-offset-2"
                    >
                      Ver
                    </button>
                  )}
                  {editable && (
                    <button
                      type="button"
                      onClick={() => setWriting(true)}
                      className="text-primary-ink underline underline-offset-2"
                    >
                      Escribir uno distinto para {name}
                    </button>
                  )}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <label htmlFor={`caption-${network.platform}`} className="text-xs font-medium">
                  Caption propio para {name}
                </label>
                {editable && (
                  <span className="flex gap-3 text-[11px]">
                    {props.baseCaption?.trim() && (
                      <button
                        type="button"
                        onClick={() => props.onChange({ caption: props.baseCaption ?? "" })}
                        className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
                      >
                        Copiar el caption base
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        props.onChange({ caption: null });
                        setWriting(false);
                      }}
                      className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
                    >
                      Volver a usar el base
                    </button>
                  </span>
                )}
              </span>
              <textarea
                id={`caption-${network.platform}`}
                rows={3}
                value={network.caption ?? ""}
                onChange={(e) => props.onChange({ caption: e.target.value || null })}
                disabled={!editable}
                autoFocus={writing && !network.caption}
                placeholder={`El texto que acompaña la publicación en ${name}.`}
                className={field}
              />
            </div>
          )}

          {network.platform === "youtube" && (
            <Field label="Título del video">
              <input
                value={network.youtube_title ?? ""}
                onChange={(e) => props.onChange({ youtube_title: e.target.value })}
                disabled={!editable}
                className={field}
              />
            </Field>
          )}

          {/* ── Formato y archivos (F93) ── */}
          <FormatFiles
            network={network}
            library={props.library}
            editable={editable}
            filesRequired={system}
            usage={props.usage}
            onChange={props.onChange}
          />

          {/* ── CTA: no se publica, solo conecta el post con su automatizacion ── */}
          <div className="rounded-lg border border-border">
            <div className="flex items-center gap-1 px-3 py-2">
              <button
                type="button"
                aria-expanded={ctaOpen}
                onClick={() => setCtaOpen(!ctaOpen)}
                className="flex flex-1 items-center gap-1.5 text-left text-xs font-medium"
              >
                {ctaOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                )}
                Automatización de comentarios y mensajes
                <span className="font-normal text-muted-foreground">· opcional</span>
              </button>
              <InfoTooltip text={CTA_HELP} label="Qué es esto" />
            </div>
            {ctaOpen && (
              <div className="space-y-3 border-t border-border p-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="¿Qué le pedís a la gente en este post?">
                    <select
                      value={cta.type}
                      onChange={(e) =>
                        props.onChange({ cta: { ...cta, type: e.target.value as CtaType } })
                      }
                      disabled={!editable}
                      className={field}
                    >
                      {ctaTypes.map((type) => (
                        <option key={type} value={type}>
                          {CTA_LABELS[type]}
                        </option>
                      ))}
                    </select>
                  </Field>

                  {(cta.type === "comment" || cta.type === "dm") && (
                    <Field label="¿Qué palabra?" hint="La misma que tiene la automatización que responde.">
                      <input
                        value={cta.keyword ?? ""}
                        onChange={(e) =>
                          props.onChange({ cta: { ...cta, keyword: e.target.value || null } })
                        }
                        disabled={!editable}
                        placeholder="Ej.: SISTEMA"
                        className={field}
                      />
                    </Field>
                  )}
                </div>

                {check && (
                  <p
                    className={`flex flex-wrap items-center gap-2 rounded-lg p-2 text-xs ${
                      check.level === "ok"
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                        : check.level === "warning"
                          ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    <span>
                      {check.level === "ok" ? "⚡ " : "⚠ "}
                      {check.message}
                    </span>
                    {check.match ? (
                      <Link
                        href={`/dashboard/flows/${check.match.flowId}`}
                        className="underline underline-offset-2"
                      >
                        Ver flow
                      </Link>
                    ) : (
                      check.keyword && (
                        <Link
                          href={createAutomationHref(check, props.channelId)}
                          className="underline underline-offset-2"
                        >
                          Crear automatización
                        </Link>
                      )
                    )}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* ── Opciones de [red], plegado y cerrado por defecto (C10) ──
              LinkedIn no tiene opciones propias (su "tipo" ya lo decide el
              formato): no se muestra un desplegable vacio. */}
          {/* ── Cuenta principal (varias cuentas de la misma red, 00236) ──
              Solo aparece cuando la red tiene mas de una cuenta conectada. Una vez programada o publicada, la cuenta
              ya no se cambia desde aca: hay que sacarla de la cola primero (publicar en otra cuenta no se deshace). */}
          {props.accountView && props.accountView.options.length > 0 && (
            <Field
              label="Cuenta principal"
              hint={
                props.accountView.stale
                  ? "La cuenta que habías elegido ya no está conectada: elegí otra."
                  : accountLocked
                    ? "Ya está en la cola o publicada: para cambiar de cuenta, primero sacala de la cola."
                    : "Es la cuenta desde la que se publica esta red."
              }
            >
              <select
                aria-label={`Cuenta principal de ${network.platform}`}
                value={props.accountView.stale ? "" : (network.account_id ?? props.accountView.effective?.id ?? "")}
                disabled={!editable || accountLocked}
                onChange={(e) => props.onChange({ account_id: e.target.value || null })}
                className={field}
              >
                {props.accountView.stale && <option value="">Elegí una cuenta…</option>}
                {props.accountView.options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
          )}

          {network.platform !== "linkedin" && (
            <details className="rounded-lg border border-border">
              <summary className="cursor-pointer select-none px-3 py-2 text-xs font-medium text-muted-foreground">
                Opciones de {network.platform}
              </summary>
              <div className="border-t border-border p-3">
                <NetworkOptions
                  platform={network.platform}
                  options={options}
                  format={network.format ?? null}
                  accountLabel={props.accountView?.effective?.label ?? null}
                  disabled={!editable}
                  onChange={setOption}
                />
                {hasVideoCover(network.platform, network.format) && (
                  <div className="mt-3">
                    <CoverPicker
                      postId={props.postId}
                      platform={network.platform}
                      format={network.format ?? null}
                      options={options}
                      // Sin `files` (modelo anterior) la red publica toda la biblioteca: el video sale de ahi.
                      networkMedia={Array.isArray(network.files) ? selectedEntries : liveMedia(props.library)}
                      networkFileIds={network.files ?? []}
                      library={props.library}
                      disabled={!editable}
                      onPatch={(patch) => props.onChange({ options: { ...options, ...patch } })}
                    />
                  </div>
                )}
              </div>
            </details>
          )}

          {faltan.map((m) => (
            <p key={m} className="text-xs text-amber-700 dark:text-amber-300">
              ⚠ {m}
            </p>
          ))}
          {/* El error del formato ya esta en su propia linea, arriba. */}
          {validation.errors.filter((e) => !isFormatError(e) && !shownAspect.has(e)).map((e) => (
            <p key={e} className="text-xs text-red-600 dark:text-red-400">
              {e}
            </p>
          ))}
          {validation.warnings.filter((w) => !shownAspect.has(w)).map((w) => (
            <p key={w} className="text-xs text-amber-600 dark:text-amber-400">
              {w}
            </p>
          ))}

          {/* ── Como se publica, y marcar como publicado (Contenido v4, C2/C3) ── */}
          <PublishModeBlock
            platform={network.platform}
            state={state}
            card={card}
            pending={props.pending}
            canSchedule={props.validation.ok && faltan.length === 0}
            filesMissing={filesMissing}
            systemOn={system}
            timeZone={props.timeZone}
            onSetAuto={props.onSetAuto}
            onMarkPublished={props.onMarkPublished}
            onUnmarkPublished={props.onUnmarkPublished}
          />

          <div className="flex items-center justify-end pt-1">
            {editable && props.publicationStatus === null && (
              <button
                type="button"
                onClick={props.onRemove}
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:bg-accent"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                Quitar red
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/**
 * "Como se publica en [red]" y "Marcar como publicado" (C2, C3).
 *
 * Las dos opciones del modo son excluyentes: la segunda toca `onSetAuto`, que
 * programa o desprograma de verdad (el servidor valida todo de nuevo, F77).
 * "Marcar como publicado" abre un formulario chico con la fecha y el link.
 */
function PublishModeBlock({
  platform,
  state,
  card,
  pending,
  canSchedule,
  filesMissing,
  systemOn,
  timeZone,
  onSetAuto,
  onMarkPublished,
  onUnmarkPublished,
}: {
  platform: string;
  state: { id: string; label: string; manual: boolean; at: string | null };
  card: ReturnType<typeof networkCardView>;
  pending: boolean;
  canSchedule: boolean;
  /** Le faltan archivos para que el sistema la publique. */
  filesMissing: boolean;
  /** El sistema es quien la publica ahora. */
  systemOn: boolean;
  timeZone: string;
  onSetAuto: (auto: boolean) => void;
  onMarkPublished: (input: { publishedAt: string | null; url: string | null }) => void;
  onUnmarkPublished: () => void;
}) {
  const [marking, setMarking] = useState(false);
  const [publishedAt, setPublishedAt] = useState(() => isoToDatetimeInput(new Date().toISOString(), timeZone));
  const [url, setUrl] = useState("");

  // Por que el sistema no puede publicarla. Primero lo que no depende de los
  // archivos (cuenta, permiso, estado de la pieza); despues los archivos.
  const systemReason = card.systemDisabledReason ?? (filesMissing && !systemOn ? NO_FILES_TO_SCHEDULE : null);

  return (
    <div className="space-y-2 border-t border-border pt-3">
      <p className="text-xs font-medium">Cómo se publica en {platform}</p>
      <div className="flex flex-wrap gap-2">
        <Tip content={card.selfDisabledReason ?? undefined} className="flex flex-1">
          <button
            type="button"
            role="radio"
            aria-checked={card.mode === "self"}
            disabled={pending || Boolean(card.selfDisabledReason)}
            onClick={() => onSetAuto(false)}
            className={`flex-1 rounded-lg border px-3 py-2 text-left text-xs disabled:opacity-50 ${
              card.mode === "self" ? "border-primary-edge bg-primary/5" : "border-border"
            }`}
          >
            <b className="block">La subo yo</b>
            <span className="text-muted-foreground">
              La fecha queda tentativa: entra al calendario, pero el sistema no publica nada.
            </span>
          </button>
        </Tip>
        <Tip content={systemReason ?? (!canSchedule ? "Revisá los avisos del formato primero." : undefined)} className="flex flex-1">
          <button
            type="button"
            role="radio"
            aria-checked={card.mode === "system"}
            disabled={pending || Boolean(systemReason) || (card.mode !== "system" && !canSchedule)}
            onClick={() => onSetAuto(true)}
            className={`flex-1 rounded-lg border px-3 py-2 text-left text-xs disabled:opacity-50 ${
              card.mode === "system" ? "border-primary-edge bg-primary/5" : "border-border"
            }`}
          >
            <b className="block">El sistema la publica</b>
            <span className={systemReason && filesMissing ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}>
              {systemReason ?? "A la fecha de arriba se publica sola. Queda en cola."}
            </span>
          </button>
        </Tip>
      </div>

      {state.id === "pub" ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-emerald-700 dark:text-emerald-400">
            ✓ Publicado{state.manual ? " a mano" : ""}
            {state.at ? ` · ${new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeZone }).format(new Date(state.at))}` : ""}
          </span>
          {card.canUndoManual && (
            <button
              type="button"
              disabled={pending}
              onClick={onUnmarkPublished}
              className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
            >
              Deshacer
            </button>
          )}
        </div>
      ) : marking ? (
        <div className="space-y-2 rounded-lg bg-muted/40 p-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label={`Cuándo se publicó · tu hora (${timeZoneLabel(timeZone)})`}>
              <input
                type="datetime-local"
                value={publishedAt}
                onChange={(e) => setPublishedAt(e.target.value)}
                className={field}
              />
            </Field>
            <Field label="Link del post" hint="Opcional.">
              <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className={field} />
            </Field>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                onMarkPublished({ publishedAt: datetimeInputToIso(publishedAt, timeZone), url: url.trim() || null });
                setMarking(false);
              }}
              className="h-8 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground disabled:opacity-50"
            >
              Confirmar
            </button>
            <button
              type="button"
              onClick={() => setMarking(false)}
              className="h-8 rounded-lg px-3 text-xs text-muted-foreground hover:bg-accent"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        card.canMarkPublished && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              // La fecha por defecto es "ahora" al abrir, no cuando se dibujo la tarjeta.
              setPublishedAt(isoToDatetimeInput(new Date().toISOString(), timeZone));
              setMarking(true);
            }}
            className="h-8 rounded-lg border border-border px-3 text-xs disabled:opacity-50"
          >
            Marcar como publicado
          </button>
        )
      )}
    </div>
  );
}

/** Los errores que ya muestra la linea de verificacion del formato. */
function isFormatError(message: string): boolean {
  return /^(Faltan archivos|Sobran archivos|Un archivo no sirve)/.test(message);
}


/**
 * Lo propio de cada red (§9.5, A8, A9, A17, C10).
 *
 * "Tipo" de Instagram ya no existe: era el mismo dato que el formato,
 * duplicado (C9). Lo que queda de Instagram es lo que el formato NO decide:
 * compartir el Reel tambien en el feed.
 */
function NetworkOptions({
  platform,
  options,
  format,
  accountLabel,
  disabled,
  onChange,
}: {
  platform: string;
  options: Record<string, unknown>;
  /** El formato de la red: las historias no admiten colaboradores. */
  format: string | null;
  /** La cuenta principal desde la que sale, para decirlo en la ayuda de la colaboracion. */
  accountLabel: string | null;
  disabled: boolean;
  onChange: (key: string, value: unknown) => void;
}) {
  if (platform === "instagram") {
    return (
      <div className="space-y-3">
        <Check
          label="Compartir también en el feed"
          checked={options.shareToFeed !== false}
          disabled={disabled}
          onChange={(v) => onChange("shareToFeed", v)}
        />
        {formatAllowsCollaborators(format) ? (
          <CollaboratorsField
            value={options.collaborators}
            accountLabel={accountLabel}
            disabled={disabled}
            onCommit={(list) => onChange("collaborators", list.length > 0 ? list : undefined)}
          />
        ) : (
          <p className="text-[11px] text-muted-foreground">Las historias no admiten colaboración.</p>
        )}
      </div>
    );
  }

  if (platform === "tiktok") {
    const draft = options.mode === "draft";
    return (
      <div className="space-y-3 rounded-lg bg-muted/40 p-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Qué hace TikTok">
            <select
              value={String(options.mode ?? "public")}
              onChange={(e) => onChange("mode", e.target.value)}
              disabled={disabled}
              className={field}
            >
              {TIKTOK_MODES.map((m) => (
                <option key={m} value={m}>
                  {TIKTOK_MODE_LABELS[m]}
                </option>
              ))}
            </select>
          </Field>

          {!draft && (
            <Field label="Quién lo puede ver">
              <select
                value={String(options.privacyLevel ?? "")}
                onChange={(e) => onChange("privacyLevel", e.target.value)}
                disabled={disabled}
                className={field}
              >
                <option value="">Elegir…</option>
                {TIKTOK_PRIVACY.map((p) => (
                  <option key={p} value={p}>
                    {TIKTOK_PRIVACY_LABELS[p]}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>

        <div className="flex flex-wrap gap-4">
          {(
            [
              ["allowComment", "Permitir comentarios"],
              ["allowDuet", "Permitir dúos"],
              ["allowStitch", "Permitir stitch"],
            ] as const
          ).map(([key, label]) => (
            <Check
              key={key}
              label={label}
              checked={options[key] !== false}
              disabled={disabled}
              onChange={(v) => onChange(key, v)}
            />
          ))}
        </div>

        {!draft && (
          <div className="space-y-2 border-t border-border pt-3">
            <p className="text-[11px] text-muted-foreground">
              TikTok exige las dos para publicar por API. Sin ellas rechaza el post.
            </p>
            <Check
              label="Vi cómo va a quedar el post"
              checked={options.contentPreviewConfirmed === true}
              disabled={disabled}
              onChange={(v) => onChange("contentPreviewConfirmed", v)}
            />
            <Check
              label="Doy mi consentimiento para publicar por API"
              checked={options.expressConsentGiven === true}
              disabled={disabled}
              onChange={(v) => onChange("expressConsentGiven", v)}
            />
          </div>
        )}
      </div>
    );
  }

  if (platform === "youtube") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Visibilidad">
          <select
            value={String(options.visibility ?? "private")}
            onChange={(e) => onChange("visibility", e.target.value)}
            disabled={disabled}
            className={field}
          >
            {YOUTUBE_VISIBILITY.map((v) => (
              <option key={v} value={v}>
                {YOUTUBE_VISIBILITY_LABELS[v]}
              </option>
            ))}
          </select>
        </Field>
        <div className="flex items-end pb-2">
          <Check
            label="Es contenido para niños"
            checked={options.madeForKids === true}
            disabled={disabled}
            onChange={(v) => onChange("madeForKids", v)}
          />
        </div>
      </div>
    );
  }

  if (platform === "threads") {
    return (
      <Field label="Quién puede responder">
        <select
          value={String(options.replyControl ?? "everyone")}
          onChange={(e) => onChange("replyControl", e.target.value)}
          disabled={disabled}
          className={field}
        >
          {THREADS_REPLY_CONTROL.map((v) => (
            <option key={v} value={v}>
              {THREADS_REPLY_CONTROL_LABELS[v]}
            </option>
          ))}
        </select>
      </Field>
    );
  }

  return null;
}

/**
 * Colaboracion de Instagram: la publicacion sale de la cuenta principal y se invita a hasta 3 usuarios, que la
 * aceptan desde Instagram. Se escribe como texto y se limpia al salir del campo (sin @, sin repetidos, validos).
 */
function CollaboratorsField({
  value,
  accountLabel,
  disabled,
  onCommit,
}: {
  value: unknown;
  accountLabel: string | null;
  disabled: boolean;
  onCommit: (list: string[]) => void;
}) {
  const saved = collaboratorsToText(value);
  const [text, setText] = useState(saved);
  const [lastSaved, setLastSaved] = useState(saved);
  // Si el valor guardado cambia desde afuera (otra pestaña, restaurar una version), el campo lo sigue.
  if (saved !== lastSaved) {
    setLastSaved(saved);
    setText(saved);
  }

  return (
    <Field
      label="Colaboradores (opcional)"
      hint={`Hasta 3 usuarios de Instagram, separados por coma. Se publica como colaboración${
        accountLabel ? ` desde ${accountLabel}` : ""
      } y cada uno recibe la invitación; solo en publicaciones del feed y Reels.`}
    >
      <input
        type="text"
        value={text}
        disabled={disabled}
        placeholder="@otra_cuenta, @otra_mas"
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          const list = textToCollaborators(text);
          setText(list.join(", "));
          if (list.join(", ") !== saved) onCommit(list);
        }}
        className={field}
      />
    </Field>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  );
}

function Check({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-xs">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4"
      />
      {label}
    </label>
  );
}

function Mark({ children }: { children: React.ReactNode }) {
  return <span className="rounded bg-muted px-1.5 py-0.5">{children}</span>;
}
