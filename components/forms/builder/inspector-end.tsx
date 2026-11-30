"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import type { ContactConfig } from "@/lib/forms/contact-config";
import type { FormField } from "@/lib/forms/fields";
import type { SuccessConfig } from "@/lib/forms/success";
import { switchMode } from "@/lib/forms/end-editor";
import { successProblems } from "@/lib/forms/success-checks";
import { MessageEditor } from "./end/message-editor";
import { PageEditor } from "./end/page-editor";
import { BranchesList } from "./end/branches-list";
import { BranchEditor } from "./end/branch-editor";
import { TestBranchesDialog } from "./end/test-branches-dialog";
import type { EndEventsState } from "./end/use-end-events";

const MODES: Array<{ mode: SuccessConfig["mode"]; title: string; text: string; isNew?: boolean }> = [
  { mode: "message", title: "Mostrar un mensaje", text: "Siempre el mismo mensaje, con variables." },
  { mode: "page", title: "Llevar a otra página", text: "Una dirección o un evento de la agenda, con parámetros." },
  { mode: "branches", title: "Según las respuestas", text: "Caminos con condiciones: cada uno muestra un mensaje o lleva a otra página.", isNew: true },
];

/**
 * El panel de «Después de enviar»: qué pasa al enviar (un mensaje, otra página o
 * según las respuestas) y, con caminos, la lista o el camino abierto. Las reglas viven en `lib/forms/end-editor.ts`,
 * `success-*.ts`; esto solo compone. Lo que se cambia aquí se guarda con el borrador y rige al publicar (00540).
 */
export function InspectorEnd({
  formId,
  success,
  onChange,
  fields,
  disabled,
  isContract = false,
  hasScore = false,
  contactConfig = null,
  events,
  activePath,
  onActivePath,
}: {
  formId: string;
  success: SuccessConfig;
  onChange: (next: SuccessConfig) => void;
  fields: FormField[];
  disabled: boolean;
  /** Un contrato suma el botón "Descargar contrato" (solo con mensaje) y no tiene caminos. */
  isContract?: boolean;
  hasScore?: boolean;
  contactConfig?: ContactConfig | null;
  events: EndEventsState;
  /** El camino abierto (también la pestaña que se ve debajo del formulario). */
  activePath: string | null;
  onActivePath: (id: string | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [testing, setTesting] = useState(false);
  const openIds = useMemo(() => (events.events ? new Set(events.events.map((e) => e.id)) : undefined), [events.events]);
  const problems = useMemo(() => successProblems(success, { fields, hasScore, openEventIds: openIds }), [success, fields, hasScore, openIds]);
  const modes = isContract ? MODES.filter((m) => m.mode !== "branches") : MODES;

  if (success.mode === "branches" && editing && activePath) {
    return (
      <BranchEditor
        success={success}
        branchId={activePath}
        onChange={onChange}
        onBack={() => setEditing(false)}
        fields={fields}
        hasScore={hasScore}
        contactConfig={contactConfig}
        events={events}
        problems={problems}
        disabled={disabled}
      />
    );
  }

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="mb-1.5 text-xs font-semibold">Qué pasa al enviar</legend>
        <div role="radiogroup" aria-label="Qué pasa al enviar" className="space-y-2">
          {modes.map((m) => {
            const on = success.mode === m.mode;
            return (
              <button
                key={m.mode}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={disabled}
                onClick={() => {
                  if (on) return;
                  onChange(switchMode(success, m.mode));
                  onActivePath(null);
                  setEditing(false);
                }}
                className={cn("flex w-full items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors", on ? "border-primary-edge bg-primary/5" : "border-border hover:bg-accent")}
              >
                <span className={cn("mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border", on ? "border-4 border-primary" : "border-muted-foreground")} aria-hidden />
                <span>
                  <span className="flex items-center gap-1.5 text-sm font-semibold">
                    {m.title}
                    {m.isNew && <span className="rounded bg-primary px-1.5 py-px text-[0.625rem] font-bold tracking-wide text-primary-foreground">NUEVO</span>}
                  </span>
                  <span className="block text-xs text-muted-foreground">{m.text}</span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {problems.warnings.length > 0 && (
        <ul className="list-inside list-disc space-y-0.5 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          {problems.warnings.slice(0, 5).map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}

      {success.mode === "message" && (
        <MessageEditor
          value={success}
          onChange={(next) => onChange({ mode: "message", ...next })}
          fields={fields}
          hasScore={hasScore}
          disabled={disabled}
          isContract={isContract}
        />
      )}
      {success.mode === "page" && (
        <PageEditor value={success.page} onChange={(page) => onChange({ mode: "page", page })} fields={fields} hasScore={hasScore} contactConfig={contactConfig} events={events} disabled={disabled} />
      )}
      {success.mode === "branches" && (
        <>
          <BranchesList
            success={success}
            onChange={onChange}
            fields={fields}
            events={events}
            problems={problems}
            activeId={activePath}
            onOpen={(id) => {
              onActivePath(id);
              setEditing(true);
            }}
            onTest={() => setTesting(true)}
            disabled={disabled}
          />
          <TestBranchesDialog open={testing} onClose={() => setTesting(false)} formId={formId} success={success} fields={fields} hasScore={hasScore} events={events} />
        </>
      )}
    </div>
  );
}
