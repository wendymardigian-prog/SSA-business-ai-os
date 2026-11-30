"use client";

import type { ReactNode } from "react";
import { Check, Download, Loader2, Minus } from "lucide-react";
import { previewEnding, previewPathEnding } from "@/lib/forms/preview-view";
import { branchesUsingField, type EventInfo } from "@/lib/forms/success-paths";
import { endPreviewTabs, sampleAnswers } from "@/lib/forms/end-editor";
import { leavingTexts } from "@/lib/forms/leave-page";
import { conditionChip, emptyShortcuts, mappingChip } from "@/lib/forms/canvas-view";
import type { ContactConfig, CustomFieldDef } from "@/lib/forms/contact-config";
import type { FormDesign } from "@/lib/forms/defaults";
import { MAX_FIELDS, type FormField, type FormFieldType, type FormType } from "@/lib/forms/fields";
import type { BuilderSelection } from "@/lib/forms/builder-selection";
import type { PublishIssues } from "@/lib/forms/publish-issues";
import type { SuccessConfig } from "@/lib/forms/success";
import { metricLabel } from "@/lib/eod/metrics";
import { cn } from "@/lib/utils";
import { AddQuestionPicker } from "./add-question-picker";
import { QuestionCard, type CardActions } from "./question-card";

/**
 * El lienzo (plano formularios-ui, F9): el formulario como lo ve quien responde, pero con las preguntas editables en
 * el lugar. Solo dibuja: las acciones y el estado los pone `useBuilderActions` desde quien lo usa.
 *
 * `mode="eod"`: un reporte de fin de dia no tiene titulo, boton ni pantalla final propios, ni contacto ni
 * condiciones; es solo la lista de preguntas.
 */
