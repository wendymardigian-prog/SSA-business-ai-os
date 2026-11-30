"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { GO_NOW_AFTER_MS, leavingTexts } from "@/lib/forms/leave-page";

/**
 * «Te estamos llevando…»: lo que se ve mientras se salta a la otra página. A los 3 segundos, si no cambió,
 * aparece «Ir ahora» (un link: siempre funciona con un clic, también dentro de un iframe con `target="_top"`).
 * En la vista previa del editor no se salta: se muestra la dirección y «Volver al formulario».
 */
export function LeavingScreen({
  url,
  target,
  eventName,
  inIframe,
  preview,
  onBack,
}: {
  url: string;
  target?: "event" | "url";
  eventName?: string;
  inIframe: boolean;
  preview?: boolean;
  onBack?: () => void;
}) {
  const [showGoNow, setShowGoNow] = useState(false);
  useEffect(() => {
    if (preview) return;
    const timer = window.setTimeout(() => setShowGoNow(true), GO_NOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [preview]);
  const texts = leavingTexts({ target, eventName });

  return (
    <div className="space-y-4 py-10 text-center" role="status" aria-live="polite">
      <Loader2 className="mx-auto h-10 w-10 animate-spin text-primary-ink" aria-hidden="true" />
      <h2 className="text-xl font-bold">{texts.title}</h2>
      <p className="text-sm text-muted-foreground">{texts.body}</p>
      {preview ? (
        <>
          <p className="mx-auto max-w-full break-all rounded-lg border border-border bg-muted/40 px-3 py-2 text-left font-mono text-xs">{url}</p>
          <p className="text-xs text-muted-foreground">Vista previa: aquí no se salta a la otra página.</p>
          {onBack && (
            <button type="button" onClick={onBack} className="text-sm font-medium text-primary-ink hover:underline">
              Volver al formulario
            </button>
          )}
        </>
      ) : (
        showGoNow && (
          <div className="space-y-2">
            <a
              href={url}
              target={inIframe ? "_top" : "_self"}
              rel="noopener"
              className="inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Ir ahora
            </a>
            <p className="text-xs text-muted-foreground">Si en 3 segundos no ha cambiado la página, pulsa «Ir ahora».</p>
          </div>
        )
      )}
    </div>
  );
}
