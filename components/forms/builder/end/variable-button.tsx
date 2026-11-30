"use client";

import { useMemo } from "react";
import { VariableChips, VariableLabelsProvider } from "@/components/flow-builder/panels/variable-chips";
import { endSchemaLabels, endVariablePaths } from "@/lib/forms/end-editor";
import type { FormField } from "@/lib/forms/fields";

/**
 * «Insertar variable» de «Después de enviar»: el mismo buscador de las automatizaciones (`VariableChips`),
 * con las variables de un final: respuestas, contacto, el formulario y la respuesta, y las UTM.
 */
export function EndVariableButton({
  fields,
  hasScore,
  onInsert,
  hint = "Toca una variable para añadirla.",
}: {
  fields: FormField[];
  hasScore?: boolean;
  onInsert: (token: string, path: string) => void;
  hint?: string;
}) {
  const variables = useMemo(() => endVariablePaths(fields, { hasScore }), [fields, hasScore]);
  const sources = useMemo(() => ({ schemaLabels: endSchemaLabels(fields) }), [fields]);
  return (
    <VariableLabelsProvider value={sources}>
      <VariableChips variables={variables} onInsert={onInsert} hint={hint} />
    </VariableLabelsProvider>
  );
}
