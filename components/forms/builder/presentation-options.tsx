"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { inputClass } from "@/components/agents/fields";
import { uploadWelcomeImage } from "@/lib/actions/forms/presentation";
import { brandLogoPublicUrl } from "@/lib/brand";
import type { FormDesign } from "@/lib/forms/defaults";
import { DEFAULT_WELCOME, DEFAULT_WELCOME_LABEL, WELCOME_LABEL_MAX, parsePresentation, type FormLayout } from "@/lib/forms/presentation";

/**
 * Cómo se presenta el formulario (00541): todo en una página o una pregunta por pantalla, y la pantalla de inicio
 * (prendida, el texto del botón y una imagen opcional). Se guarda con el borrador, como el título y la intro.
 */

const MAX_FILE_BYTES = 8 * 1024 * 1024;

const LAYOUTS: Array<{ value: FormLayout; label: string; hint: string }> = [
  { value: "list", label: "Todo en una página", hint: "Todas las preguntas juntas, como siempre." },
  { value: "steps", label: "Una pregunta por pantalla", hint: "Con barra de avance y botones Anterior / Siguiente." },
];

export function PresentationOptions({ formId, design, onDesign, disabled }: { formId: string; design: FormDesign; onDesign: (next: FormDesign) => void; disabled: boolean }) {
  const presentation = parsePresentation(design);
  const welcome = design.welcome ?? DEFAULT_WELCOME;
  const [uploading, setUploading] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const imageUrl = presentation.welcome.imagePath ? brandLogoPublicUrl(presentation.welcome.imagePath) : null;

  const setWelcome = (patch: Partial<typeof welcome>) => onDesign({ ...design, welcome: { ...welcome, ...patch } });

  async function onPick(file: File | undefined) {
    if (!file) return;
    setImageError(null);
    if (file.size > MAX_FILE_BYTES) {
      setImageError("La imagen pesa más de 8 MB: probá con una más liviana.");
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("read"));
        reader.readAsDataURL(file);
      });
      const result = await uploadWelcomeImage({ formId, dataUrl });
      if (!result.ok) setImageError(result.error);
      else setWelcome({ imagePath: result.path });
    } catch {
      setImageError("No pude leer la imagen. Probá con otra.");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-border p-3">
      <fieldset>
        <legend className="text-sm font-medium">Formato</legend>
        <div className="mt-2 grid gap-2">
          {LAYOUTS.map((option) => (
            <label
              key={option.value}
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-sm",
                presentation.layout === option.value ? "border-primary-edge bg-primary/5" : "border-border hover:bg-muted/50",
                disabled && "cursor-not-allowed opacity-60",
              )}
            >
              <input
                type="radio"
                name={`layout-${formId}`}
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                checked={presentation.layout === option.value}
                disabled={disabled}
                onChange={() => onDesign({ ...design, layout: option.value })}
              />
              <span>
                <span className="font-medium">{option.label}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{option.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {presentation.layout === "steps" && (
        <div className="space-y-3 border-t border-border pt-3">
          <label className="flex items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
              checked={presentation.welcome.enabled}
              disabled={disabled}
              onChange={(e) => setWelcome({ enabled: e.target.checked })}
            />
            <span>
              <span className="font-medium">Pantalla de inicio</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">El título, la introducción y un botón para empezar. Apagada, arranca directo en la primera pregunta.</span>
            </span>
          </label>

          {presentation.welcome.enabled && (
            <>
              <div>
                <label htmlFor={`welcome-label-${formId}`} className="text-xs font-medium">
                  Texto del botón para empezar
                </label>
                <input
                  id={`welcome-label-${formId}`}
                  className={cn(inputClass, "mt-1")}
                  disabled={disabled}
                  maxLength={WELCOME_LABEL_MAX}
                  placeholder={DEFAULT_WELCOME_LABEL}
                  value={welcome.buttonLabel ?? ""}
                  onChange={(e) => setWelcome({ buttonLabel: e.target.value })}
                />
              </div>

              <div>
                <p className="text-xs font-medium">Imagen (opcional)</p>
                {imageUrl ? (
                  <div className="mt-1.5 space-y-2">
                    {/* eslint-disable-next-line @next/next/no-img-element -- imagen del bucket público de marca */}
                    <img src={imageUrl} alt="Imagen de la pantalla de inicio" className="max-h-40 w-full rounded-md object-cover" />
                    <div className="flex gap-2">
                      <button type="button" disabled={disabled || uploading} onClick={() => fileInput.current?.click()} className="rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted disabled:opacity-60">
                        Cambiar
                      </button>
                      <button
                        type="button"
                        disabled={disabled || uploading}
                        onClick={() => setWelcome({ imagePath: null })}
                        className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs text-destructive hover:bg-muted disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Quitar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={disabled || uploading}
                    onClick={() => fileInput.current?.click()}
                    className="mt-1.5 flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-border px-3 py-4 text-xs text-muted-foreground hover:bg-muted/50 disabled:opacity-60"
                  >
                    {uploading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-4 w-4" aria-hidden="true" />}
                    {uploading ? "Subiendo…" : "Subir una imagen (PNG, JPG o WEBP)"}
                  </button>
                )}
                {imageError && (
                  <p role="alert" className="mt-1.5 text-xs text-destructive">
                    {imageError}
                  </p>
                )}
                <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void onPick(e.target.files?.[0])} />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
