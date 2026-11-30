"use client";

import { useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Field, inputClass } from "@/components/agents/fields";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ConditionBuilder } from "@/components/automations/condition-builder";
import { builderFieldFromSpec, type BuilderValue } from "@/lib/automations/condition-builder-model";
import { cn } from "@/lib/utils";
import type { ContactConfig } from "@/lib/forms/contact-config";
import type { FormField } from "@/lib/forms/fields";
import { FALLBACK_ID, type EndResult, type SuccessConfig } from "@/lib/forms/success";
import { endConditionFields } from "@/lib/forms/success-paths";
import { DEFAULT_MESSAGE } from "@/lib/forms/end-editor";
import { issueText, type SuccessProblems } from "@/lib/forms/success-checks";
import { MessageEditor } from "./message-editor";
import { PageEditor } from "./page-editor";
import type { EndEventsState } from "./use-end-events";

type Branches = Extract<SuccessConfig, { mode: "branches" }>;

const optionClass = (on: boolean) =>
  cn("flex flex-1 items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors", on ? "border-primary-edge bg-primary/5" : "border-border hover:bg-accent");

/** Qué pasa en un camino: mostrar un mensaje o llevar a otra página. */
export function ResultEditor({
  result,
  onChange,
  fields,
  hasScore,
  contactConfig,
  events,
  disabled,
}: {
  result: EndResult;
  onChange: (next: EndResult) => void;
  fields: FormField[];
  hasScore?: boolean;
  contactConfig: ContactConfig | null;
  events: EndEventsState;
  disabled: boolean;
}) {
  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1.5 text-xs font-semibold">Entonces</p>
        <div role="radiogroup" aria-label="Qué pasa en este camino" className="flex gap-2">
          <button type="button" role="radio" aria-checked={result.kind === "message"} disabled={disabled} onClick={() => result.kind !== "message" && onChange({ ...DEFAULT_MESSAGE })} className={optionClass(result.kind === "message")}>
            <span className={cn("h-3 w-3 rounded-full border", result.kind === "message" ? "border-4 border-primary" : "border-muted-foreground")} aria-hidden />
            Mostrar un mensaje
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={result.kind === "page"}
            disabled={disabled}
            onClick={() => result.kind !== "page" && onChange({ kind: "page", dest: "url", url: "https://", params: [] })}
            className={optionClass(result.kind === "page")}
          >
            <span className={cn("h-3 w-3 rounded-full border", result.kind === "page" ? "border-4 border-primary" : "border-muted-foreground")} aria-hidden />
            Llevar a otra página
          </button>
        </div>
      </div>
      {result.kind === "message" ? (
        <MessageEditor value={result} onChange={(next) => onChange({ kind: "message", ...next })} fields={fields} hasScore={hasScore} disabled={disabled} />
      ) : (
        <PageEditor value={result} onChange={onChange} fields={fields} hasScore={hasScore} contactConfig={contactConfig} events={events} disabled={disabled} />
      )}
    </div>
  );
}

/** Un camino abierto: nombre, condiciones (todas o alguna) y «Entonces». También «Si no se cumple ninguno». */
export function BranchEditor({
  success,
  branchId,
  onChange,
  onBack,
  fields,
  hasScore,
  contactConfig,
  events,
  problems,
  disabled,
}: {
  success: Branches;
  branchId: string;
  onChange: (next: Branches) => void;
  onBack: () => void;
  fields: FormField[];
  hasScore?: boolean;
  contactConfig: ContactConfig | null;
  events: EndEventsState;
  problems: SuccessProblems;
  disabled: boolean;
}) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const index = success.branches.findIndex((b) => b.id === branchId);
  const branch = index >= 0 ? success.branches[index] : null;
  const isFallback = branchId === FALLBACK_ID;
  const builderFields = useMemo(() => endConditionFields(fields, { hasScore }).map(builderFieldFromSpec), [fields, hasScore]);
  const incomplete = problems.byPath[branchId]?.incomplete;

  if (!isFallback && !branch) return null;

  const setBranch = (patch: Partial<NonNullable<typeof branch>>) =>
    onChange({ ...success, branches: success.branches.map((b) => (b.id === branchId ? { ...b, ...patch } : b)) });
  const value: BuilderValue = branch ? { rootConjunction: branch.conditions.logic, conditions: branch.conditions.conditions, groups: [] } : { rootConjunction: "and", conditions: [], groups: [] };

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-xs font-medium text-primary-ink hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Todos los caminos
      </button>
      <div className="flex items-center gap-2">
        {!isFallback && <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1 text-xs font-bold text-primary-foreground">{index + 1}</span>}
        <h3 className="text-sm font-semibold">{isFallback ? "Si no se cumple ninguno" : branch!.name.trim() || `Camino ${index + 1}`}</h3>
      </div>

      {isFallback ? (
        <p className="text-xs text-muted-foreground">Lo ve quien no entra en ningún camino. Siempre existe y va el último.</p>
      ) : (
        <>
          <Field label="Nombre del camino" hint="Solo lo ve el equipo.">
            {(id) => <input id={id} className={inputClass} disabled={disabled} maxLength={60} value={branch!.name} onChange={(e) => setBranch({ name: e.target.value })} />}
          </Field>
          <div>
            <p className="mb-1.5 text-xs font-semibold">Cuándo</p>
            {incomplete && (
              <p className="mb-2 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                Incompleto: {issueText(incomplete[0]).toLowerCase()}. Mientras tanto este camino no se cumple nunca.
              </p>
            )}
            <ConditionBuilder
              value={value}
              onChange={(next) => setBranch({ conditions: { logic: next.rootConjunction, conditions: next.conditions } })}
              fields={builderFields}
              allowGroups={false}
              leadLabel="Este camino se toma si"
              emptyHint="Añade al menos una condición: sin condiciones el camino no se cumple nunca."
              disabled={disabled}
            />
          </div>
        </>
      )}

      <ResultEditor
        result={isFallback ? success.fallback : branch!.result}
        onChange={(result) => (isFallback ? onChange({ ...success, fallback: result }) : setBranch({ result }))}
        fields={fields}
        hasScore={hasScore}
        contactConfig={contactConfig}
        events={events}
        disabled={disabled}
      />

      {!isFallback && !disabled && (
        <button type="button" onClick={() => setConfirmRemove(true)} className="text-xs font-medium text-red-700 hover:underline dark:text-red-300">
          Quitar este camino
        </button>
      )}
      <ConfirmDialog
        open={confirmRemove}
        title="¿Quitar este camino?"
        message="Quien cumpla sus condiciones pasará a los caminos de abajo o a «Si no se cumple ninguno». Se guarda al momento; rige cuando publiques."
        confirmLabel="Quitar"
        cancelLabel="Cancelar"
        destructive
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => {
          setConfirmRemove(false);
          onChange({ ...success, branches: success.branches.filter((b) => b.id !== branchId) });
          onBack();
        }}
      />
    </div>
  );
}
