"use client";

import { AlertTriangle, CalendarDays, FileText } from "lucide-react";
import { systemLinksInText, type SystemLinkInContent } from "@/lib/editor/system-links";
import { useSystemLinkTargets } from "./system-link-picker";

/**
 * «Links de este mensaje»: a qué formulario, contrato o agenda apunta cada link, con el nombre de HOY (el link guarda el
 * código que se armó con el nombre de cuando se creó el formulario, y ese código no cambia al renombrarlo). Las reglas
 * son puras (`systemLinksInHtml` / `systemLinksInText`, `lib/editor/system-links.ts`); acá solo se dibujan.
 *
 * - En un email (`mode="html"`) se ve el texto del link y, si es distinto del nombre de hoy, «Usar el nombre actual».
 *   Si parece el nombre anterior, además un aviso. El texto nunca se cambia solo.
 * - En un mensaje de texto (`mode="text"`) el link es el código mismo: solo se dice a qué apunta.
 */
export function SystemLinksSummary({
  links,
  mode,
  disabled = false,
  onUseCurrentName,
  onPickOther,
}: {
  links: SystemLinkInContent[];
  mode: "html" | "text";
  disabled?: boolean;
  /** Cambia el texto del link número `index` por el nombre de hoy. */
  onUseCurrentName?: (index: number) => void;
  /** Abre «Elegir del sistema» para el link número `index` (uno que ya no lleva a ningún lado). */
  onPickOther?: (index: number) => void;
}) {
  if (links.length === 0) return null;
  return (
    <div className="mt-2 space-y-1 rounded-md border border-border bg-muted/30 p-2" aria-label="Links de este mensaje">
      <p className="text-[11px] font-semibold text-muted-foreground">Links de este mensaje</p>
      <ul className="space-y-1.5">
        {links.map((link, index) => {
          const { description } = link;
          const Icon = description.kind === "event" ? CalendarDays : FileText;
          const name = description.form?.name ?? null;
          return (
            <li key={`${index}-${link.href}`} className="text-xs">
              <div className="flex items-start gap-1.5">
                <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${description.missing ? "text-destructive" : "text-muted-foreground"}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  {mode === "html" && <span className="text-muted-foreground">«{link.text}» → </span>}
                  <span className={description.missing ? "font-medium text-destructive" : "font-medium text-foreground"}>{description.label}</span>
                  {description.missing && (
                    <span className="block text-[11px] text-destructive">
                      Este link no va a funcionar: publicá ese formulario o elegí otro.{" "}
                      {onPickOther && !disabled && (
                        <button type="button" onClick={() => onPickOther(index)} className="font-medium underline">
                          Elegir otro
                        </button>
                      )}
                    </span>
                  )}
                  {mode === "html" && link.looksLikeOldName && (
                    <span className="mt-0.5 flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
                      <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden /> El texto parece el nombre anterior.
                    </span>
                  )}
                  {mode === "html" && link.differsFromName && name && onUseCurrentName && !disabled && (
                    <button type="button" onClick={() => onUseCurrentName(index)} className="mt-0.5 block text-[11px] font-medium text-primary-ink hover:underline">
                      Usar el nombre actual («{name}»)
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Debajo de un mensaje de texto (WhatsApp): a qué formulario o contrato apunta cada `{{form_link…}}`, con el nombre de hoy. */
export function TextSystemLinks({ text }: { text: string }) {
  const hasLinks = /\{\{\s*form_link\./i.test(text);
  const targets = useSystemLinkTargets(hasLinks);
  if (!hasLinks) return null;
  return <SystemLinksSummary links={systemLinksInText(text, targets)} mode="text" />;
}
