"use client";

import { useRef } from "react";
import { AlignLeft, FileText } from "lucide-react";
import { formatShape, type FormatShape } from "@/lib/content/format-aspect";
import type { FormatDef } from "@/lib/content/network-format";
import { cn } from "@/lib/utils";

/**
 * El formato de una red como tarjetas con un dibujo de su forma (Reel 9:16,
 * publicación 4:5, video de YouTube 16:9). Es un grupo de opciones: se elige
 * con clic o con las flechas del teclado.
 */
export function FormatCards({
  platform,
  formats,
  value,
  disabled,
  onChange,
}: {
  platform: string;
  formats: FormatDef[];
  value: string | null;
  disabled: boolean;
  onChange: (formatId: string) => void;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const current = formats.findIndex((f) => f.id === value);

  const move = (from: number, delta: number) => {
    const next = (from + delta + formats.length) % formats.length;
    refs.current[next]?.focus();
    onChange(formats[next].id);
  };

  return (
    <div
      role="radiogroup"
      aria-label={`Formato en ${platform}`}
      className="grid grid-cols-2 gap-2 sm:grid-cols-4"
    >
      {formats.map((def, index) => {
        const selected = def.id === value;
        const shape = formatShape(platform, def.id);
        // Con ninguno elegido, la primera tarjeta es la que recibe el foco.
        const focusable = selected || (current === -1 && index === 0);
        return (
          <button
            key={def.id}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={focusable ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(def.id)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                e.preventDefault();
                move(index, 1);
              } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                e.preventDefault();
                move(index, -1);
              }
            }}
            className={cn(
              "flex flex-col items-center gap-1.5 rounded-lg border p-2 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-60",
              selected ? "border-primary-edge bg-primary/5 ring-1 ring-primary-edge" : "border-border hover:bg-accent/50",
            )}
          >
            <ShapeDrawing shape={shape} selected={selected} />
            <span className="text-xs font-medium leading-tight">{def.label}</span>
            {shape && <span className="text-[10px] leading-tight text-muted-foreground">{shape.label}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** El dibujo: una caja con la proporción del formato, dentro de un marco fijo de 48 px. */
function ShapeDrawing({ shape, selected }: { shape: FormatShape | null; selected: boolean }) {
  const tone = selected ? "border-primary-edge bg-primary/15" : "border-muted-foreground/40 bg-muted";

  if (!shape || shape.ratio === null) {
    return (
      <span aria-hidden className="flex h-12 w-12 items-center justify-center">
        <AlignLeft className="h-6 w-6 text-muted-foreground" />
      </span>
    );
  }

  // La caja ocupa el alto (verticales) o el ancho (horizontales) del marco.
  const size =
    shape.ratio <= 1
      ? { height: 40, width: Math.round(40 * shape.ratio) }
      : { width: 44, height: Math.round(44 / shape.ratio) };

  return (
    <span aria-hidden className="relative flex h-12 w-12 items-center justify-center">
      {shape.stacked && (
        <span
          className={cn("absolute rounded-[3px] border", tone, "opacity-60")}
          style={{ width: size.width, height: size.height, transform: "translate(4px, -4px)" }}
        />
      )}
      <span
        className={cn("relative flex items-center justify-center rounded-[3px] border", tone)}
        style={{ width: size.width, height: size.height }}
      >
        {shape.document && <FileText className="h-3.5 w-3.5 text-muted-foreground" />}
      </span>
    </span>
  );
}
