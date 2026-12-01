"use client";

import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { progressPercent, stepLabel } from "@/lib/forms/steps";

/**
 * Las piezas de «Una pregunta por pantalla» (00541): la pantalla de inicio, la barra de avance y los botones.
 * Solo dibujan: qué paso toca, cuánto falta y qué frena lo decide `lib/forms/steps.ts`.
 */

export function WelcomeScreen({
  title,
  intro,
  imageUrl,
  buttonLabel,
  onStart,
  autoFocus = true,
}: {
  title?: string;
  intro?: string;
  imageUrl?: string | null;
  buttonLabel: string;
  onStart: () => void;
  /** Dentro de un embed, no: enfocar al cargar podría mover la página que lo contiene. */
  autoFocus?: boolean;
}) {
  return (
    <div className="space-y-6 py-4 text-center sm:py-8">
      {imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- imagen pública del negocio; el optimizador está apagado
        <img src={imageUrl} alt="" className="mx-auto max-h-72 w-full rounded-xl object-cover" />
      )}
      <div className="space-y-3">
        {title && <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>}
        {intro && <p className="mx-auto max-w-prose whitespace-pre-line text-sm text-muted-foreground sm:text-base">{intro}</p>}
      </div>
      <button
        type="button"
        onClick={onStart}
        autoFocus={autoFocus}
        className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90"
      >
        {buttonLabel}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function StepProgress({ index, total, title }: { index: number; total: number; title?: string }) {
  const percent = progressPercent(index, total);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span className="truncate">{title}</span>
        <span aria-live="polite" className="shrink-0 tabular-nums">
          {stepLabel(index, total)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Avance del formulario"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export function StepNav({
  canGoBack,
  onBack,
  nextLabel,
  submitting,
  disabled,
  isSubmit,
}: {
  canGoBack: boolean;
  onBack: () => void;
  nextLabel: string;
  submitting: boolean;
  disabled?: boolean;
  /** El último paso: el botón envía (con su spinner). */
  isSubmit: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      {canGoBack && (
        <button
          type="button"
          onClick={onBack}
          disabled={submitting}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-4 py-3 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-60"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Anterior
        </button>
      )}
      <button
        type="submit"
        disabled={submitting || disabled}
        className={cn(
          "flex flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60",
        )}
      >
        {submitting && isSubmit ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Enviando...
          </>
        ) : (
          <>
            {nextLabel}
            {!isSubmit && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
          </>
        )}
      </button>
    </div>
  );
}

export function ResumeNotice({ onRestart }: { onRestart: () => void }) {
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
      <span>Seguimos donde quedaste.</span>
      <button type="button" onClick={onRestart} className="font-medium text-primary-ink hover:underline">
        Empezar de nuevo
      </button>
    </div>
  );
}