export function FormCanvas({
  mode,
  formType,
  fields,
  selection,
  onSelect,
  actions,
  dropAt,
  onAdd,
  disabled,
  design,
  onDesign,
  success,
  formName,
  endEvents,
  activePath,
  onActivePath,
  contactConfig,
  customFields,
  issues,
  addLabel,
  emptyText,
  beforeFields,
  afterFields,
}: {
  mode: "form" | "eod";
  formType: FormType;
  fields: FormField[];
  selection: BuilderSelection;
  onSelect: (selection: BuilderSelection) => void;
  actions: CardActions;
  dropAt: { id: string; position: "before" | "after" } | null;
  onAdd: (type: FormFieldType) => void;
  disabled: boolean;
  design?: FormDesign;
  onDesign?: (next: FormDesign) => void;
  success?: SuccessConfig;
  formName?: string;
  /** Los eventos de la agenda con su link (para la vista del final); sin cargar, se usa una dirección de ejemplo. */
  endEvents?: ReadonlyMap<string, EventInfo>;
  /** La pestaña del camino que se ve debajo del formulario. */
  activePath?: string | null;
  onActivePath?: (id: string) => void;
  contactConfig?: ContactConfig;
  customFields?: CustomFieldDef[];
  issues?: PublishIssues;
  addLabel?: string;
  emptyText?: string;
  /** Lo que va entre el título y las preguntas (en un contrato, el texto). */
  beforeFields?: ReactNode;
  /** Lo que va entre las preguntas y el botón de enviar (en un contrato, la aceptación y la firma). */
  afterFields?: ReactNode;
}) {
  const isForm = mode === "form";
  const atLimit = fields.length >= MAX_FIELDS;
  // La respuesta de ejemplo de la vista del final: lo que dice cada tipo de pregunta (nunca datos reales).
  const sample = isForm ? sampleAnswers(fields) : {};
  const tabs = isForm && success ? endPreviewTabs(success) : [];
  const tab = tabs.find((t) => t.id === activePath)?.id ?? tabs[0]?.id ?? null;
  const previewContext = { formName: formName ?? "", answers: sample, fields, events: endEvents };
  const ending =
    isForm && success ? (tab && success.mode === "branches" ? previewPathEnding(success, tab, previewContext) : previewEnding(success, previewContext)) : null;
  const pathsChipOf = (field: FormField): string | null => {
    if (!success) return null;
    const used = branchesUsingField(success, field.key);
    if (used.length === 0) return null;
    return `Decide ${used.length > 1 ? "los caminos" : "el camino"} ${used.length > 1 ? `${used.slice(0, -1).join(", ")} y ${used[used.length - 1]}` : used[0]}`;
  };
  const submitText = design?.submitLabel || (formType === "contract" ? "Firmar y enviar" : "Enviar");

  return (
    <div className="mx-auto w-full max-w-[720px] space-y-2">
      {isForm && <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">El formulario · así lo ve quien responde: escribí directo sobre él</p>}
      <div className="space-y-3 rounded-2xl border border-border bg-background p-4 shadow-sm sm:p-6">
        {isForm && design && onDesign && (
          <div
            onClick={() => onSelect({ kind: "form" })}
            className={cn("space-y-1 rounded-xl border border-transparent p-2", selection.kind === "form" && "border-primary-edge ring-1 ring-primary-edge")}
          >
            <input
              aria-label="Título del formulario"
              value={design.title}
              disabled={disabled}
              maxLength={200}
              placeholder="Título del formulario"
              onFocus={() => onSelect({ kind: "form" })}
              onChange={(e) => onDesign({ ...design, title: e.target.value })}
              className="w-full rounded border border-transparent bg-transparent px-1 text-2xl font-bold hover:border-border focus:border-ring focus:outline-none disabled:opacity-100"
            />
            <textarea
              aria-label="Introducción"
              rows={design.intro ? Math.min(4, design.intro.split("\n").length + 1) : 1}
              value={design.intro}
              disabled={disabled}
              maxLength={2000}
              placeholder="Una introducción (opcional)"
              onFocus={() => onSelect({ kind: "form" })}
              onChange={(e) => onDesign({ ...design, intro: e.target.value })}
              className="w-full resize-none rounded border border-transparent bg-transparent px-1 text-sm text-muted-foreground hover:border-border focus:border-ring focus:outline-none disabled:opacity-100"
            />
          </div>
        )}

        {beforeFields}

        {fields.length === 0 ? (
          <div className="space-y-3 rounded-xl border border-dashed border-border p-4 text-center">
            <p className="text-sm text-muted-foreground">{emptyText ?? "Todavía no hay preguntas. Empezá por una de las más comunes:"}</p>
            {!disabled && (
              <div className="flex flex-wrap justify-center gap-1.5">
                {emptyShortcuts(formType).map((s) => (
                  <button key={s.type} type="button" disabled={atLimit} onClick={() => onAdd(s.type)} className="rounded-full border border-border px-3 py-1 text-xs hover:border-primary-edge hover:bg-accent">
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <ul aria-label="Preguntas del formulario" className="space-y-3">
            {fields.map((field, index) => (
              <QuestionCard
                key={field.id}
                field={field}
                index={index}
                count={fields.length}
                selected={selection.kind === "field" && selection.id === field.id}
                disabled={disabled}
                conditionChip={isForm ? conditionChip(field, fields) : null}
                mappingChip={isForm && contactConfig ? mappingChip(field, contactConfig, customFields ?? []) : null}
                extraChip={!isForm && field.metricKey ? `Mide: ${metricLabel(field.metricKey)}` : null}
                pathsChip={isForm ? pathsChipOf(field) : null}
                problems={issues?.byField[field.key]?.join("\n") ?? ""}
                dropIndicator={dropAt?.id === field.id ? dropAt.position : null}
                actions={actions}
              />
            ))}
          </ul>
        )}

        {!disabled && <AddQuestionPicker formType={formType} onPick={onAdd} disabled={atLimit} label={addLabel} />}
        {atLimit && <p className="text-center text-xs text-muted-foreground">Llegaste al máximo de {MAX_FIELDS} preguntas.</p>}

        {afterFields}

        {isForm && design && onDesign && (
          <div className="pt-1">
            <div className="inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
              <input
                aria-label="Texto del botón de enviar"
                value={design.submitLabel}
                disabled={disabled}
                maxLength={60}
                placeholder={submitText}
                size={Math.max(8, (design.submitLabel || submitText).length)}
                onFocus={() => onSelect({ kind: "form" })}
                onChange={(e) => onDesign({ ...design, submitLabel: e.target.value })}
                className="bg-transparent text-center placeholder:text-primary-foreground focus:outline-none disabled:opacity-100"
              />
            </div>
          </div>
        )}
      </div>

      {isForm && ending && (
        <>
          <p className="px-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {tabs.length > 0 ? "Después de enviar · lo que ve cada persona según sus respuestas" : "Después de enviar · lo que ve la persona cuando termina"}
          </p>
          {tabs.length > 0 && (
            <div role="tablist" aria-label="Ver el final de cada camino" className="flex flex-wrap gap-1.5 px-1">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={t.id === tab}
                  onClick={() => onActivePath?.(t.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                    t.id === tab ? "border-primary-edge bg-primary/10 text-primary-ink" : "border-border text-muted-foreground hover:bg-accent",
                  )}
                >
                  <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-muted px-1 text-[10px] font-bold text-foreground">
                    {t.number ?? <Minus className="h-2.5 w-2.5" aria-hidden />}
                  </span>
                  {t.label}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => onSelect({ kind: "end" })}
            className={cn("w-full rounded-2xl border bg-background p-5 text-left shadow-sm transition-colors", selection.kind === "end" ? "border-primary-edge ring-1 ring-primary-edge" : "border-border hover:border-primary-edge/40")}
          >
            {ending.mode === "redirect" ? (
              <span className="flex items-start gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary-ink">
                  <Loader2 className="h-4 w-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold">{leavingTexts({ target: ending.target, eventName: ending.eventName }).title}</span>
                  <span className="block text-sm text-muted-foreground">{leavingTexts({ target: ending.target, eventName: ending.eventName }).body}</span>
                  <span className="mt-2 block break-all rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 font-mono text-xs">{ending.url}</span>
                  <span className="mt-2 block text-xs text-muted-foreground">Si en 3 segundos no ha cambiado la página, aparece «Ir ahora».</span>
                </span>
              </span>
            ) : (
              <span className="flex items-start gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <Check className="h-4 w-4" aria-hidden />
                </span>
                <span className="min-w-0">
                  {ending.title && <span className="block text-base font-semibold">{ending.title}</span>}
                  <span className="block whitespace-pre-line text-sm text-muted-foreground">{ending.body}</span>
                  {formType === "contract" && success?.mode === "message" && success.downloadContract && (
                    <span className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium">
                      <Download className="h-3.5 w-3.5" aria-hidden /> Descargar contrato
                    </span>
                  )}
                </span>
              </span>
            )}
          </button>
          {success?.mode !== "message" && <p className="px-1 text-xs text-muted-foreground">Con una respuesta de ejemplo (datos inventados) y el número de respuesta 1043.</p>}
        </>
      )}
    </div>
  );
}
