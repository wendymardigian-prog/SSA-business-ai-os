"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { Notice, Section, inputClass } from "@/components/agents/fields";
import { createFormFlow } from "@/lib/actions/forms/flows";
import { saveFormPartialSettings } from "@/lib/actions/forms/presentation";
import { ABANDON_MINUTE_LABELS, ABANDON_MINUTE_OPTIONS, isAbandonMinutes } from "@/lib/forms/partial";
import type { EditorForm } from "./types";

/**
 * «Si alguien no termina» (00541): cuánto sin actividad cuenta como «sin terminar» y el botón para armar la
 * automatización de recuperación (disparador «Formulario sin terminar», fijo en este formulario).
 */
export function AbandonedSection({ form, canEdit, canManage }: { form: EditorForm; canEdit: boolean; canManage: boolean }) {
  const router = useRouter();
  const [minutes, setMinutes] = useState(form.abandonAfterMinutes);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [creating, setCreating] = useState(false);
  const linksContacts = form.contactConfig.mode !== "none";

  function changeMinutes(value: number) {
    if (!isAbandonMinutes(value)) return;
    const before = minutes;
    setMinutes(value);
    setMessage(null);
    start(async () => {
      const result = await saveFormPartialSettings({ formId: form.id, abandonAfterMinutes: value });
      if (!result.ok) {
        setMinutes(before);
        setMessage({ tone: "error", text: result.error });
      }
    });
  }

  function create() {
    setMessage(null);
    setCreating(true);
    start(async () => {
      const result = await createFormFlow({ formId: form.id, trigger: "abandoned" });
      setCreating(false);
      if (result.ok) router.push(`/dashboard/formularios/${form.id}/automatizaciones/${result.flowId}`);
      else setMessage({ tone: "error", text: result.error });
    });
  }

  return (
    <Section
      title="Si alguien no termina"
      description="Lo que la persona va completando se guarda solo, campo por campo. Si deja su email, teléfono o usuario y no envía el formulario, pasado este tiempo se crea (o se vincula) su contacto y podés escribirle con una automatización. Si vuelve y termina, la recuperación que estaba esperando se cancela sola."
    >
      {message && (
        <div role={message.tone === "error" ? "alert" : "status"} className="mb-3">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}
      {!linksContacts && (
        <div className="mb-3">
          <Notice tone="info">Este formulario tiene apagado «Vincular las respuestas con contactos»: las incompletas se guardan, pero no se crea ningún contacto ni corre la recuperación.</Notice>
        </div>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="abandon-minutes" className="text-xs font-medium">
            Considerar sin terminar después de
          </label>
          <select
            id="abandon-minutes"
            className={`${inputClass} mt-1 w-44`}
            value={minutes}
            disabled={!canManage || pending}
            onChange={(e) => changeMinutes(Number(e.target.value))}
          >
            {ABANDON_MINUTE_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {ABANDON_MINUTE_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={create}
            disabled={pending}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm hover:bg-accent disabled:opacity-60"
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
            Crear la recuperación
          </button>
        )}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Las ves en{" "}
        <Link href={`/dashboard/formularios/${form.id}/respuestas?estado=incompletas`} className="underline">
          Respuestas → Incompletas
        </Link>
        . Un contacto creado así queda «Sin suscribir»: no recibe emails de marketing hasta que acepte.
      </p>
    </Section>
  );
}
