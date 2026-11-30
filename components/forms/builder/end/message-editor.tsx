"use client";

import { Checkbox, Field, inputClass } from "@/components/agents/fields";
import type { FormField } from "@/lib/forms/fields";
import type { MessageFields } from "@/lib/forms/success";
import { EndVariableButton } from "./variable-button";

/** «Mostrar un mensaje»: título, texto y botón (opcional), con variables. */
export function MessageEditor({
  value,
  onChange,
  fields,
  hasScore,
  disabled,
  isContract = false,
}: {
  value: MessageFields;
  onChange: (next: MessageFields) => void;
  fields: FormField[];
  hasScore?: boolean;
  disabled: boolean;
  isContract?: boolean;
}) {
  const append = (key: "title" | "body", token: string) => onChange({ ...value, [key]: `${value[key] ?? ""}${token}` });
  return (
    <div className="space-y-4">
      {isContract && (
        <Checkbox
          checked={value.downloadContract === true}
          onChange={(downloadContract) => onChange({ ...value, downloadContract })}
          label="Mostrar el botón «Descargar contrato»"
          description="Quien firma baja su copia en PDF en el momento. El link sirve 24 horas y solo para esa persona; la copia también le llega por correo."
          disabled={disabled}
        />
      )}
      <Field label="Título">
        {(id) => (
          <>
            <input id={id} className={inputClass} disabled={disabled} maxLength={200} value={value.title ?? ""} onChange={(e) => onChange({ ...value, title: e.target.value })} />
            {!disabled && <EndVariableButton fields={fields} hasScore={hasScore} onInsert={(token) => append("title", token)} />}
          </>
        )}
      </Field>
      <Field label="Mensaje">
        {(id) => (
          <>
            <textarea id={id} rows={4} className={inputClass} disabled={disabled} maxLength={2000} value={value.body ?? ""} onChange={(e) => onChange({ ...value, body: e.target.value })} />
            {!disabled && <EndVariableButton fields={fields} hasScore={hasScore} onInsert={(token) => append("body", token)} />}
          </>
        )}
      </Field>
      <Field label="Botón: texto (opcional)">
        {(id) => (
          <input
            id={id}
            className={inputClass}
            disabled={disabled}
            maxLength={60}
            placeholder="Sin botón"
            value={value.button?.label ?? ""}
            onChange={(e) => onChange({ ...value, button: e.target.value ? { label: e.target.value, url: value.button?.url ?? "https://" } : undefined })}
          />
        )}
      </Field>
      {value.button && (
        <Field label="Botón: dirección" hint="Se abre en una pestaña nueva. Las variables van codificadas.">
          {(id) => (
            <>
              <input
                id={id}
                className={`${inputClass} font-mono text-xs`}
                disabled={disabled}
                value={value.button?.url ?? ""}
                placeholder="https://"
                onChange={(e) => value.button && onChange({ ...value, button: { ...value.button, url: e.target.value } })}
              />
              {!disabled && <EndVariableButton fields={fields} hasScore={hasScore} onInsert={(token) => value.button && onChange({ ...value, button: { ...value.button, url: `${value.button.url}${token}` } })} />}
            </>
          )}
        </Field>
      )}
    </div>
  );
}
