"use client";

import { useTransition } from "react";
import { BellOff, Loader2 } from "lucide-react";
import { muteFormNotificationsForMe } from "@/lib/actions/forms/contact";

/**
 * «No avisarme más» en el aviso de una respuesta: te saca de los avisos de ESE formulario (los demás siguen igual).
 * El resultado lo muestra la pantalla, con un link a la pestaña Contacto del formulario para volver a prenderlo.
 */
export function MuteFormButton({ formId, onDone }: { formId: string; onDone: (result: { ok: boolean; text: string; href?: string }) => void }) {
  const [pending, startTransition] = useTransition();

  function mute() {
    startTransition(async () => {
      const result = await muteFormNotificationsForMe(formId);
      if (!result.ok) return onDone({ ok: false, text: result.error });
      const name = result.formName ? `«${result.formName}»` : "este formulario";
      onDone({
        ok: true,
        text: result.changed ? `Listo: ya no te llegan avisos de ${name}.` : `Ya no te llegaban avisos de ${name}.`,
        href: `/dashboard/formularios/${formId}?tab=contacto`,
      });
    });
  }

  return (
    <button
      type="button"
      onClick={mute}
      disabled={pending}
      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50 max-md:h-10"
    >
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <BellOff className="h-3.5 w-3.5" aria-hidden />}
      No avisarme más de este formulario
    </button>
  );
}
